// Fake host for listing captures and browser QA — serves the bundle +
// fake-sdk and answers host calls over HTTP test endpoints. Synthetic
// data only.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, extname } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const bundleDir = join(here, "..", "bundle");
const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT || 4622);

const HOSTPORT = () => `http://127.0.0.1:${PORT}`;
const kv = new Map();
const llmCalls = [];
const kvFaults = { get: {}, set: {}, list: {} };
const kvDelays = {};
const fileStore = new Map(); // token → { path, mime, bytes, finalized }
const shareCalls = [];
const pubs = [];
let entryPayload = null;
let startup = { fail: false, delayMs: 0, hang: false };
let script = [];
const hangers = [];

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  const json = (v) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(v)); };
  const body = async () => {
    const d = await new Promise((r) => { let a = ""; req.on("data", (c) => (a += c)); req.on("end", () => r(a)); });
    try { return JSON.parse(d || "{}"); } catch { return { __bad: true }; }
  };

  if (url.pathname === "/__kv") {
    const args = await body();
    if (args.__bad) { res.writeHead(400); return res.end("bad json"); }
    const { op, key, value } = args;
    if (kvDelays[key] === "hang") { hangers.push(res); return; }
    if (kvDelays[key] > 0) await new Promise((r) => setTimeout(r, kvDelays[key]));
    const faultKey = Object.keys(kvFaults[op] ?? {}).find((k) => key.startsWith(k));
    if (faultKey && kvFaults[op][faultKey] > 0) {
      kvFaults[op][faultKey] -= 1;
      return json({ ok: false, error: { code: "faulted", message: "injected kv fault" } });
    }
    if (op === "get") return json({ value: kv.has(key) ? kv.get(key) : null });
    if (op === "set") {
      if (value === null) kv.delete(key); else kv.set(key, value);
      return json({ ok: true, result: null });
    }
    if (op === "list") return json({ items: [...kv.keys()].filter((k) => k.startsWith(args.prefix || "")).map((key) => ({ key })) });
  }
  if (url.pathname === "/__llm") {
    const req_ = await body();
    llmCalls.push(req_);
    const next = script.length ? script.shift() : { text: "{}" };
    if (next.hang) { hangers.push(res); return; }
    if (next.delayMs) await new Promise((r) => setTimeout(r, next.delayMs));
    if (next.error) return json({ ok: false, error: next.error });
    return json({ ok: true, result: { role: "assistant", content: { type: "text", text: next.text }, model: "fake-model", stopReason: next.stopReason ?? "endTurn" } });
  }
  if (url.pathname === "/__files") {
    const args = await body();
    if (args.op === "init") {
      const token = `put-${fileStore.size}`;
      fileStore.set(token, { path: args.path, mime: args.content_type, bytes: "", finalized: false });
      return json({ upload_url: `http://${HOST}:${PORT}/__upload/${token}`, etag: "fake-etag" });
    }
    if (args.op === "finalize") {
      const entry = [...fileStore.values()].find((f) => f.path === args.path);
      if (!entry) return json({ ok: false, error: { code: "no_such_upload", message: args.path } });
      entry.finalized = true;
      return json({ ok: true });
    }
    return json({ ok: false, error: { code: "bad_op", message: args.op } });
  }
  if (url.pathname.startsWith("/__upload/") && req.method === "PUT") {
    const token = url.pathname.slice("/__upload/".length);
    const entry = fileStore.get(token);
    if (!entry) { res.writeHead(404); return res.end(); }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    entry.bytes = Buffer.concat(chunks).toString("utf8");
    res.writeHead(200, { etag: "fake-etag" });
    return res.end();
  }
  if (url.pathname === "/__share") {
    const args = await body();
    shareCalls.push(args);
    if (args.op === "publish") {
      const entryPath = args.paths?.[0];
      const file = [...fileStore.values()].find((f) => f.path === entryPath && f.finalized);
      if (!file) return json({ ok: false, error: { code: "publish_before_finalize", message: entryPath } });
      const pub = {
        pub_id: `pub-${pubs.length + 1}`,
        url: `https://shares.anna.page/s/fake-${pubs.length + 1}/`,
        version: 1,
        entry: entryPath,
        title: args.title,
        status: "active",
        html: file.bytes,
        bytes: file.bytes.length,
      };
      pubs.push(pub);
      const { html, bytes, ...info } = pub;
      return json(info);
    }
    if (args.op === "list") {
      return json({ items: pubs.map((p) => ({ pub_id: p.pub_id, url: p.url, status: p.status })) });
    }
    return json({ ok: false, error: { code: "bad_op", message: args.op } });
  }
  if (url.pathname === "/__share-html") {
    const last = pubs.at(-1);
    if (!last) { res.writeHead(404); return res.end("no publication"); }
    res.writeHead(200, { "content-type": "text/html" });
    return res.end(last.html);
  }
  if (url.pathname === "/__script") { script = (await body()).responses || []; return json({ ok: true }); }
  if (url.pathname === "/__fault") {
    const b = await body();
    if (b.op && b.key) kvFaults[b.op][b.key] = (kvFaults[b.op][b.key] || 0) + (b.times ?? 1);
    return json({ ok: true, kvFaults });
  }
  if (url.pathname === "/__delay") {
    const b = await body();
    kvDelays[b.key] = b.hang ? "hang" : (b.ms ?? 0);
    return json({ ok: true, kvDelays });
  }
  if (url.pathname === "/__startup" && req.method === "POST") { startup = { ...startup, ...(await body()) }; return json({ ok: true }); }
  if (url.pathname === "/__startup") {
    if (startup.hang) { hangers.push(res); return; }
    return json(startup);
  }
  if (url.pathname === "/__entry" && req.method === "POST") { entryPayload = (await body()).payload ?? null; return json({ ok: true }); }
  if (url.pathname === "/__entry") return json({ payload: entryPayload });
  if (url.pathname === "/__dump") return json({ kv: Object.fromEntries(kv), llmCalls, shareCalls, publications: pubs.map(p => ({ pub_id: p.pub_id, url: p.url, html: p.html })) });
  if (url.pathname === "/__reset") {
    kv.clear(); llmCalls.length = 0; script = []; fileStore.clear(); shareCalls.length = 0; pubs.length = 0;
    kvFaults.get = {}; kvFaults.set = {}; kvFaults.list = {};
    for (const k of Object.keys(kvDelays)) delete kvDelays[k];
    startup = { fail: false, delayMs: 0, hang: false }; entryPayload = null;
    for (const h of hangers.splice(0)) { try { h.writeHead(502); h.end(); } catch {} }
    return json({ ok: true });
  }

  let path = url.pathname === "/" ? "/index.html" : url.pathname;
  let file;
  if (path === "/static/anna-apps/_sdk/latest/index.js") file = join(here, "fake-sdk.js");
  else {
    file = join(bundleDir, path);
    if (!file.startsWith(bundleDir)) { res.writeHead(403); return res.end(); }
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "text/plain" });
    res.end(data);
  } catch {
    res.writeHead(404); res.end("not found");
  }
});
server.listen(PORT, HOST, () => console.log(`fake host on http://${HOST}:${PORT}`));
