// 用無頭 Edge／Chrome 開頁面、點頁面、截圖。life-exam-e2e.mjs 和 life-exam-images.mjs 共用。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const EXE = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
export const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const LINE_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.1";
export const LINE_ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Line/14.19.1/IAB";

export async function launch() {
  if (!EXE) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "life-exam-"));
  const proc = spawn(EXE, ["--headless=new", "--mute-audio", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, no) => {
    let s = "";
    proc.stderr.on("data", (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); });
    proc.on("exit", () => no(new Error("瀏覽器沒開起來")));
  });
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0;
  const waiting = new Map();
  const listeners = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) w.no(new Error(`${w.method}：${m.error.message}`));
      else w.ok(m.result);
    } else for (const l of listeners) if (l.sid === m.sessionId) l.fn(m.method, m.params);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    waiting.set(++n, { ok, no, method });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });

  /** 每個分頁用自己的無痕環境，儲存空間互不相干 */
  async function open({ width = 375, height = 667, scale = 2, touch = true, ua, before, late = false } = {}) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId, width, height });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const cdp = (m, p) => send(m, p, sessionId);
    const errors = [];
    const requests = [];
    // late：把程式檔擋住，測試做完想做的事才呼叫 release() 放行。不靠秒數，電腦忙的時候也不會錯過
    let release = () => {};
    const gate = late ? new Promise((ok) => { release = ok; }) : Promise.resolve();
    listeners.push({ sid: sessionId, fn: (m, p) => {
      if (m === "Runtime.exceptionThrown") errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
      if (m === "Runtime.consoleAPICalled" && p.type === "error") errors.push(p.args.map((a) => a.value ?? a.description).join(" "));
      if (m === "Network.requestWillBeSent") requests.push(p.request.url);
      if (m === "Fetch.requestPaused") gate.then(() => cdp("Fetch.continueRequest", { requestId: p.requestId })).catch(() => {});
    } });
    await Promise.all([cdp("Page.enable"), cdp("Runtime.enable"), cdp("Network.enable")]);
    const size = (w, h) => cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile: touch });
    await size(width, height);
    if (touch) await cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
    if (ua) await cdp("Emulation.setUserAgentOverride", { userAgent: ua });
    if (late) await cdp("Fetch.enable", { patterns: [{ urlPattern: "*/_next/*.js" }] });
    if (before) await cdp("Page.addScriptToEvaluateOnNewDocument", { source: before });
    const ev = async (expression) => {
      const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(`${expression.slice(0, 80)}：${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    const until = async (expression, ms = 8000) => {
      const end = Date.now() + ms;
      for (;;) {
        const v = await ev(`Promise.resolve(${expression}).then(Boolean)`).catch(() => null);
        if (v) return v;
        if (Date.now() > end) throw new Error(`等不到：${expression.slice(0, 100)}`);
        await wait(40);
      }
    };
    const go = async (u) => { await cdp("Page.navigate", { url: u }); await until("document.readyState !== 'loading' && location.href !== 'about:blank'"); };
    /** 捲到看得見再真的點下去，被別的東西蓋住就會點錯 */
    const at = async (sel) => ev(`(() => { const e = typeof ${JSON.stringify(sel)} === "string" && document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); if (b.top < 70 || b.bottom > innerHeight - 74 || !(top && (e.contains(top) || top.contains(e)))) e.scrollIntoView({ block: "center", behavior: "instant" }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    const tapAt = async (x, y, times = 1) => {
      for (let i = 1; i <= times; i += 1) for (const type of ["mousePressed", "mouseReleased"]) await cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: i });
    };
    const tap = async (sel, times = 1) => { const p = await at(sel); if (!p) throw new Error(`找不到 ${sel}`); await tapAt(p[0], p[1], times); };
    /** 真的連點：不等上一下處理完就送下一下，手機忙的時候點擊會排隊 */
    const mash = async (sel, times, gap = 90) => {
      const [x, y] = await at(sel);
      const sent = [];
      for (let i = 0; i < times; i += 1) {
        for (const type of ["mousePressed", "mouseReleased"]) sent.push(cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }));
        await wait(gap);
      }
      await Promise.all(sent);
    };
    const key = async (k, extra = {}) => {
      const codes = { Tab: 9, Enter: 13, " ": 32, Escape: 27, ArrowDown: 40 };
      const p = { key: k, code: k === " " ? "Space" : k, windowsVirtualKeyCode: codes[k], ...(k === "Enter" ? { text: "\r" } : k === " " ? { text: " " } : {}), ...extra };
      await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...p });
      await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...p, text: undefined });
    };
    const shot = async (file, full = false) => {
      const clip = full ? await ev("({ x: 0, y: 0, width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight, scale: 1 })") : undefined;
      const { data } = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, clip });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(data, "base64"));
    };
    const close = () => send("Target.disposeBrowserContext", { browserContextId });
    return { cdp, ev, until, go, tap, tapAt, mash, at, key, shot, size, errors, requests, release, close };
  }
  const close = async () => { await send("Browser.close").catch(() => {}); };
  return { open, close };
}
