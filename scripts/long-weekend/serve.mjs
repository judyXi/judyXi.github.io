// 看匯出後的連假頁（要先 npm run build）：node scripts/long-weekend/serve.mjs 4366
// 跟 scripts/preview.mjs 一樣只開給這台電腦，多認得 .ics，手機行事曆才會接。
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "out");
const port = Number(process.argv[2] ?? 4366);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2",
  ".ics": "text/calendar",
};

http.createServer((req, res) => {
  let url;
  try {
    url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  const base = path.join(OUT, url);
  const isFile = (f) => f.startsWith(OUT) && fs.existsSync(f) && fs.statSync(f).isFile();
  const nested = base.replace(/__next\.(.+)\.txt$/, (_, s) => `__next.${s.replaceAll(".", "/")}.txt`);
  const hit = [base, nested, `${base.replace(/[\\/]$/, "")}.html`, path.join(base, "index.html")].find(isFile);
  const file = hit ?? path.join(OUT, "404.html");
  res.writeHead(hit ? 200 : 404, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`預覽：http://127.0.0.1:${port}/long-weekend`));
