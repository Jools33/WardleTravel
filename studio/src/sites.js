// Keeps offers/offers.json (and offer images) up to date in each website repo,
// so the "Latest offers" section on the sites shows what has been published.


function toBase64(bytes) {
  const arr = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < arr.length; i += 0x8000) binary += String.fromCharCode(...arr.subarray(i, i + 0x8000));
  return btoa(binary);
}

const utf8ToBase64 = (text) => toBase64(new TextEncoder().encode(text));

async function gh(env, path, init = {}) {
  const res = await fetch(`${env.GITHUB_API_BASE || "https://api.github.com"}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${env.SITE_GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "user-agent": "wardle-offer-studio",
      "x-github-api-version": "2022-11-28",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
  if (res.status === 404) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`GitHub (${path}): ${data.message || res.status}`);
  return data;
}

async function putFile(env, repo, branch, path, base64, message) {
  const existing = await gh(env, `/repos/${repo}/contents/${path}?ref=${branch}`);
  if (existing && existing.content && existing.content.replace(/\n/g, "") === base64) return "unchanged";
  await gh(env, `/repos/${repo}/contents/${path}`, {
    method: "PUT",
    body: JSON.stringify({ message, content: base64, branch, ...(existing ? { sha: existing.sha } : {}) }),
  });
  return "updated";
}

export function siteOffers(offers, today = new Date().toISOString().slice(0, 10)) {
  return offers
    // Any offer Kate has put on the website, whether or not it went to Facebook.
    .filter((o) => o.on_site && (!o.book_by || o.book_by >= today))
    .sort((a, b) => (b.site_since || b.published || "").localeCompare(a.site_since || a.published || ""))
    .slice(0, 60)
    .map((o) => ({
      id: o.id,
      published_at: o.site_since || o.published || o.created || null,
      supplier: o.supplier,
      title: o.title,
      headline: o.headline,
      price_from: o.price_from,
      price_basis: o.price_basis || null,
      includes_flights: Boolean(o.includes_flights),
      summary: o.summary,
      book_by: o.book_by,
      travel_dates: o.travel_dates,
      image: o.site_image || null,
      facebook_url: o.facebook_url || null,
    }));
}

export async function syncSites(env, offers, images = {}) {
  const repos = env.SITE_REPOS.split(",").map((r) => r.trim()).filter(Boolean);
  const branch = env.SITE_BRANCH || "main";
  const list = siteOffers(offers);
  const body = utf8ToBase64(JSON.stringify({ updated: new Date().toISOString(), offers: list }, null, 2) + "\n");
  const results = {};
  for (const repo of repos) {
    // GitHub's contents API is one commit per file, so do these in order.
    for (const [id, bytes] of Object.entries(images)) {
      await putFile(env, repo, branch, `offers/img/${id}.jpg`, toBase64(bytes), `Add offer image ${id}`);
    }
    results[repo] = await putFile(env, repo, branch, "offers/offers.json", body, "Update latest offers");
  }
  return results;
}
