// Finds (or creates) the KV namespace the studio stores offers in, and writes
// its id into wrangler.toml before deploying. Run from the studio folder.
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const TITLE = "wardle-offer-studio";
const wrangler = (...args) => execFileSync("npx", ["wrangler", ...args], { encoding: "utf8" });

const find = () => JSON.parse(wrangler("kv", "namespace", "list")).find((n) => n.title === TITLE || n.title.endsWith(TITLE));
let ns = find();
if (!ns) {
  wrangler("kv", "namespace", "create", TITLE);
  ns = find();
}
if (!ns) throw new Error("Could not find or create the KV namespace");
const toml = fs.readFileSync("wrangler.toml", "utf8").replace("REPLACED_BY_DEPLOY", ns.id);
fs.writeFileSync("wrangler.toml", toml);
console.log(`Using KV namespace ${ns.title}`);
