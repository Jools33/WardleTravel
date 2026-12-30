import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";
import { siteOffers } from "../src/sites.js";

const kv = () => {
  const m = new Map();
  return { get: async (k, t) => (m.has(k) ? (t === "json" ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => m.set(k, v) };
};
const env = () => ({ STUDIO: kv(), STUDIO_PASSWORD: "pw", SESSION_SECRET: "secret-secret-secret" });
const ctx = { waitUntil() {} };
const req = (path, init = {}) => new Request("https://studio.test" + path, init);

test("API needs a login", async () => {
  const res = await worker.fetch(req("/api/offers"), env(), ctx);
  assert.equal(res.status, 401);
});

test("wrong password is refused, right one gives a working session", async () => {
  const e = env();
  const bad = await worker.fetch(req("/api/login", { method: "POST", body: JSON.stringify({ password: "nope" }) }), e, ctx);
  assert.equal(bad.status, 401);
  const good = await worker.fetch(req("/api/login", { method: "POST", body: JSON.stringify({ password: "pw" }) }), e, ctx);
  assert.equal(good.status, 200);
  const cookie = good.headers.get("set-cookie").split(";")[0];
  const offers = await worker.fetch(req("/api/offers", { headers: { cookie } }), e, ctx);
  assert.equal(offers.status, 200);
  assert.deepEqual(await offers.json(), []);
  const forged = await worker.fetch(req("/api/offers", { headers: { cookie: cookie.replace(/.$/, "0") + "x" } }), e, ctx);
  assert.equal(forged.status, 401);
});

test("website list keeps offers put on the site that are still live", () => {
  const list = siteOffers(
    [
      { id: "a", on_site: true, status: "published", book_by: "2027-02-01", published: "2026-12-30" },
      { id: "b", on_site: true, status: "published", book_by: "2026-12-01" },
      { id: "c", on_site: false, status: "published", book_by: null },
      { id: "d", on_site: true, status: "draft", book_by: null, site_since: "2026-12-29" },
      { id: "e", on_site: true, status: "published", book_by: null, published: "2026-12-31" },
    ],
    "2026-12-30",
  );
  assert.deepEqual(list.map((o) => o.id), ["e", "a", "d"]);
  assert.equal(list[0].published_at, "2026-12-31");
});

test("website list carries the price basis and the flights flag", () => {
  const [o] = siteOffers([{ id: "a", on_site: true, price_from: "from £499pp", price_basis: "per person, two sharing", includes_flights: true }], "2026-12-30");
  assert.equal(o.price_basis, "per person, two sharing");
  assert.equal(o.includes_flights, true);
  const [old] = siteOffers([{ id: "b", on_site: true }], "2026-12-30");
  assert.equal(old.price_basis, null);
  assert.equal(old.includes_flights, false);
});

test("offer schema asks for the price basis and the flights flag", async () => {
  const { resultSchemaFor } = await import("../src/extract.js");
  const item = resultSchemaFor([]).properties.offers.items;
  for (const k of ["price_basis", "includes_flights"]) {
    assert.ok(item.required.includes(k));
    assert.ok(item.properties[k]);
  }
});

test("photo library schema keeps enum values and their type in step", async () => {
  const { resultSchemaFor } = await import("../src/extract.js");
  const schema = resultSchemaFor([{ file: "a.jpg", title: "A", tags: [] }]);
  const bg = schema.properties.offers.items.properties.background;
  for (const option of bg.anyOf) {
    if (option.enum) assert.ok(option.enum.every((v) => typeof v === option.type));
  }
  assert.ok(bg.anyOf.some((o) => o.type === "null"));
});

test("every library photo has a thumbnail", async () => {
  const fs = await import("node:fs");
  const lib = JSON.parse(fs.readFileSync(new URL("../../images/library/library.json", import.meta.url)));
  for (const img of lib.images) {
    assert.ok(fs.existsSync(new URL(`../../images/library/thumbs/${img.file}`, import.meta.url)), `missing thumbs/${img.file}`);
  }
});

test("captions are tidied", async () => {
  const { tidyCaption } = await import("../src/extract.js");
  assert.equal(tidyCaption("Hook ☀️\\n\\nSell  \n\n\n\n✈️ A\n⏰ B"), "Hook ☀️\n\nSell\n\n✈️ A\n⏰ B");
});

test("competitor report is read from the private repo and needs a login", async () => {
  const e = { ...env(), INSIGHTS_GITHUB_TOKEN: "t", INSIGHTS_REPO: "o/r", INSIGHTS_BRANCH: "claude/insights" };
  const seen = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    seen.push([String(url), init.headers.authorization]);
    if (String(url).includes("latest.json")) return new Response(JSON.stringify({ month: "2027-01", competitors: [{ name: "A" }] }));
    return new Response(JSON.stringify([{ name: "latest.json" }, { name: "2026-12.json" }, { name: "2027-01.json" }]));
  };
  try {
    const anon = await worker.fetch(req("/api/insights/competitors"), e, ctx);
    assert.equal(anon.status, 401);
    const login = await worker.fetch(req("/api/login", { method: "POST", body: JSON.stringify({ password: "pw" }) }), e, ctx);
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const res = await worker.fetch(req("/api/insights/competitors", { headers: { cookie } }), e, ctx);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.report.competitors[0].name, "A");
    assert.deepEqual(data.history, ["2027-01", "2026-12"]);
    assert.match(seen[0][0], /\/repos\/o\/r\/contents\/reports\/competitors\/latest\.json\?ref=claude%2Finsights$/);
    assert.equal(seen[0][1], "Bearer t");
    const bad = await worker.fetch(req("/api/insights/competitors?month=../x", { headers: { cookie } }), e, ctx);
    assert.equal(bad.status, 400);
  } finally {
    globalThis.fetch = realFetch;
  }
});
