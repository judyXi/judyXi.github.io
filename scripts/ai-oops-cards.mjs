// 重做 /ai-oops 的結果卡和分享縮圖：node scripts/ai-oops-cards.mjs
// 改過 app/ai-oops/ 的題目、結果或版面後要跑一次，圖片會寫到 public/images/ai-oops/。
// 需要這台電腦有 Edge 或 Chrome，並連得上 Google Fonts（字型要跟網站一致）。
// 有字超出框、字型沒載到時會停下來報錯，不會寫出壞掉的圖。
// 調版面時用草稿模式：node scripts/ai-oops-cards.mjs --draft <資料夾>，有問題也照樣出圖，只印警告。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import sharp from "sharp";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "app", "ai-oops");
const draft = process.argv[2] === "--draft" ? process.argv[3] : null;
const OUT = draft ? path.resolve(draft) : path.join(ROOT, "public", "images", "ai-oops");

// 讓 Node 直接讀專案裡的 .ts / .tsx
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith(".") && ctx.parentURL?.startsWith("file:")) {
      const base = fileURLToPath(new URL(spec, ctx.parentURL));
      for (const ext of [".ts", ".tsx"]) {
        if (fs.existsSync(base + ext)) return { url: pathToFileURL(base + ext).href, shortCircuit: true };
      }
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!/\.tsx?$/.test(url)) return next(url, ctx);
    const { outputText } = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});

const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { ResultCard, ShareCover } = await import(pathToFileURL(path.join(SRC, "card", "ResultCard.tsx")).href);
const { reachableCards } = await import(pathToFileURL(path.join(SRC, "quiz.ts")).href);

const css = ["oops.css", "card/card.css"].map((f) => fs.readFileSync(path.join(SRC, f), "utf8")).join("\n");
const html = (el) => `<!doctype html><html lang="zh-TW"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&display=block">
<style>${css}</style></head><body>${renderToStaticMarkup(el)}</body></html>`;

const jobs = [...reachableCards()].map(([id, outcome]) => ({
  id, w: 1080, h: 1440, html: html(createElement(ResultCard, { outcome })),
}));
jobs.push({ id: "share", w: 1200, h: 630, html: html(createElement(ShareCover)) });

// ── 開一個看不見的瀏覽器 ─────────────────────────────
const exe = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!exe) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ai-oops-"));
const browser = spawn(exe, ["--headless=new", "--mute-audio", "--remote-debugging-port=0", `--user-data-dir=${tmp}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: "ignore" });

async function until(fn, what, ms = 20000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`等不到${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

try {
  const portFile = path.join(tmp, "DevToolsActivePort");
  const port = await until(() => fs.existsSync(portFile) && fs.readFileSync(portFile, "utf8").split("\n")[0], "瀏覽器啟動");
  // 一個分頁一條連線，四個分頁同時做
  async function openTab() {
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let seq = 0;
    const waiting = new Map();
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (!m.id) return;
      const { resolve, reject } = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) reject(new Error(m.error.message)); else resolve(m.result);
    };
    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
      waiting.set(++seq, { resolve, reject });
      ws.send(JSON.stringify({ id: seq, method, params }));
    });
    const evaluate = async (expression) => {
      const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    return { cdp, evaluate };
  }

  const shots = [];
  const queue = [...jobs];
  async function render({ cdp, evaluate }, job) {
    const file = path.join(tmp, `${job.id}.html`);
    fs.writeFileSync(file, job.html);
    await cdp("Emulation.setDeviceMetricsOverride", { width: job.w, height: job.h, deviceScaleFactor: 1, mobile: false });
    await cdp("Page.navigate", { url: pathToFileURL(file).href });
    await until(() => evaluate(`document.readyState === "complete" && location.href.includes(${JSON.stringify(job.id)})`), `${job.id} 載入`);
    const problems = await evaluate(`(async () => {
      await document.fonts.ready;
      // 中間那塊「交回來的東西」有長有短，字級從大往小試，放得下就停
      const hand = document.querySelector(".rc-hand"), story = document.querySelector(".rc-story"), punch = document.querySelector(".rc-punch");
      if (hand) for (let px = 52; px >= 30; px--) {
        hand.style.fontSize = px + "px";
        if (punch.getBoundingClientRect().bottom <= story.getBoundingClientRect().bottom - 28 && hand.scrollWidth <= hand.clientWidth) break;
      }
      const bad = [];
      const text = document.body.innerText.replace(/\\s/g, "");
      if (![...document.fonts].some((f) => f.status === "loaded")) bad.push("字型沒載到");
      for (const w of [400, 700, 900]) if (!document.fonts.check(w + ' 40px "Noto Sans TC"', text)) bad.push("字型缺字 " + w);
      const root = document.body.firstElementChild;
      const box = root.getBoundingClientRect();
      if (root.scrollHeight > root.clientHeight + 1 || root.scrollWidth > root.clientWidth + 1) bad.push("內容比卡片大");
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const inside = (r, o, who, t) => {
        if (r.left < o.left - 1 || r.right > o.right + 1 || r.top < o.top - 1 || r.bottom > o.bottom + 1) bad.push(who + "：" + t);
      };
      while (walker.nextNode()) {
        const n = walker.currentNode;
        if (!n.data.trim() || n.parentElement.closest("svg")) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          inside(r, box, "超出卡片", n.data);
          const frame = n.parentElement.closest(".oo-sheet, .rc-story, .rc-next, .rc-me span, .rc-it span");
          if (frame) inside(r, frame.getBoundingClientRect(), "超出框", n.data);
        }
      }
      if (punch && punch.getBoundingClientRect().bottom > story.getBoundingClientRect().bottom - 27) bad.push("結尾太貼邊");
      // 上下區塊不能疊到
      const blocks = [...(root.querySelector(".rc-story")?.children ?? []), root.querySelector(".rc-next"), root.querySelector(".rc-foot")].filter(Boolean);
      for (let i = 1; i < blocks.length; i++) {
        if (blocks[i].getBoundingClientRect().top < blocks[i - 1].getBoundingClientRect().bottom - 1) bad.push("疊到：" + blocks[i].className);
      }
      return bad;
    })()`);
    if (problems.length) {
      const msg = `${job.id}：${problems.join("；")}`;
      if (!draft) throw new Error(msg);
      console.warn(msg);
    }
    const { data } = await cdp("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: job.w, height: job.h, scale: 1 } });
    shots.push({ id: job.id, png: await sharp(Buffer.from(data, "base64")).png({ palette: true, quality: 92, effort: 7, dither: 0.6 }).toBuffer() });
  }
  await Promise.all(Array.from({ length: 4 }, async () => {
    const tab = await openTab();
    while (queue.length) await render(tab, queue.shift());
  }));

  fs.mkdirSync(OUT, { recursive: true });
  let total = 0;
  for (const { id, png } of shots) {
    fs.writeFileSync(path.join(OUT, `${id}.png`), png);
    total += png.length;
  }
  const keep = new Set(shots.map((s) => `${s.id}.png`));
  const stale = fs.readdirSync(OUT).filter((f) => f.endsWith(".png") && !keep.has(f));
  console.log(`做好 ${shots.length} 張，共 ${(total / 1024 / 1024).toFixed(1)} MB → ${OUT}`);
  if (stale.length) console.log(`用不到的舊圖（沒有刪）：${stale.join("、")}`);
} finally {
  browser.kill();
  // 暫存設定檔可能還被瀏覽器占著，刪不掉就留給系統清
  await new Promise((r) => setTimeout(r, 500));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
}
