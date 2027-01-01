// NoticeLens local dev/demo server — Node built-ins only, no dependencies.
// Serves the static files and /api/analyze (same logic as the Vercel function).
// Usage: GEMINI_API_KEY=... node server.mjs   (key optional -> demo mode)

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeDocument } from "./api/analyze.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 3000);
const MAX_BODY = 8 * 1024 * 1024; // resized photos are well under this

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/api/analyze") {
    if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) return sendJson(res, 413, { error: "Document is too large." });
      chunks.push(chunk);
    }
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    } catch {
      return sendJson(res, 400, { error: "Invalid request." });
    }
    try {
      return sendJson(res, 200, await analyzeDocument(body));
    } catch (err) {
      return sendJson(res, err.status || 500, { error: err.message || "Something went wrong." });
    }
  }

  // Static files
  const path = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = normalize(join(root, path));
  if (!filePath.startsWith(root)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { "Content-Type": MIME[extname(filePath)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
});

server.listen(port, () => {
  const mode = process.env.GEMINI_API_KEY ? "live (Gemini API key set)" : "DEMO (no GEMINI_API_KEY)";
  console.log(`NoticeLens running at http://localhost:${port} — mode: ${mode}`);
});
