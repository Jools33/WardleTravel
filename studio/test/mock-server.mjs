// Local stand-in for the Claude API, Facebook Graph API and GitHub API, so the
// studio can be tried end to end with `wrangler dev` and no real accounts.
import http from "node:http";
import fs from "node:fs";

const fixture = fs.readFileSync(new URL("./fixture.json", import.meta.url), "utf8");
const files = new Map();
const log = [];
const delay = Number(process.env.MOCK_DELAY_MS || 12000);

const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, "http://x");
    log.push({ method: req.method, path: url.pathname, headers: req.headers, size: body.length, text: body.length < 20000 ? body.toString() : body.subarray(0, 2000).toString() });

    if (url.pathname === "/_log") return send(res, 200, log);
    if (url.pathname === "/_files") return send(res, 200, Object.fromEntries([...files].map(([k, v]) => [k, v.length])));
    if (req.method === "POST" && url.pathname === "/v1/files")
      return send(res, 200, { id: "file_mock1", type: "file", filename: "x.pdf", size_bytes: body.length, mime_type: "application/pdf", created_at: new Date().toISOString() });
    if (req.method === "DELETE" && url.pathname.startsWith("/v1/files/")) return send(res, 200, { id: "file_mock1", type: "file_deleted" });
    if (req.method === "POST" && url.pathname === "/v1/messages") {
      if (body.toString().includes("Rewrite the Facebook")) {
        const parsed = JSON.parse(fixture).offers[0];
        const text = JSON.stringify({ facebook_caption: parsed.facebook_caption.replace("\n\n", "\\n\n\n\n"), instagram_caption: parsed.instagram_caption, hashtags: parsed.hashtags });
        return send(res, 200, { id: "msg_mock2", type: "message", role: "assistant", model: "claude-sonnet-5-6", content: [{ type: "text", text }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 3000, output_tokens: 400 } });
      }
      await new Promise((r) => setTimeout(r, delay));
      return send(res, 200, {
        id: "msg_mock", type: "message", role: "assistant", model: "claude-opus-5-6",
        content: [{ type: "text", text: fixture }], stop_reason: "end_turn", stop_sequence: null,
        usage: { input_tokens: 180000, output_tokens: 9000 },
      });
    }
    if (req.method === "POST" && /\/photos$/.test(url.pathname)) return send(res, 200, { id: "111", post_id: "999_111" });
    const gh = url.pathname.match(/^\/repos\/(.+?\/.+?)\/contents\/(.+)$/);
    if (gh) {
      const key = gh[1] + ":" + gh[2];
      if (req.method === "GET") return files.has(key) ? send(res, 200, { sha: "sha" + files.get(key).length, content: files.get(key) }) : send(res, 404, { message: "Not Found" });
      if (req.method === "PUT") {
        files.set(key, JSON.parse(body).content);
        return send(res, 200, { content: { path: gh[2] } });
      }
    }
    send(res, 404, { error: "mock: no route " + url.pathname });
  })
  .listen(8788, () => console.log("mock on 8788"));
