// 重做貓保母交接單的字型、範例圖和分享縮圖：
//   node scripts/cat-sitter-images.mjs font     標題字型的子集（要連網，向 Google Fonts 拿，OFL 授權）
//   node scripts/cat-sitter-images.mjs samples  首頁的三張範例，和 1200×630 分享縮圖
// 改過 draw.ts、cats.ts、example.ts 之後要跑 samples；加了新的標題字要跑 font。不加參數就兩個都做。
// 範例是用畫成品的同一份程式畫的，所以跟使用者拿到的一樣。需要 Edge 或 Chrome。
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import ts from "typescript";
import "./cat-sitter-ts.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.join(ROOT, "app", "cat-sitter");
const IMG = path.join(ROOT, "public", "images", "cat-sitter");
const FONT = path.join(ROOT, "public", "fonts", "cat-sitter");
const only = process.argv[2];
const { SIGN_NAME, SIGN_TEXT, SIGN_UI } = await import("../app/cat-sitter/sign.ts");

async function font() {
  const chars = [...new Set(SIGN_TEXT + SIGN_UI)].sort().join("");
  const res = await fetch(`https://fonts.googleapis.com/css2?family=Chiron+GoRound+TC:wght@800&text=${encodeURIComponent(chars)}`, {
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" },
  });
  if (!res.ok) throw new Error(`字型樣式拿不到：${res.status}`);
  const urls = [...(await res.text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
  if (urls.length !== 1) throw new Error(`預期一個字型檔，拿到 ${urls.length} 個`);
  const file = Buffer.from(await (await fetch(urls[0])).arrayBuffer());
  if (file.subarray(0, 4).toString("latin1") !== "wOF2") throw new Error("拿到的不是 woff2");
  fs.mkdirSync(FONT, { recursive: true });
  fs.writeFileSync(path.join(FONT, "sign.woff2"), file);
  const license = await fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/chirongoroundtc/OFL.txt");
  if (!license.ok) throw new Error("授權檔拿不到");
  fs.writeFileSync(path.join(FONT, "OFL.txt"), await license.text());
  fs.writeFileSync(path.join(APP, "font.css"), `/* 由 scripts/cat-sitter-images.mjs 產生，不要手改。Chiron GoRound TC 的子集，授權見 public/fonts/cat-sitter/OFL.txt */
@font-face {
  font-family: "${SIGN_NAME}";
  src: url("/fonts/cat-sitter/sign.woff2") format("woff2");
  font-weight: 800;
  font-display: swap;
}
`);
  console.log(`字型：${[...chars].length} 個字，${(file.length / 1024).toFixed(0)} KB`);
}

/** 開一個只給這台電腦的小網站，讓瀏覽器直接跑 draw.ts，畫好的圖再送回來 */
async function samples() {
  const exe = [
    process.env.BROWSER_PATH,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
  ].find((p) => p && fs.existsSync(p));
  if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");
  const got = {};
  const page = `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:"${SIGN_NAME}";font-weight:800;src:url(/public/fonts/cat-sitter/sign.woff2)}*{margin:0;box-sizing:border-box}</style><body><script type="module" src="/app/samples-page"></script>`;
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    if (req.method === "POST") {
      const parts = [];
      req.on("data", (d) => parts.push(d)).on("end", () => {
        got[url.slice(1)] = Buffer.concat(parts);
        res.end("ok");
      });
      return;
    }
    if (url === "/") return res.writeHead(200, { "content-type": "text/html" }).end(page);
    if (url.startsWith("/public/") || url.startsWith("/images/")) {
      const f = path.join(ROOT, url.startsWith("/public/") ? "" : "public", url);
      return fs.existsSync(f) ? fs.createReadStream(f).pipe(res) : res.writeHead(404).end();
    }
    const f = url === "/app/samples-page" ? path.join(ROOT, "scripts", "cat-sitter-samples-page.mjs") : `${path.join(APP, url.replace(/^\/app\//, ""))}.ts`;
    if (!fs.existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": "text/javascript" });
    res.end(ts.transpileModule(fs.readFileSync(f, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cat-sitter-"));
  try {
    const { spawn } = await import("node:child_process");
    const run = spawn(exe, ["--headless=new", "--mute-audio", `--user-data-dir=${path.join(tmp, "p")}`, "--no-first-run", "--remote-debugging-port=0", `http://127.0.0.1:${server.address().port}/`], { stdio: "ignore" });
    const t = Date.now();
    while (!got.done && Date.now() - t < 40000) await new Promise((r) => setTimeout(r, 100));
    run.kill();
    if (!got.done) throw new Error("40 秒內沒畫完");
    if (got.done.toString() !== "ok") throw new Error(got.done.toString());
  } finally {
    server.close();
    server.closeAllConnections();
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* 瀏覽器還沒關完，留給系統清 */ }
  }
  for (const k of ["phone", "a4", "brag"]) {
    const out = path.join(IMG, `sample-${k}.webp`);
    const info = await sharp(got[k]).resize({ width: 720 }).webp({ quality: 84, effort: 6 }).toFile(out);
    console.log(`範例 ${k}：${info.width}×${info.height}，${(info.size / 1024).toFixed(0)} KB`);
  }
  const share = await sharp(got.share).png({ palette: true, quality: 92, effort: 8 }).toFile(path.join(IMG, "share.png"));
  console.log(`分享縮圖：${share.width}×${share.height}，${(share.size / 1024).toFixed(0)} KB`);
}

if (!only || only === "font") await font();
if (!only || only === "samples") await samples();
