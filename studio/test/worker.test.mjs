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

test("website list keeps only published, live offers", () => {
  const list = siteOffers(
    [
      { id: "a", on_site: true, status: "published", book_by: "2027-02-01", published: "2026-12-30" },
      { id: "b", on_site: true, status: "published", book_by: "2026-12-01" },
      { id: "c", on_site: false, status: "published", book_by: null },
      { id: "d", on_site: true, status: "draft", book_by: null },
      { id: "e", on_site: true, status: "published", book_by: null, published: "2026-12-31" },
    ],
    "2026-12-30",
  );
  assert.deepEqual(list.map((o) => o.id), ["e", "a"]);
});
