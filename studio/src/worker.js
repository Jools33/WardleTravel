// Wardle Offer Studio: a small Cloudflare Worker that turns supplier offer
// PDFs into Facebook and Instagram posts, publishes them to the Facebook Page
// and shows the latest offers on the Wardle Travel websites.
//
// Static files (the app itself) come from ./public. Everything under /api/
// is handled here and needs the studio password.

import { extractOffers, rewriteCaptions } from "./extract.js";
import { publishPhoto } from "./facebook.js";
import { syncSites } from "./sites.js";
import { insightsConfigured, loadReport } from "./insights.js";

const COOKIE = "wos_session";
const SESSION_DAYS = 30;
const OFFERS_KEY = "offers";

// ---------- helpers ----------

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const error = (message, status = 400) => json({ error: message }, status);

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compare two strings without leaking where they differ.
async function safeEqual(a, b, secret) {
  const [x, y] = await Promise.all([hmac(secret, a), hmac(secret, b)]);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.min(x.length, y.length); i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

async function makeSession(env) {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  return `${exp}.${await hmac(env.SESSION_SECRET, `session:${exp}`)}`;
}

async function isLoggedIn(request, env) {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(new RegExp(`${COOKIE}=([^;]+)`));
  if (!match) return false;
  const [exp, sig] = match[1].split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac(env.SESSION_SECRET, `session:${exp}`), env.SESSION_SECRET);
}

const sessionCookie = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

async function loadOffers(env) {
  return (await env.STUDIO.get(OFFERS_KEY, "json")) || [];
}

async function saveOffers(env, offers) {
  await env.STUDIO.put(OFFERS_KEY, JSON.stringify(offers));
}

// The photo library is copied into the app's static files at deploy time.
async function loadLibrary(request, env) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL("/library/library.json", request.url)));
    return res.ok ? (await res.json()).images || [] : [];
  } catch {
    return [];
  }
}

const newId = () => crypto.randomUUID().slice(0, 8);

// Fields Kate can change from the app.
const EDITABLE = [
  "supplier",
  "title",
  "headline",
  "image_footer",
  "price_from",
  "price_basis",
  "includes_flights",
  "summary",
  "book_by",
  "travel_dates",
  "facebook_caption",
  "instagram_caption",
  "hashtags",
  "background",
  "status",
  "on_site",
];

function configured(env) {
  return {
    ai: Boolean(env.ANTHROPIC_API_KEY),
    facebook: Boolean(env.FB_PAGE_ID && env.FB_PAGE_TOKEN),
    sites: Boolean(env.SITE_GITHUB_TOKEN && env.SITE_REPOS),
    insights: insightsConfigured(env),
  };
}

// ---------- routes ----------

async function handleExtract(request, env, ctx) {
  if (!env.ANTHROPIC_API_KEY) return error("The AI key hasn't been set up yet.", 503);
  const form = await request.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") return error("Choose a PDF to upload.");
  if (file.size > 30 * 1024 * 1024) return error("That PDF is over 30 MB. Try a smaller one.");
  const bytes = await file.arrayBuffer();
  const library = await loadLibrary(request, env);

  // Reading a big pack can take a few minutes. Stream a heartbeat so phones
  // and networks don't drop the connection while we wait.
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const send = (obj) => writer.write(new TextEncoder().encode(JSON.stringify(obj) + "\n"));
  const started = Date.now();
  let note = null;
  const beat = setInterval(() => send({ type: "progress", seconds: Math.round((Date.now() - started) / 1000), note }), 5000);

  const work = (async () => {
    try {
      await send({ type: "progress", seconds: 0 });
      const result = await extractOffers(env, bytes, file.name, library, (limit) => {
        note = `This is a big pack, so it's picking the best ${limit} offers…`;
      });
      const batch = newId();
      const created = new Date().toISOString();
      const drafts = result.offers.map((o) => ({
        ...o,
        id: newId(),
        batch,
        pack: file.name,
        created,
        status: "draft",
        suggested_background: o.background ?? null,
        on_site: false,
      }));
      const offers = await loadOffers(env);
      await saveOffers(env, [...drafts, ...offers]);
      await send({ type: "done", batch, pack_name: result.pack_name, offers: drafts, excluded: result.excluded, more_offers_left_out: result.more_offers_left_out || 0, limit: result.limit, usage: result.usage });
    } catch (err) {
      await send({ type: "error", error: err.message || String(err) });
    } finally {
      clearInterval(beat);
      await writer.close();
    }
  })();
  ctx.waitUntil(work);

  return new Response(readable, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}

async function handleUpdate(request, env, id) {
  const changes = await request.json();
  const offers = await loadOffers(env);
  const offer = offers.find((o) => o.id === id);
  if (!offer) return error("Offer not found.", 404);
  for (const key of EDITABLE) if (key in changes) offer[key] = changes[key];
  offer.updated = new Date().toISOString();
  await saveOffers(env, offers);
  if ("on_site" in changes && configured(env).sites) await syncSites(env, offers);
  return json(offer);
}

async function handleDelete(env, id) {
  const offers = await loadOffers(env);
  const remaining = offers.filter((o) => o.id !== id);
  await saveOffers(env, remaining);
  if (configured(env).sites) await syncSites(env, remaining);
  return json({ ok: true });
}

async function handlePublish(request, env, id) {
  const form = await request.formData();
  const offers = await loadOffers(env);
  const offer = offers.find((o) => o.id === id);
  if (!offer) return error("Offer not found.", 404);

  const image = form.get("image");
  if (!image || typeof image === "string") return error("The post image is missing.");
  const caption = form.get("caption") || offer.facebook_caption;
  const when = form.get("schedule"); // ISO date-time, optional
  const toFacebook = form.get("facebook") !== "false";
  // Everything posted to social media also goes on the website. Kate can take
  // it down again from the studio.
  const toSite = true;
  const imageBytes = await image.arrayBuffer();

  const result = {};
  if (toFacebook) {
    if (!configured(env).facebook) return error("Facebook hasn't been connected yet. Copy the caption and post it in Business Suite for now.", 503);
    const scheduledAt = when ? Math.floor(new Date(when).getTime() / 1000) : null;
    const fb = await publishPhoto(env, { imageBytes, caption, scheduledAt });
    offer.facebook_post_id = fb.post_id || fb.id;
    offer.facebook_url = fb.post_id ? `https://www.facebook.com/${fb.post_id}` : null;
    offer.scheduled_for = scheduledAt ? new Date(scheduledAt * 1000).toISOString() : null;
    offer.facebook_caption = caption;
    result.facebook = fb;
  }

  offer.status = "published";
  offer.published = new Date().toISOString();
  if (toSite) {
    if (!offer.on_site) offer.site_since = new Date().toISOString();
    offer.on_site = true;
    if (configured(env).sites) offer.site_image = `offers/img/${id}.jpg`;
  }
  await saveOffers(env, offers);

  if (toSite && configured(env).sites) {
    result.sites = await syncSites(env, offers, { [id]: imageBytes });
  }
  return json({ offer, ...result });
}

// Put an offer on the website, or take it down, without touching Facebook.
async function handleSite(request, env, id) {
  if (!configured(env).sites) return error("The website isn't connected yet.", 503);
  const form = await request.formData();
  const offers = await loadOffers(env);
  const offer = offers.find((o) => o.id === id);
  if (!offer) return error("Offer not found.", 404);
  const on = form.get("on") === "true";
  const images = {};
  if (on) {
    if (offer.book_by && offer.book_by < new Date().toISOString().slice(0, 10)) {
      return error("This offer's booking date has passed, so it can't go on the website.");
    }
    const image = form.get("image");
    if (image && typeof image !== "string") {
      images[id] = await image.arrayBuffer();
      offer.site_image = `offers/img/${id}.jpg`;
    }
    if (!offer.on_site) offer.site_since = new Date().toISOString();
  }
  offer.on_site = on;
  offer.updated = new Date().toISOString();
  await saveOffers(env, offers);
  const sites = await syncSites(env, offers, images);
  return json({ offer, sites });
}

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/login" && method === "POST") {
    if (!env.STUDIO_PASSWORD || !env.SESSION_SECRET) return error("The studio password hasn't been set up yet.", 503);
    const { password } = await request.json().catch(() => ({}));
    if (!(await safeEqual(String(password || ""), env.STUDIO_PASSWORD, env.SESSION_SECRET))) {
      await new Promise((r) => setTimeout(r, 800));
      return error("That password isn't right.", 401);
    }
    return new Response(JSON.stringify({ ok: true }), {
      headers: { "content-type": "application/json", "set-cookie": sessionCookie(await makeSession(env), SESSION_DAYS * 86400) },
    });
  }

  if (path === "/api/logout" && method === "POST") {
    return new Response(JSON.stringify({ ok: true }), {
      headers: { "content-type": "application/json", "set-cookie": sessionCookie("", 0) },
    });
  }

  if (!(await isLoggedIn(request, env))) return error("Please log in.", 401);

  if (path === "/api/status" && method === "GET") {
    return json({ configured: configured(env), shop_phone: env.SHOP_PHONE || "", shop_name: env.SHOP_NAME || "Wardle Travel" });
  }
  if (path === "/api/offers" && method === "GET") return json(await loadOffers(env));
  if (path === "/api/extract" && method === "POST") return handleExtract(request, env, ctx);
  if (path === "/api/sync" && method === "POST") {
    if (!configured(env).sites) return error("The websites haven't been connected yet.", 503);
    return json(await syncSites(env, await loadOffers(env)));
  }

  const ins = path.match(/^\/api\/insights\/([\w-]+)$/);
  if (ins && method === "GET") {
    if (!insightsConfigured(env)) return error("The reports haven't been connected yet.", 503);
    const month = url.searchParams.get("month");
    if (month && !/^\d{4}-\d{2}$/.test(month)) return error("That report month isn't valid.");
    const data = await loadReport(env, ins[1], month);
    return data ? json(data) : error("Not found.", 404);
  }

  const st = path.match(/^\/api\/offers\/([\w-]+)\/site$/);
  if (st && method === "POST") return handleSite(request, env, st[1]);

  const r = path.match(/^\/api\/offers\/([\w-]+)\/rewrite$/);
  if (r && method === "POST") {
    if (!configured(env).ai) return error("The AI key isn't set up yet.", 503);
    const offers = await loadOffers(env);
    const offer = offers.find((o) => o.id === r[1]);
    if (!offer) return error("Offer not found.", 404);
    Object.assign(offer, await rewriteCaptions(env, offer), { updated: new Date().toISOString() });
    await saveOffers(env, offers);
    return json(offer);
  }

  const m = path.match(/^\/api\/offers\/([\w-]+)(\/publish)?$/);
  if (m) {
    const [, id, publish] = m;
    if (publish && method === "POST") return handlePublish(request, env, id);
    if (!publish && method === "PUT") return handleUpdate(request, env, id);
    if (!publish && method === "DELETE") return handleDelete(env, id);
  }
  return error("Not found.", 404);
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await route(request, env, ctx);
    } catch (err) {
      return error(err.message || "Something went wrong.", 500);
    }
  },
};
