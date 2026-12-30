// Wardle Travel demo site: shared header/footer, passcode gate and small
// interactive bits. No build step, so this runs as-is on GitHub Pages.

// ---------- Business details ----------

// Real branch details. Address and phone from the public directory listings;
// opening hours confirmed by the owner on 30 Dec 2026.
const BUSINESS = {
  name: "Wardle Travel",
  branch: {
    name: "Wardle Travel Cheadle",
    address: ["6 Cheadle Shopping Centre", "Cheadle, Stoke-on-Trent", "ST10 1UT"],
    phone: "01538 755554",
    email: "", // add a public email here once there is one
    hours: [
      ["Monday", "10:00 – 16:00"],
      ["Tuesday", "10:00 – 16:00"],
      ["Wednesday", "Closed"],
      ["Thursday", "10:00 – 16:00"],
      ["Friday", "10:00 – 16:00"],
      ["Saturday", "10:00 – 16:00"],
      ["Sunday", "Closed"],
    ],
    hoursSummary: "Mon, Tue, Thu, Fri and Sat 10:00 – 16:00",
    hoursNote: "",
  },
};

const mapEmbedUrl = (address) =>
  "https://www.google.com/maps?output=embed&q=" + encodeURIComponent(["Wardle Travel"].concat(address).join(", "));

const tel = (phone) => "tel:+44" + phone.replace(/\s/g, "").replace(/^0/, "");
const directionsUrl = (address) =>
  "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address.join(", "));

// ---------- Passcode gate ----------

// This is only a light hiding mechanism: GitHub Pages is public and the page
// source can still be read. We store a SHA-256 hash rather than the passcode
// itself so it is not sitting in plain text. To change it, hash the new
// passcode (e.g. `echo -n "newcode" | sha256sum`) and paste it here.
const PASSCODE_SHA256 = "ea6dde513590cc54f69da774b646a139f4f07ba5fe6a17b3e9a88cfc5c157c04";
const GATE_KEY = "wt_unlocked";

async function sha256(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function isUnlocked() {
  try {
    return sessionStorage.getItem(GATE_KEY) === PASSCODE_SHA256;
  } catch {
    return false;
  }
}

function renderGate() {
  const gate = document.getElementById("gate");
  gate.innerHTML = `
    <form class="gate-card" id="gate-form">
      <div class="logo">${logoHtml()}</div>
      <h1>Private preview</h1>
      <p>This demo site is not public yet. Enter the passcode to continue.</p>
      <input type="password" id="gate-input" placeholder="Passcode" autocomplete="current-password" autofocus />
      <p class="gate-error" id="gate-error" role="alert"></p>
      <button type="submit" class="btn btn-accent btn-block">Continue</button>
    </form>`;

  const input = document.getElementById("gate-input");
  const error = document.getElementById("gate-error");

  input.addEventListener("input", () => (error.textContent = ""));
  document.getElementById("gate-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const hash = await sha256(input.value.trim());
    if (hash === PASSCODE_SHA256) {
      try {
        sessionStorage.setItem(GATE_KEY, hash);
      } catch {
        /* storage blocked: stay unlocked for this page view only */
      }
      document.documentElement.classList.remove("locked");
      window.scrollTo(0, 0);
    } else {
      error.textContent = "Incorrect passcode.";
      input.select();
    }
  });
  input.focus();
}

// ---------- Shared layout ----------

const COMPASS_SVG =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.2"/><path d="M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3z" fill="currentColor" stroke="none"/><path d="M12 2.8v1.6M12 19.6v1.6M2.8 12h1.6M19.6 12h1.6"/></svg>';

function logoHtml() {
  return `
    <span class="logo-mark" aria-hidden="true">${COMPASS_SVG}</span>
    <span class="logo-text"><strong>Wardle Travel</strong><span>Independent travel agents</span></span>`;
}

const NAV = [
  ["index.html", "Home"],
  ["offers.html", "Offers"],
  ["about.html", "About"],
  ["contact.html", "Contact"],
];

function renderHeader() {
  const current = location.pathname.split("/").pop() || "index.html";
  const b = BUSINESS.branch;
  const links = NAV.map(
    ([href, label]) => `<a href="${href}" class="${href === current ? "active" : ""}">${label}</a>`
  ).join("");

  document.getElementById("site-header").innerHTML = `
    <div class="demo-banner">Preview site · not yet public</div>
    <div class="topbar">
      <div class="container">
        <span class="topbar-links">
          <span>Call us on <a href="${tel(b.phone)}">${b.phone}</a></span>
          <span class="topbar-tagline">${b.address.slice(0, 2).join(", ")}</span>
        </span>
        ${socialHtml("topbar-social")}
      </div>
    </div>
    <header class="site-header">
      <div class="container">
        <a href="index.html" class="logo" aria-label="Wardle Travel home">${logoHtml()}</a>
        <button class="nav-toggle" id="nav-toggle" aria-label="Open menu" aria-expanded="false">☰</button>
        <nav class="nav" id="nav">
          ${links}
          <a href="${tel(b.phone)}" class="btn btn-primary">Call ${b.phone}</a>
        </nav>
      </div>
    </header>`;

  const toggle = document.getElementById("nav-toggle");
  const nav = document.getElementById("nav");
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "✕" : "☰";
  });
}

function renderFooter() {
  const year = new Date().getFullYear();
  const b = BUSINESS.branch;
  document.getElementById("site-footer").innerHTML = `
    <footer class="site-footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <a href="index.html" class="logo">${logoHtml()}</a>
            <p>Your local independent travel agency in Cheadle Shopping Centre.</p>
            ${socialHtml()}
          </div>
          <div>
            <h4>Wardle Travel</h4>
            <ul>
              <li><a href="index.html">Home</a></li>
              <li><a href="offers.html">Current offers</a></li>
              <li><a href="about.html">About us</a></li>
              <li><a href="contact.html">Contact us</a></li>
              <li><a href="privacy.html">Privacy and cookies</a></li>
            </ul>
          </div>
          <div>
            <h4>Before you travel</h4>
            <ul>
              <li><a href="https://www.gov.uk/foreign-travel-advice" target="_blank" rel="noopener">Foreign travel advice</a></li>
              <li><a href="https://travelaware.campaign.gov.uk/" target="_blank" rel="noopener">Travel Aware</a></li>
            </ul>
          </div>
          <div>
            <h4>Visit us</h4>
            <ul>
              <li>${b.address.join("<br>")}</li>
              <li><a href="${tel(b.phone)}">${b.phone}</a></li>
              ${b.email ? `<li><a href="mailto:${b.email}">${b.email}</a></li>` : ""}
              <li>${b.hoursSummary}</li>
            </ul>
          </div>
        </div>
        <div class="footer-legal">
          <p>© ${year} Wardle Travel, ${b.address.join(", ")}.</p>
        </div>
      </div>
    </footer>
    <div class="modal-backdrop" id="placeholder-modal" role="dialog" aria-modal="true" aria-labelledby="placeholder-title">
      <div class="modal">
        <div class="big modal-icon">${COMPASS_SVG}</div>
        <h3 id="placeholder-title">Coming soon</h3>
        <p id="placeholder-text">This is a placeholder in the demo site and isn't connected to anything yet.</p>
        <button class="btn btn-accent" data-close-modal>Got it</button>
      </div>
    </div>`;
}

// ---------- Placeholder interactions ----------

function showPlaceholder(text, title) {
  const modal = document.getElementById("placeholder-modal");
  document.getElementById("placeholder-title").textContent = title || "Coming soon";
  document.getElementById("placeholder-text").textContent =
    text || "This is a placeholder in the demo site and isn't connected to anything yet.";
  modal.classList.add("open");
}

function wirePlaceholders() {
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-placeholder]");
    if (trigger) {
      e.preventDefault();
      showPlaceholder(trigger.dataset.placeholder || undefined, trigger.dataset.placeholderTitle);
    }
    if (e.target.closest("[data-close-modal]") || e.target.id === "placeholder-modal") {
      document.getElementById("placeholder-modal").classList.remove("open");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.getElementById("placeholder-modal")?.classList.remove("open");
  });

  // Every form on the demo is a placeholder: show a friendly message instead of submitting.
  document.querySelectorAll("form[data-demo-form]").forEach((form) => {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      showPlaceholder(form.dataset.demoForm || undefined);
    });
  });
}

function wireCarousels() {
  document.querySelectorAll("[data-carousel]").forEach((wrap) => {
    const track = wrap.querySelector(".reviews");
    const step = () => track.querySelector(".review").offsetWidth + 20;
    wrap.querySelector("[data-prev]")?.addEventListener("click", () => track.scrollBy({ left: -step() }));
    wrap.querySelector("[data-next]")?.addEventListener("click", () => track.scrollBy({ left: step() }));
  });
}

// Show one age picker per child when the Children count changes.
function wireChildAges() {
  const count = document.querySelector("[data-child-count]");
  const wrap = document.querySelector("[data-child-ages]");
  if (!count || !wrap) return;
  const grid = wrap.querySelector(".child-ages-grid");

  const ageOptions = ['<option value="" selected disabled>Age</option>']
    .concat(Array.from({ length: 18 }, (_, age) => `<option value="${age}">${age === 0 ? "Under 1" : age}</option>`))
    .join("");

  count.addEventListener("change", () => {
    const n = Number(count.value);
    // Keep any ages already picked when the count goes up or down.
    const previous = Array.from(grid.querySelectorAll("select"), (sel) => sel.value);
    grid.innerHTML = Array.from(
      { length: n },
      (_, i) => `
        <div class="field">
          <label for="b-child-${i + 1}">Child ${i + 1}</label>
          <select id="b-child-${i + 1}" required>${ageOptions}</select>
        </div>`
    ).join("");
    grid.querySelectorAll("select").forEach((sel, i) => {
      if (previous[i]) sel.value = previous[i];
    });
    wrap.hidden = n === 0;
  });
}

// Fills any element marked data-branch with the branch card, and
// data-hours with the opening hours table.
const PIN_SVG =
  '<svg class="pin" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';

const PHONE_SVG =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16.5v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.5 5.2 2 2 0 0 1 4.5 3h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.4 10.9a16 16 0 0 0 4.7 4.7l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>';
const CLOCK_SVG =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

function renderBranch() {
  const b = BUSINESS.branch;
  document.querySelectorAll("[data-branch]").forEach((el) => {
    el.innerHTML = `
      <div class="card branch">
        <h3>${PIN_SVG} ${b.name}</h3>
        <dl>
          <dt>Address</dt><dd>${b.address.join("<br>")}</dd>
          <dt>Phone</dt><dd><a href="${tel(b.phone)}">${b.phone}</a></dd>
          ${b.email ? `<dt>Email</dt><dd><a href="mailto:${b.email}">${b.email}</a></dd>` : ""}
        </dl>
        <div class="actions">
          <a href="${tel(b.phone)}" class="btn btn-accent">Call us</a>
          <a href="${directionsUrl(b.address)}" target="_blank" rel="noopener" class="btn btn-ghost">Get directions</a>
          ${el.hasAttribute("data-branch-link") ? '<a href="contact.html" class="btn btn-ghost">View branch details</a>' : ""}
        </div>
      </div>`;
  });
  document.querySelectorAll("[data-hours]").forEach((el) => {
    el.innerHTML = `
      <table class="hours">
        ${b.hours.map(([day, time]) => `<tr><th>${day}</th><td class="${time === "Closed" ? "closed" : ""}">${time}</td></tr>`).join("")}
      </table>
      ${b.hoursNote ? `<p class="hours-note">${b.hoursNote}</p>` : ""}`;
  });
  document.querySelectorAll("[data-map]").forEach((el) => {
    // Google Maps sets its own cookies, so the map only loads when the visitor
    // asks for it (PECR consent). Until then nothing is sent to Google.
    el.innerHTML = `
      <div class="map-consent">
        ${PIN_SVG}
        <p>The map is provided by Google, which sets its own cookies when it loads. See our <a href="privacy.html">privacy and cookies</a> page.</p>
        <div class="actions">
          <button type="button" class="btn btn-accent" data-load-map>Show the map</button>
          <a href="${directionsUrl(b.address)}" target="_blank" rel="noopener" class="btn btn-ghost">Open in Google Maps</a>
        </div>
      </div>`;
    el.querySelector("[data-load-map]").addEventListener("click", () => {
      el.innerHTML = `<iframe title="Map showing ${b.name}" src="${mapEmbedUrl(b.address)}" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`;
    });
  });
  document.querySelectorAll("[data-contact-options]").forEach((el) => {
    el.innerHTML = `
      <a class="contact-option" href="${tel(b.phone)}">
        <span class="icon">${PHONE_SVG}</span>
        <strong>Call us</strong>
        <span class="text">Speak to the team on <b>${b.phone}</b></span>
        <span class="go">${b.phone}</span>
      </a>
      <a class="contact-option" href="${directionsUrl(b.address)}" target="_blank" rel="noopener">
        <span class="icon">${PIN_SVG}</span>
        <strong>Visit the shop</strong>
        <span class="text">${b.address.join(", ")}</span>
        <span class="go">Get directions</span>
      </a>
      <a class="contact-option" href="contact.html">
        <span class="icon">${CLOCK_SVG}</span>
        <strong>Opening hours</strong>
        <span class="text">${b.hoursSummary}. Closed Wednesday and Sunday.</span>
        <span class="go">See all hours</span>
      </a>`;
  });
  document.querySelectorAll("[data-phone]").forEach((el) => {
    el.textContent = b.phone;
    if (el.tagName === "A") el.href = tel(b.phone);
  });
}

// ---------- Boot ----------

document.addEventListener("DOMContentLoaded", () => {
  renderHeader();
  renderFooter();
  renderBranch();
  wirePlaceholders();
  wireCarousels();
  wireChildAges();
  if (document.documentElement.classList.contains("locked")) renderGate();
});

// Decide lock state as early as possible so content never flashes.
if (isUnlocked()) document.documentElement.classList.remove("locked");

// ---------- Social links and latest offers ----------

// The real pages aren't linked yet. While a URL is empty, the icon opens a
// "coming soon" message instead. Paste the page address here once it's live.
const SOCIAL = {
  facebook: "",
  instagram: "",
};

const SOCIAL_SOON = {
  facebook: "Our Facebook page is coming soon. We'll share our latest holiday offers there, so check back shortly.",
  instagram: "Our Instagram page is coming soon. Holiday inspiration and offers will be on the way shortly.",
};

const cap = (s) => s[0].toUpperCase() + s.slice(1);

// Attributes for a social link: the real page, or the coming-soon message.
const socialAttrs = (name) =>
  SOCIAL[name]
    ? `href="${SOCIAL[name]}" target="_blank" rel="noopener"`
    : `href="#" data-placeholder="${SOCIAL_SOON[name]}" data-placeholder-title="${cap(name)} coming soon"`;

const SOCIAL_ICONS = {
  facebook:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H7.9v3h2.6V21h3z"/></svg>',
  instagram:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 7.3a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4zm0 7.7a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm6-7.9a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0zM21 8.1c-.1-1.6-.4-3-1.6-4.1S16.9 2.6 15.3 2.5c-1.7-.1-5-.1-6.6 0-1.6.1-3 .4-4.1 1.6S3.1 6.5 3 8.1c-.1 1.7-.1 6.1 0 7.8.1 1.6.4 3 1.6 4.1s2.5 1.5 4.1 1.6c1.7.1 5 .1 6.6 0 1.6-.1 3-.4 4.1-1.6s1.5-2.5 1.6-4.1c.1-1.7.1-6.1 0-7.8zm-2.1 9.6a3.1 3.1 0 0 1-1.7 1.7c-1.2.5-4.1.4-5.2.4s-4 .1-5.2-.4a3.1 3.1 0 0 1-1.7-1.7c-.5-1.2-.4-4.1-.4-5.7s-.1-4.5.4-5.7a3.1 3.1 0 0 1 1.7-1.7c1.2-.5 4.1-.4 5.2-.4s4-.1 5.2.4a3.1 3.1 0 0 1 1.7 1.7c.5 1.2.4 4.1.4 5.7s.1 4.5-.4 5.7z"/></svg>',
};

function socialHtml(cls = "social-row") {
  return `<div class="${cls}">${Object.keys(SOCIAL_ICONS)
    .map((name) => `<a ${socialAttrs(name)} aria-label="Wardle Travel on ${cap(name)}" title="${cap(name)}">${SOCIAL_ICONS[name]}</a>`)
    .join("")}</div>`;
}

const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Offers are published from the Wardle Offer Studio, which keeps
// offers/offers.json up to date. Expired offers (book_by in the past) are
// dropped, and the newest (published_at) come first; offers without a date
// keep the order they have in the file.
//
// data-offers="home": one row, as many cards as fit across (3 on phones),
// and the section stays hidden when there are none.
// data-offers="page": the same first row, then "Show more" adds a row at a time.
async function renderOffers() {
  const section = document.querySelector("[data-offers]");
  if (!section) return;
  const mode = section.dataset.offers;
  const showEmpty = () => {
    const empty = section.querySelector("[data-offers-empty]");
    if (empty) empty.hidden = false;
  };
  let data;
  try {
    const res = await fetch("offers/offers.json", { cache: "no-cache" });
    if (!res.ok) return showEmpty();
    data = await res.json();
  } catch {
    return showEmpty();
  }
  const today = new Date().toISOString().slice(0, 10);
  const offers = (data.offers || [])
    .map((o, i) => ({ o, i }))
    .filter(({ o }) => !o.book_by || o.book_by >= today)
    .sort((a, b) => (b.o.published_at || "").localeCompare(a.o.published_at || "") || a.i - b.i)
    .map(({ o }) => o);

  const follow = section.querySelector("[data-follow-wrap]");
  if (follow) follow.innerHTML = `<a class="btn btn-ghost" ${socialAttrs("facebook")}>Follow us on Facebook for new offers</a>`;
  if (!offers.length) return showEmpty();

  const b = BUSINESS.branch;
  const date = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const grid = section.querySelector("[data-offer-grid]");
  grid.innerHTML = offers
    .map(
      (o) => `<article class="offer-card">
        ${o.image ? `<img src="${escapeHtml(o.image)}" alt="" loading="lazy">` : `<div class="offer-card-art"><span>${escapeHtml(o.headline || o.title)}</span></div>`}
        <div class="offer-card-body">
          <span class="kicker">${escapeHtml(o.supplier)}</span>
          <h3>${escapeHtml(o.title)}</h3>
          ${o.price_from ? `<p class="offer-price">${escapeHtml(o.price_from)}</p>` : ""}
          ${o.price_from && o.price_basis ? `<p class="offer-price-basis">${escapeHtml(o.price_basis)}</p>` : ""}
          <p class="muted">${escapeHtml(o.summary)}</p>
          <p class="offer-meta">${o.book_by ? `Book by ${date(o.book_by)}` : ""}${o.book_by && o.travel_dates ? " · " : ""}${escapeHtml(o.travel_dates || "")}</p>
          <a class="btn btn-accent" href="${tel(b.phone)}">Call us about this</a>
        </div>
      </article>`,
    )
    .join("");
  section.hidden = false;

  const cards = Array.from(grid.children);
  const more = section.querySelector("[data-offers-more]");
  let rows = 1;
  const perRow = () => {
    const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
    return cols > 1 ? cols : 3;
  };
  const layout = () => {
    const limit = perRow() * rows;
    cards.forEach((card, i) => (card.hidden = i >= limit));
    if (more) more.hidden = cards.length <= limit;
    const all = section.querySelector('a[href="offers.html"]');
    if (all) all.hidden = mode === "home" && cards.length <= limit;
  };
  more?.addEventListener("click", () => {
    rows += 1;
    layout();
  });
  layout();
  window.addEventListener("resize", layout);
}

document.addEventListener("DOMContentLoaded", renderOffers);
