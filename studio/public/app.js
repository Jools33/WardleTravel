// Wardle Offer Studio front end. Plain JS, no build step.

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const state = { offers: [], status: null, photos: {}, library: [], libraryImages: {} };

// ---------- API ----------

async function api(path, options = {}) {
  const res = await fetch(path, { credentials: "same-origin", ...options });
  if (res.status === 401 && path !== "/api/login") {
    showLogin();
    throw new Error("Please log in.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Something went wrong (${res.status}).`);
  return data;
}

const putOffer = (id, changes) =>
  api(`/api/offers/${id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(changes) });

// ---------- UI helpers ----------

function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.hidden = true), 2600);
}

const prettyDate = (iso) =>
  iso ? new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";

const today = () => new Date().toISOString().slice(0, 10);
const hashtagText = (tags) => (tags || []).map((t) => "#" + String(t).replace(/^#/, "").replace(/\s+/g, "")).join(" ");
const parseTags = (text) => text.split(/[\s,]+/).map((t) => t.replace(/^#/, "")).filter(Boolean);

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied");
  } catch {
    prompt("Copy this text:", text);
  }
}

function showLogin() {
  $("#login").hidden = false;
  $("#app").hidden = true;
  $("#logout").hidden = true;
}

function showTab(name) {
  $$(".tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  $$("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== name));
  if (name === "competitors" && !showTab.compLoaded) {
    showTab.compLoaded = true;
    loadCompetitors();
  }
}

// ---------- Post image ----------

const W = 1080;
const DEFAULT_FOOTER = "Pop in or call us to book  ·  T&Cs apply";
const BRAND = { red: "#c7383c", coral: "#ff5a5f", deep: "#5c1f22", blush: "#ffe1e2", peach: "#ffe8dc" };

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "…");
  }
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function drawOfferImage(offer, photo) {
  await document.fonts.load("800 80px Inter").catch(() => {});
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = W;
  const ctx = canvas.getContext("2d");
  const font = (weight, size) => `${weight} ${size}px Inter, system-ui, sans-serif`;

  if (photo) {
    const scale = Math.max(W / photo.width, W / photo.height);
    const w = photo.width * scale;
    const h = photo.height * scale;
    ctx.drawImage(photo, (W - w) / 2, (W - h) / 2, w, h);
    const g = ctx.createLinearGradient(0, W * 0.25, 0, W);
    g.addColorStop(0, "rgba(92,31,34,0)");
    g.addColorStop(0.55, "rgba(92,31,34,0.75)");
    g.addColorStop(1, "rgba(92,31,34,0.95)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);
    // Soft shade at the top so the logo and supplier name stay readable.
    const top = ctx.createLinearGradient(0, 0, 0, 260);
    top.addColorStop(0, "rgba(0,0,0,0.38)");
    top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, 260);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, W);
    g.addColorStop(0, BRAND.coral);
    g.addColorStop(1, BRAND.deep);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.arc(W * 0.92, W * 0.1, 360, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W * 0.05, W * 0.95, 260, 0, Math.PI * 2);
    ctx.fill();
  }

  // Brand pill
  ctx.font = font(800, 34);
  const brand = "WARDLE TRAVEL";
  const bw = ctx.measureText(brand).width + 56;
  roundRect(ctx, 64, 64, bw, 70, 35);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.fillStyle = BRAND.red;
  ctx.textBaseline = "middle";
  ctx.fillText(brand, 92, 100);

  // Supplier
  ctx.font = font(600, 34);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.textAlign = "right";
  ctx.fillText(String(offer.supplier || "").toUpperCase(), W - 64, 100, W - 128 - bw - 24);
  ctx.textAlign = "left";

  // Headline, from the bottom up
  let y = W - 72;
  ctx.textBaseline = "alphabetic";
  ctx.font = font(500, 30);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillText(offer.image_footer ?? DEFAULT_FOOTER, 64, y, W - 128);
  y -= 64;

  if (offer.book_by) {
    ctx.font = font(600, 38);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("Book by " + prettyDate(offer.book_by), 64, y);
    y -= 70;
  }

  if (offer.price_from) {
    ctx.font = font(800, 56);
    const pw = Math.min(ctx.measureText(offer.price_from).width + 64, W - 128);
    roundRect(ctx, 64, y - 66, pw, 92, 46);
    ctx.fillStyle = BRAND.blush;
    ctx.fill();
    ctx.fillStyle = BRAND.deep;
    ctx.textBaseline = "middle";
    ctx.fillText(offer.price_from, 96, y - 20, pw - 64);
    ctx.textBaseline = "alphabetic";
    y -= 120;
  }

  ctx.font = font(800, 92);
  ctx.fillStyle = "#ffffff";
  const lines = wrapLines(ctx, offer.headline || offer.title, W - 128, 3);
  for (let i = lines.length - 1; i >= 0; i--) {
    ctx.fillText(lines[i], 64, y);
    y -= 104;
  }

  return canvas;
}

// Photo for an offer: Kate's own upload first, then the library photo the AI picked.
async function photoFor(offer) {
  if (state.photos[offer.id]) return state.photos[offer.id];
  if (!offer.background || !state.library.some((img) => img.file === offer.background)) return null;
  if (!state.libraryImages[offer.background]) {
    state.libraryImages[offer.background] = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = "/library/" + encodeURIComponent(offer.background);
    });
  }
  return state.libraryImages[offer.background];
}

const renderImage = async (offer) => drawOfferImage(offer, await photoFor(offer));

const canvasToBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));

function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// ---------- Rendering ----------

function render() {
  const drafts = state.offers.filter((o) => o.status === "draft");
  const posted = state.offers.filter((o) => o.status === "published");
  $("#count-drafts").textContent = drafts.length;
  $("#count-posted").textContent = posted.length;
  $("#drafts-empty").hidden = drafts.length > 0;
  $("#posted-empty").hidden = posted.length > 0;

  const list = $("#drafts");
  const existing = new Map($$(".offer", list).map((el) => [el.dataset.id, el]));
  for (const [id, el] of existing) if (!drafts.find((o) => o.id === id)) el.remove();
  for (const offer of drafts) if (!existing.has(offer.id)) list.append(offerCard(offer));

  $("#posted").innerHTML = posted
    .map((o) => {
      const expired = o.book_by && o.book_by < today();
      return `<div class="card posted" data-id="${o.id}">
        <div>
          <p class="eyebrow">${esc(o.supplier)}${o.scheduled_for ? " · scheduled for " + new Date(o.scheduled_for).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : ""}</p>
          <strong>${esc(o.title)}</strong>
          <p class="muted small">${o.book_by ? (expired ? "Ended " : "Book by ") + prettyDate(o.book_by) : "No end date"}${o.on_site && !expired ? " · on the website" : ""}</p>
        </div>
        <div class="posted-actions">
          ${o.facebook_url ? `<a class="btn small" href="${esc(o.facebook_url)}" target="_blank" rel="noopener">View on Facebook</a>` : ""}
          <button class="btn small" data-site="${o.on_site ? "off" : "on"}">${o.on_site ? "Remove from website" : "Show on website"}</button>
        </div>
      </div>`;
    })
    .join("");
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function refreshPreview(card, offer) {
  const canvas = await renderImage(offer);
  $(".preview", card).src = canvas.toDataURL("image/jpeg", 0.85);
  $('[data-action="no-photo"]', card).hidden = !state.photos[offer.id];
}

function offerCard(offer) {
  const card = $("#offer-template").content.firstElementChild.cloneNode(true);
  card.dataset.id = offer.id;
  const get = () => state.offers.find((o) => o.id === offer.id);

  $$("[data-field-text]", card).forEach((el) => (el.textContent = offer[el.dataset.fieldText] ?? ""));
  if (offer.checks) {
    $(".checks", card).hidden = false;
    $(".checks", card).textContent = "Check: " + offer.checks;
  }
  if (offer.book_by && offer.book_by < today()) {
    $(".checks", card).hidden = false;
    $(".checks", card).textContent = "This offer's booking date has passed. " + ($(".checks", card).textContent || "");
  }

  const showAtol = (o) => ($(".atol-hold", card).hidden = !o.includes_flights);
  showAtol(offer);
  const flights = $(".flights-toggle", card);
  flights.checked = Boolean(offer.includes_flights);
  flights.addEventListener("change", async () => {
    const o = get();
    o.includes_flights = flights.checked;
    showAtol(o);
    try {
      await putOffer(o.id, { includes_flights: o.includes_flights });
    } catch (err) {
      toast(err.message);
    }
  });

  $$("[data-field]", card).forEach((el) => {
    const key = el.dataset.field;
    el.value = key === "hashtags" ? hashtagText(offer.hashtags) : key === "image_footer" ? offer[key] ?? DEFAULT_FOOTER : offer[key] ?? "";
    el.addEventListener("input", () => {
      const o = get();
      o[key] = key === "hashtags" ? parseTags(el.value) : key === "image_footer" ? el.value : el.value || null;
      if (["headline", "price_from", "book_by", "supplier", "image_footer"].includes(key)) {
        clearTimeout(el.t);
        el.t = setTimeout(() => refreshPreview(card, o), 300);
      }
    });
    el.addEventListener("change", async () => {
      const o = get();
      try {
        await putOffer(o.id, { [key]: o[key] });
      } catch (err) {
        toast(err.message);
      }
    });
  });

  setPhotoLabel(card, offer);
  setSiteLabel(card, offer);

  $(".photo-input", card).addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    state.photos[offer.id] = await loadImageFile(file);
    refreshPreview(card, get());
  });

  $(".schedule-toggle", card).addEventListener("change", (e) => {
    const input = $(".schedule", card);
    input.hidden = !e.target.checked;
    $('[data-action="publish"]', card).textContent = e.target.checked ? "Schedule on Facebook" : "Post to Facebook";
    if (e.target.checked && !input.value) {
      const d = new Date(Date.now() + 864e5);
      d.setHours(9, 30, 0, 0);
      input.value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    }
  });

  card.addEventListener("click", async (e) => {
    const action = e.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    const o = get();
    const statusEl = $(".status", card);
    if (action === "pick-photo") {
      return openPicker(o, async (file) => {
        o.background = file;
        setPhotoLabel(card, o);
        refreshPreview(card, o);
        try {
          await putOffer(o.id, { background: o.background });
        } catch (err) {
          toast(err.message);
        }
      });
    }
    if (action === "preview") return openPreview(o, $(".preview", card).src);
    if (action === "site") {
      const btn = e.target.closest("[data-action]");
      btn.disabled = true;
      btn.textContent = o.on_site ? "Taking it down…" : "Putting it up…";
      try {
        await setOnSite(o, !o.on_site);
      } catch (err) {
        toast(err.message);
      } finally {
        btn.disabled = false;
        setSiteLabel(card, o);
      }
      return;
    }
    if (action === "rewrite") {
      const btn = e.target.closest("[data-action]");
      btn.disabled = true;
      btn.textContent = "Rewriting…";
      try {
        const updated = await api(`/api/offers/${o.id}/rewrite`, { method: "POST" });
        for (const k of ["facebook_caption", "instagram_caption", "hashtags"]) o[k] = updated[k];
        for (const el of $$("[data-field]", card)) {
          const key = el.dataset.field;
          if (key in updated) el.value = key === "hashtags" ? hashtagText(o.hashtags) : o[key] ?? "";
        }
        toast("Rewritten");
      } catch (err) {
        toast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = "✨ Rewrite in the new style";
      }
      return;
    }
    if (action === "copy-fb") return copy(o.facebook_caption);
    if (action === "copy-ig") return copy(`${o.instagram_caption}\n\n${hashtagText(o.hashtags)}`);
    if (action === "no-photo") {
      delete state.photos[o.id];
      return refreshPreview(card, o);
    }
    if (action === "save-image") {
      const blob = await canvasToBlob(await renderImage(o));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(o.supplier + "-" + o.headline).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`;
      a.click();
      return;
    }
    if (action === "skip") {
      if (!confirm("Skip this offer? It will be removed from the list.")) return;
      await api(`/api/offers/${o.id}`, { method: "DELETE" });
      state.offers = state.offers.filter((x) => x.id !== o.id);
      return render();
    }
    if (action === "publish" || action === "mark-posted") {
      const toFacebook = action === "publish";
      if (toFacebook && !state.status.configured.facebook) {
        return toast("Facebook isn't connected yet. Copy the text and save the image instead.");
      }
      const form = new FormData();
      form.append("image", await canvasToBlob(await renderImage(o)), "offer.jpg");
      form.append("caption", o.facebook_caption);
      form.append("facebook", String(toFacebook));
      if (toFacebook && $(".schedule-toggle", card).checked) {
        const when = new Date($(".schedule", card).value);
        const mins = (when - Date.now()) / 6e4;
        if (!(mins >= 10 && mins <= 30 * 24 * 60)) return toast("Pick a time between 10 minutes and 30 days from now.");
        form.append("schedule", when.toISOString());
      }
      $$("button", card).forEach((b) => (b.disabled = true));
      statusEl.textContent = toFacebook ? "Posting to Facebook…" : "Saving…";
      try {
        const res = await api(`/api/offers/${o.id}/publish`, { method: "POST", body: form });
        Object.assign(o, res.offer);
        toast(toFacebook ? (res.offer.scheduled_for ? "Scheduled on Facebook" : "Posted to Facebook") : "Marked as posted");
        render();
      } catch (err) {
        statusEl.textContent = err.message;
        $$("button", card).forEach((b) => (b.disabled = false));
      }
    }
  });

  refreshPreview(card, offer);
  return card;
}

function renderBanners() {
  const c = state.status.configured;
  const notes = [];
  if (!c.ai) notes.push("The AI key isn't set up yet, so packs can't be read.");
  if (!c.facebook) notes.push("Facebook isn't connected yet. You can still copy each post and save its image, then post it in Meta Business Suite and tap “I posted it myself”.");
  if (!c.sites) notes.push("The websites aren't connected yet, so offers won't appear there.");
  $("#banners").innerHTML = notes.map((n) => `<p class="banner">${esc(n)}</p>`).join("");
}

// ---------- Website ----------

// Put an offer on the website (with its current post image) or take it down.
async function setOnSite(offer, on) {
  if (!state.status.configured.sites) throw new Error("The website isn't connected yet.");
  const form = new FormData();
  form.append("on", String(on));
  if (on) form.append("image", await canvasToBlob(await renderImage(offer)), "offer.jpg");
  const res = await api(`/api/offers/${offer.id}/site`, { method: "POST", body: form });
  Object.assign(offer, res.offer);
  toast(on ? "Now on the website" : "Taken off the website");
  return offer;
}

function setSiteLabel(card, offer) {
  const expired = offer.book_by && offer.book_by < today();
  $(".site-state", card).textContent = offer.on_site ? "🌐 On the website now" : "Not on the website";
  const btn = $('[data-action="site"]', card);
  btn.textContent = offer.on_site ? "Take off the website" : "Put on the website";
  btn.hidden = !offer.on_site && expired;
}

// ---------- Photo picker ----------

const thumbUrl = (file) => "/library/thumbs/" + encodeURIComponent(file);
const fullUrl = (file) => "/library/" + encodeURIComponent(file);
// Fall back to the full photo if a thumbnail is missing.
const thumbImg = (file, alt = "") =>
  `<img src="${thumbUrl(file)}" alt="${esc(alt)}" loading="lazy" onerror="this.onerror=null;this.src='${fullUrl(file)}'">`;

function setPhotoLabel(card, offer) {
  const img = state.library.find((i) => i.file === offer.background);
  const thumb = $(".bg-thumb", card);
  thumb.hidden = !img;
  if (img) {
    thumb.onerror = () => { thumb.onerror = null; thumb.src = fullUrl(img.file); };
    thumb.src = thumbUrl(img.file);
  }
  $(".bg-name", card).textContent = img ? img.title : "Plain red design";
}

function openOverlay(el) {
  el.hidden = false;
  document.body.classList.add("locked");
}
function closeOverlay(el) {
  el.hidden = true;
  if (!$$(".overlay").some((o) => !o.hidden)) document.body.classList.remove("locked");
}
$$(".overlay").forEach((el) => {
  el.addEventListener("click", (e) => {
    if (e.target === el || e.target.closest("[data-close]")) closeOverlay(el);
  });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $$(".overlay").forEach((el) => !el.hidden && closeOverlay(el));
});

function openPicker(offer, onPick) {
  const overlay = $("#picker");
  const search = $("#picker-search");
  const grid = $("#picker-grid");
  const suggested = offer.suggested_background ?? offer.background;
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const matches = state.library.filter((img) => {
      const hay = (img.title + " " + img.tags.join(" ") + " " + img.file).toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    // Suggested photo first, then the rest.
    matches.sort((a, b) => (b.file === suggested) - (a.file === suggested));
    const tile = (file, label, inner, badge) => `
      <button type="button" class="thumb${(offer.background || "") === file ? " selected" : ""}" data-file="${esc(file)}">
        ${inner}${badge ? `<span class="badge">${badge}</span>` : ""}
        <span class="thumb-label">${esc(label)}</span>
      </button>`;
    grid.innerHTML =
      (q ? "" : tile("", "Plain red design", `<span class="plain-tile">W</span>`, !suggested ? "Suggested" : "")) +
      matches.map((img) => tile(img.file, img.title, thumbImg(img.file, img.title), img.file === suggested ? "Suggested" : "")).join("") +
      (matches.length ? "" : `<p class="muted">No photos match “${esc(q)}”.</p>`);
  };
  search.value = "";
  search.oninput = draw;
  grid.onclick = (e) => {
    const t = e.target.closest(".thumb");
    if (!t) return;
    closeOverlay(overlay);
    onPick(t.dataset.file || null);
  };
  draw();
  openOverlay(overlay);
  grid.scrollTop = 0;
}

// ---------- Post preview ----------

const linkify = (text) =>
  String(text || "")
    .split(/(#[\p{L}\p{N}_]+)/u)
    .map((part, i) => (i % 2 ? `<span class="tag">${esc(part)}</span>` : esc(part)))
    .join("");

function captionBlock(text, lines, network) {
  const all = String(text || "").split("\n");
  const long = all.length > lines || text.length > (network === "instagram" ? 125 : 250);
  if (!long) return `<div class="cap">${linkify(text)}</div>`;
  let short = all.slice(0, lines).join("\n");
  if (network === "instagram") short = short.slice(0, 125).replace(/\s+\S*$/, "");
  else if (short.length > 250) short = short.slice(0, 250).replace(/\s+\S*$/, "");
  return `<div class="cap" data-full="${esc(text)}">${linkify(short)}… <button class="more">${network === "instagram" ? "more" : "See more"}</button></div>`;
}

function openPreview(offer, imageSrc) {
  const overlay = $("#post-preview");
  const body = $("#preview-body");
  const name = state.status?.shop_name || "Wardle Travel";
  const handle = name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const draw = (network) => {
    $$("[data-network]", overlay).forEach((b) => b.classList.toggle("active", b.dataset.network === network));
    if (network === "facebook") {
      body.innerHTML = `
        <div class="mock fb">
          <div class="mock-head">
            <span class="avatar">W</span>
            <div><strong>${esc(name)}</strong><span class="muted small">Just now · 🌐</span></div>
            <span class="dots">···</span>
          </div>
          ${captionBlock(offer.facebook_caption, 4, "facebook")}
          <img class="mock-img" src="${imageSrc}" alt="">
          <div class="mock-stats muted small"><span>👍 0</span><span>0 comments</span></div>
          <div class="mock-actions"><span>👍 Like</span><span>💬 Comment</span><span>↗ Share</span></div>
        </div>`;
    } else {
      const cap = `${offer.instagram_caption || ""}\n\n${hashtagText(offer.hashtags)}`.trim();
      body.innerHTML = `
        <div class="mock ig">
          <div class="mock-head">
            <span class="avatar ring">W</span>
            <div><strong>${esc(handle)}</strong></div>
            <span class="dots">···</span>
          </div>
          <img class="mock-img" src="${imageSrc}" alt="">
          <div class="ig-icons"><span>♡</span><span>💬</span><span>➤</span><span class="save">🔖</span></div>
          <div class="ig-cap"><strong>${esc(handle)}</strong> ${captionBlock(cap, 2, "instagram")}</div>
          <p class="muted small">Just now</p>
        </div>`;
    }
  };
  $$("[data-network]", overlay).forEach((b) => (b.onclick = () => draw(b.dataset.network)));
  body.onclick = (e) => {
    const more = e.target.closest(".more");
    if (more) {
      const cap = more.closest(".cap");
      cap.innerHTML = linkify(cap.dataset.full);
    }
  };
  draw("facebook");
  openOverlay(overlay);
}

// ---------- Upload ----------

async function readPack(file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/extract", { method: "POST", body: form, credentials: "same-origin" });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Upload failed (${res.status}).`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let i;
    while ((i = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.type === "progress") {
        const m = Math.floor(msg.seconds / 60);
        const s = String(msg.seconds % 60).padStart(2, "0");
        $("#progress-text").textContent = `${msg.note || "Reading the pack…"} ${m}:${s}`;
      } else if (msg.type === "error") throw new Error(msg.error);
      else if (msg.type === "done") return msg;
    }
  }
  throw new Error("The connection dropped before the pack was read. Please try again.");
}

function wireUpload() {
  $("#pdf").addEventListener("change", (e) => {
    $("#pdf-name").textContent = e.target.files[0]?.name || "Tap to choose a PDF";
  });
  $("#upload-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const file = $("#pdf").files[0];
    if (!file) return;
    $("#upload-btn").disabled = true;
    $("#progress").hidden = false;
    $("#upload-result").hidden = true;
    try {
      const result = await readPack(file);
      state.offers = [...result.offers, ...state.offers];
      render();
      $("#upload-result").innerHTML = `
        <p class="success"><strong>Found ${result.offers.length} offer${result.offers.length === 1 ? "" : "s"}</strong> in ${esc(result.pack_name || file.name)}. They're waiting in “To post”.</p>
        ${result.more_offers_left_out ? `<p class="muted small">This pack had about ${result.more_offers_left_out} more good offer${result.more_offers_left_out === 1 ? "" : "s"}. The studio picked the best ${result.offers.length} to keep it manageable. To get the others, upload the pages they're on as a separate PDF.</p>` : ""}
        <details><summary>Left out ${result.excluded.length} agent-only or expired item${result.excluded.length === 1 ? "" : "s"}</summary>
          <ul>${result.excluded.map((x) => `<li><strong>${esc(x.item)}</strong>: ${esc(x.reason)}</li>`).join("")}</ul>
        </details>
        <button class="btn primary" data-goto="drafts">See the posts</button>`;
      $("#upload-result").hidden = false;
      $("#upload-form").reset();
      $("#pdf-name").textContent = "Tap to choose a PDF";
    } catch (err) {
      $("#upload-result").innerHTML = `<p class="error">${esc(err.message)}</p>`;
      $("#upload-result").hidden = false;
    } finally {
      $("#progress").hidden = true;
      $("#upload-btn").disabled = false;
    }
  });
}


// ---------- Competitors ----------

// Only open links that are plain web addresses.
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "")) ? String(u) : "");

const linkTo = (u, text) => {
  const url = safeUrl(u);
  if (!url) return "";
  let label = text;
  try {
    label ||= new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
};

const list = (items) => (items && items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "");

const KIND = { independent: "Independent shop", chain: "Chain branch", homeworker: "Home-based agent", online: "Online" };
const num = (n) => (typeof n === "number" ? n.toLocaleString("en-GB") : "");
const row = (label, value) => (value ? `<p class="small"><strong>${esc(label)}:</strong> ${value}</p>` : "");

function competitorCard(c) {
  const facts = [
    KIND[c.kind] || c.kind,
    c.town,
    c.distance_miles != null ? `${c.distance_miles} miles away` : "",
  ].filter(Boolean);
  const links = [linkTo(c.website, "Website"), linkTo(c.facebook, "Facebook"), linkTo(c.instagram, "Instagram")].filter(Boolean);
  const offers = (c.offers_seen || [])
    .map((o) => `<li>${esc(o.title)}${o.price ? ` <strong>${esc(o.price)}</strong>` : ""}${o.source ? ` ${linkTo(o.source, "source")}` : ""}</li>`)
    .join("");
  const size = c.size && (c.size.estimate || c.size.branches > 1)
    ? esc([c.size.estimate, c.size.branches > 1 ? `${c.size.branches} branches` : ""].filter(Boolean).join(", ")) +
      (c.size.basis ? ` <span class="muted">(${esc(c.size.basis)})</span>` : "")
    : "";
  const so = c.social || {};
  const social = [
    so.facebook_followers != null ? `Facebook ${num(so.facebook_followers)} followers` : "",
    so.instagram_followers != null ? `Instagram ${num(so.instagram_followers)} followers` : "",
    so.posts_per_month != null ? `about ${num(so.posts_per_month)} posts a month` : "",
    so.last_post || c.last_social_post ? `last post ${prettyDate(so.last_post || c.last_social_post)}` : "",
  ].filter(Boolean).map(esc).join(" · ") + (so.topics ? `. ${esc(so.topics)}` : "");
  const reviews = c.google_rating != null ? `${esc(c.google_rating)}★${c.google_reviews != null ? ` from ${esc(num(c.google_reviews))} reviews` : ""}` : "";
  const ids = [c.abta ? `ABTA ${c.abta}` : "", c.atol ? `ATOL ${c.atol}` : ""].filter(Boolean).join(" · ");
  return `<article class="card competitor">
    <h3>${esc(c.name)}</h3>
    <p class="muted small">${facts.map(esc).join(" · ")}</p>
    ${c.address || c.phone ? `<p class="small">${esc([c.address, c.phone].filter(Boolean).join(" · "))}</p>` : ""}
    ${links.length ? `<p class="small links">${links.join(" · ")}</p>` : ""}
    ${row("Network", esc(c.network || "") + (ids ? ` <span class="muted">(${esc(ids)})</span>` : ""))}
    ${row("Size", size)}
    ${row("Social media", social)}
    ${row("Reviews", reviews)}
    ${row("Website", esc(c.website_note || ""))}
    ${row("Known for", esc((c.specialities || []).filter(Boolean).join(", ")))}
    ${offers ? `<p class="small"><strong>Offers seen</strong></p><ul class="small">${offers}</ul>` : ""}
    ${row("Also", esc(c.other || ""))}
    ${row("Doing well", esc(c.what_they_do_well || ""))}
    ${row("Where Wardle can stand out", esc(c.gaps || ""))}
    ${c.sources?.length ? `<details><summary class="small">Sources</summary><ul>${c.sources.map((u) => `<li>${linkTo(u)}</li>`).join("")}</ul></details>` : ""}
  </article>`;
}

const VERDICT = { saturated: "Saturated", busy: "Busy", "under-served": "Under-served" };

function areasTable(areas) {
  if (!areas?.length) return "";
  const order = { saturated: 0, busy: 1, "under-served": 2 };
  const rows = [...areas]
    .sort((a, b) => (order[a.verdict] ?? 3) - (order[b.verdict] ?? 3) || (b.competitors || 0) - (a.competitors || 0))
    .map((a) => `<tr><td>${esc(a.town)}</td><td class="n">${esc(a.competitors ?? "")}</td><td><span class="verdict ${esc(a.verdict || "")}">${esc(VERDICT[a.verdict] || a.verdict || "")}</span></td><td>${esc(a.note || "")}</td></tr>`)
    .join("");
  return `<div class="card"><h3>Where the competition is</h3><div class="table-wrap"><table class="areas"><thead><tr><th>Town</th><th class="n">Agents</th><th>Verdict</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

export function renderCompetitorReport(report) {
  // Shops and chains first, home-based sole traders after them.
  const comps = [...(report.competitors || [])].sort((a, b) => (a.kind === "homeworker") - (b.kind === "homeworker"));
  return `
    ${report.summary ? `<div class="card"><h3>Summary</h3><p>${esc(report.summary)}</p></div>` : ""}
    ${report.takeaways?.length ? `<div class="card"><h3>Ideas for Wardle Travel</h3>${list(report.takeaways)}</div>` : ""}
    ${areasTable(report.areas)}
    ${report.changes?.length ? `<div class="card"><h3>What changed since last time</h3>${list(report.changes)}</div>` : ""}
    <div class="competitor-list">${comps.map(competitorCard).join("")}</div>
    ${report.sources_note ? `<p class="muted small">${esc(report.sources_note)}</p>` : ""}`;
}

// ---------- Competitor map (Leaflet, served from /vendor) ----------

const HOME = { lat: 52.987386, lng: -1.988561 };
const MILE = 1609.344;
const mapState = { map: null, layer: null, report: null };

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  loadLeaflet.p ||= new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/vendor/leaflet/leaflet.css";
    document.head.append(css);
    const js = document.createElement("script");
    js.src = "/vendor/leaflet/leaflet.js";
    js.onload = () => resolve(window.L);
    js.onerror = () => reject(new Error("The map couldn't load."));
    document.head.append(js);
  });
  return loadLeaflet.p;
}

const STYLE = {
  chain: { color: "#5c1f22", fillColor: "#5c1f22" },
  independent: { color: "#c7383c", fillColor: "#c7383c" },
  online: { color: "#c7383c", fillColor: "#c7383c" },
  homeworker: { color: "#8a5a00", fillColor: "#d9a441", dashArray: "4 4" },
};

function drawMap() {
  const { map, report } = mapState;
  if (!map || !report) return;
  const L = window.L;
  const radius = Number($("#comp-radius").value) * MILE;
  const withHome = $("#comp-homeworkers").checked;
  mapState.layer?.remove();
  const layer = L.layerGroup().addTo(map);
  mapState.layer = layer;
  const home = report.home?.lat != null ? report.home : HOME;
  const ring = L.circle([home.lat, home.lng], { radius: (report.home?.radius_miles || 15) * MILE, color: "#ff5a5f", weight: 2, dashArray: "8 6", fill: false, interactive: false }).addTo(layer);
  if (!mapState.fitted) {
    map.fitBounds(ring.getBounds(), { padding: [4, 4] });
    mapState.fitted = true;
  }
  const comps = (report.competitors || []).filter((c) => typeof c.lat === "number" && typeof c.lng === "number" && (withHome || c.kind !== "homeworker"));
  for (const c of radius ? comps : []) {
    const st = STYLE[c.kind] || STYLE.independent;
    L.circle([c.lat, c.lng], { radius, weight: 1, opacity: 0.5, fillOpacity: 0.13, interactive: false, ...st }).addTo(layer);
  }
  for (const c of comps) {
    const st = STYLE[c.kind] || STYLE.independent;
    const dot = L.circleMarker([c.lat, c.lng], { radius: 6, weight: 2, color: "#fff", fillColor: st.color, fillOpacity: 1 }).addTo(layer);
    const bits = [KIND[c.kind] || c.kind, c.network, c.size?.estimate, c.distance_miles != null ? `${c.distance_miles} miles` : ""].filter(Boolean);
    dot.bindPopup(`<strong>${esc(c.name)}</strong><br>${esc(c.town || "")}<br><span class="small">${bits.map(esc).join(" · ")}</span>${c.location_precision === "town" ? '<br><em class="small">Placed at the town centre</em>' : ""}`);
    dot.bindTooltip(esc(c.name));
  }
  L.circleMarker([home.lat, home.lng], { radius: 9, weight: 3, color: "#fff", fillColor: "#ff5a5f", fillOpacity: 1 })
    .bindPopup("<strong>Wardle Travel</strong><br>Cheadle Shopping Centre")
    .addTo(layer);
}

async function showMap(report) {
  const card = $("#comp-map-card");
  if (!(report.competitors || []).some((c) => typeof c.lat === "number")) {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  try {
    const L = await loadLeaflet();
    if (!mapState.map) {
      mapState.map = L.map("comp-map", { scrollWheelZoom: false, zoomSnap: 0.25 }).setView([HOME.lat, HOME.lng], 10);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(mapState.map);
    }
    mapState.report = report;
    drawMap();
    setTimeout(() => {
      mapState.map.invalidateSize();
      mapState.fitted = false;
      drawMap();
    }, 50);
  } catch (err) {
    card.hidden = true;
    toast(err.message);
  }
}

$("#comp-radius").addEventListener("change", drawMap);
$("#comp-homeworkers").addEventListener("change", drawMap);

async function loadCompetitors(month) {
  const empty = $("#comp-empty");
  const out = $("#comp-report");
  if (!state.status?.configured?.insights) {
    empty.textContent = "Reports aren't connected yet. Add the INSIGHTS_GITHUB_TOKEN secret (see the studio README).";
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  out.innerHTML = '<p class="muted">Loading the report…</p>';
  try {
    const { report, history } = await api(`/api/insights/competitors${month ? `?month=${month}` : ""}`);
    if (!report) {
      out.innerHTML = "";
      empty.textContent = "No report yet. The first one appears after the monthly check runs.";
      empty.hidden = false;
      return;
    }
    const sel = $("#comp-month");
    if (!month) {
      sel.innerHTML = `<option value="">Latest</option>` + history.map((m) => `<option value="${esc(m)}">${esc(new Date(m + "-15").toLocaleDateString("en-GB", { month: "long", year: "numeric" }))}</option>`).join("");
      sel.hidden = history.length < 2;
    }
    const when = report.generated_at ? new Date(report.generated_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
    $("#comp-meta").textContent = `${(report.competitors || []).length} competitors${report.area ? ` · ${report.area}` : ""}${when ? ` · checked ${when}` : ""}. Facts come from public listings and may be out of date.`;
    out.innerHTML = renderCompetitorReport(report);
    showMap(report);
  } catch (err) {
    out.innerHTML = "";
    empty.textContent = err.message;
    empty.hidden = false;
  }
}

$("#comp-month").addEventListener("change", (e) => loadCompetitors(e.target.value));

// ---------- Start ----------

async function start() {
  try {
    state.status = await api("/api/status");
  } catch {
    return showLogin();
  }
  $("#login").hidden = true;
  $("#app").hidden = false;
  $("#logout").hidden = false;
  renderBanners();
  state.library = await fetch("/library/library.json")
    .then((r) => (r.ok ? r.json() : { images: [] }))
    .then((d) => d.images || [])
    .catch(() => []);
  state.offers = await api("/api/offers");
  render();
  if (state.offers.some((o) => o.status === "draft")) showTab("drafts");
}

document.addEventListener("click", async (e) => {
  const tab = e.target.closest("[data-tab]")?.dataset.tab || e.target.closest("[data-goto]")?.dataset.goto;
  if (tab) showTab(tab);
  const site = e.target.closest("[data-site]");
  if (site) {
    const id = site.closest("[data-id]").dataset.id;
    site.disabled = true;
    try {
      await setOnSite(state.offers.find((o) => o.id === id), site.dataset.site === "on");
      render();
    } catch (err) {
      toast(err.message);
      site.disabled = false;
    }
  }
});

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#login-error").hidden = true;
  try {
    await api("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: $("#password").value }),
    });
    $("#password").value = "";
    start();
  } catch (err) {
    $("#login-error").textContent = err.message;
    $("#login-error").hidden = false;
  }
});

$("#logout").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" }).catch(() => {});
  showLogin();
});

wireUpload();
start();
