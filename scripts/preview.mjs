// 在自己電腦上看匯出後的網站（要先 npm run build）：node scripts/preview.mjs 4330
// 只開給這台電腦，網址規則跟 GitHub Pages 一樣（/ai-oops → ai-oops.html）。
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "out");
const port = Number(process.argv[2] ?? 4330);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2", ".pdf": "application/pdf", ".mp3": "audio/mpeg",
};

http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const base = path.join(OUT, url);
  const isFile = (f) => f.startsWith(OUT) && fs.existsSync(f) && fs.statSync(f).isFile();
  // Windows 匯出時，換頁用的小檔會放進子資料夾（__next.a/__PAGE__.txt），線上則是 __next.a.__PAGE__.txt
  const nested = base.replace(/__next\.(.+)\.txt$/, (_, s) => `__next.${s.replaceAll(".", "/")}.txt`);
  const hit = [base, nested, `${base.replace(/[\\/]$/, "")}.html`, path.join(base, "index.html")].find(isFile);
  const file = hit ?? path.join(OUT, "404.html");
  res.writeHead(hit ? 200 : 404, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`預覽：http://127.0.0.1:${port}/ai-oops`));
