import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8766);

let latestState = { phase: "SETUP", players: [] };
let eventQueue = [];
let seq = 1;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(JSON.parse(data || "{}"));
      } catch {
        resolve({});
      }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");

  if (p === "/api/server-info" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ url: `http://127.0.0.1:${PORT}/phone` }));
    return;
  }

  if (p === "/api/tv/state" && req.method === "POST") {
    latestState = await readBody(req);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end('{"ok":true}');
    return;
  }

  if (p === "/api/tv/events" && req.method === "GET") {
    const out = eventQueue;
    eventQueue = [];
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(out));
    return;
  }

  if (p === "/api/join" && req.method === "POST") {
    const body = await readBody(req);
    const phoneId = body.phoneId || `ph_${Date.now()}_${seq++}`;
    eventQueue.push({
      type: "join",
      phoneId,
      name: body.name || "Ospite",
      mode: body.mode || "player"
    });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, phoneId }));
    return;
  }

  if (p === "/api/action" && req.method === "POST") {
    const body = await readBody(req);
    eventQueue.push(body);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end('{"ok":true}');
    return;
  }

  if (p === "/api/state" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(latestState));
    return;
  }

  const rel = p === "/phone" ? "/phone.html" : p === "/" ? "/index.html" : p;
  const full = path.join(ROOT, rel);
  if (full.startsWith(ROOT) && fs.existsSync(full) && fs.statSync(full).isFile()) {
    const ext = path.extname(full);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(full).pipe(res);
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`HitDeck dev server running at http://127.0.0.1:${PORT}`);
});
