// 測試用的小遙控器：開一個看不見的 Edge／Chrome，用手機尺寸操作網頁。不需要另外安裝套件。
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

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const UA = {
  lineIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.12.0",
  lineAndroid: "Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Line/15.12.0/IAB",
  threads: "Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 Barcelona 390.0.0.0 Android",
};

export async function until(fn, what, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    // 換頁的瞬間問不到，等一下再問
    let v = null;
    try {
      v = await fn();
    } catch (e) {
      if (!/navigated|context|Cannot find/i.test(e.message)) throw e;
    }
    if (v) return v;
    if (Date.now() > end) throw new Error(`等不到：${what}`);
    await sleep(60);
  }
}

export async function launch() {
  if (!EXE) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cat-can-e2e-"));
  const proc = spawn(EXE, ["--headless=new", "--mute-audio", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: "ignore" });
  const portFile = path.join(dir, "DevToolsActivePort");
  const port = await until(() => fs.existsSync(portFile) && fs.readFileSync(portFile, "utf8").split("\n")[0], "瀏覽器啟動", 30000);
  const base = `http://127.0.0.1:${port}`;

  async function connect(url) {
    const ws = new WebSocket(url);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let seq = 0;
    const waiting = new Map();
    const listeners = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (!m.id) return listeners.forEach((f) => f(m));
      const { resolve, reject } = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) reject(new Error(m.error.message)); else resolve(m.result);
    };
    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
      waiting.set(++seq, { resolve, reject });
      ws.send(JSON.stringify({ id: seq, method, params }));
    });
    return { cdp, on: (f) => listeners.push(f), close: () => ws.close() };
  }

  /** 開一個新分頁。每個分頁用自己的無痕環境，互不影響 */
  async function page({ width = 390, height = 664, ua, touch = true, dpr = 2 } = {}) {
    const root = await connect((await (await fetch(`${base}/json/version`)).json()).webSocketDebuggerUrl);
    const { browserContextId } = await root.cdp("Target.createBrowserContext");
    const { targetId } = await root.cdp("Target.createTarget", { url: "about:blank", browserContextId });
    const { cdp, on } = await connect(`${base.replace("http", "ws")}/devtools/page/${targetId}`);
    const problems = [];
    const requests = [];
    on((m) => {
      if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
      // 圖畫壞了之類的錯誤走這裡；斷網、找不到檔案另外測，不算
      if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && m.params.entry.source !== "network") problems.push(m.params.entry.text);
      if (m.method === "Network.requestWillBeSent") requests.push(m.params.request.url);
    });
    await cdp("Runtime.enable");
    await cdp("Log.enable");
    await cdp("Page.enable");
    await cdp("Network.enable");
    const size = (w, h) => cdp("Emulation.setDeviceMetricsOverride", {
      width: w, height: h, deviceScaleFactor: dpr, mobile: touch, screenOrientation: w > h ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 },
    });
    await size(width, height);
    if (touch) await cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    if (ua) await cdp("Emulation.setUserAgentOverride", { userAgent: ua });
    const eval_ = async (expression) => {
      const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const go = async (url) => {
      await cdp("Page.navigate", { url });
      await until(() => eval_(`document.readyState === "complete" && location.href !== "about:blank"`), "頁面載入");
    };
    /** 真的用手指點在畫面上那個位置，不是直接呼叫 click() */
    const tapAt = async (x, y) => {
      if (touch) {
        await cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
        await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
      }
    };
    /** 盤子座標（400×400）換成畫面座標 */
    const onPlate = (pts) => eval_(`(() => { const m = document.querySelector(".cc-board svg").getScreenCTM(); return ${JSON.stringify(pts)}.map(([x, y]) => [m.e + x * m.a, m.f + y * m.d]); })()`);
    /** 手指從 a 劃到 b（盤子座標）。steps 越少劃得越快；hold 為 true 就不放開 */
    const swipe = async (a, b, { steps = 5, wait = 0, hold = false } = {}) => {
      const [p, q] = await onPlate([a, b]);
      const send = (kind, x, y) => touch
        ? cdp("Input.dispatchTouchEvent", { type: { down: "touchStart", move: "touchMove", up: "touchEnd" }[kind], touchPoints: kind === "up" ? [] : [{ x, y }] })
        : cdp("Input.dispatchMouseEvent", { type: { down: "mousePressed", move: "mouseMoved", up: "mouseReleased" }[kind], x, y, button: "left", buttons: kind === "up" ? 0 : 1, clickCount: 1 });
      await send("down", ...p);
      for (let i = 1; i <= steps; i++) {
        await send("move", p[0] + ((q[0] - p[0]) * i) / steps, p[1] + ((q[1] - p[1]) * i) / steps);
        if (wait) await sleep(wait);
      }
      if (!hold) await send("up", ...q);
      return () => send("up", ...q);
    };
    const spot = (sel, nth = 0) => eval_(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${nth}]; if (!e) return null; e.scrollIntoView({ block: "nearest", behavior: "instant" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, top: r.top, bottom: r.bottom }; })()`);
    const tap = async (sel, nth = 0) => {
      const p = await until(() => spot(sel, nth), sel);
      await tapAt(p.x, p.y);
      return p;
    };
    const key = async (k, code = k) => {
      const base = { key: k, code, windowsVirtualKeyCode: { Enter: 13, " ": 32, Escape: 27, Tab: 9 }[k] ?? k.toUpperCase().charCodeAt(0), ...(k.length === 1 ? { text: k } : k === "Enter" ? { text: "\r" } : {}) };
      await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...base });
      await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...base, text: undefined });
    };
    const shot = async (file, full = false) => {
      const { data } = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, ...(full ? { clip: { ...(await cdp("Page.getLayoutMetrics")).cssContentSize, scale: 1 } } : {}) });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(data, "base64"));
    };
    /** 真的下載一個檔案，搬到指定的位置 */
    const download = async (to, act) => {
      const box = fs.mkdtempSync(path.join(dir, "dl-"));
      await root.cdp("Browser.setDownloadBehavior", { behavior: "allow", browserContextId, downloadPath: box, eventsEnabled: true });
      await act();
      const name = await until(() => fs.readdirSync(box).find((f) => !f.endsWith(".crdownload") && !f.endsWith(".tmp")), "下載完成");
      await sleep(100);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(path.join(box, name), to);
      return name;
    };
    /** 在同一個視窗開另一個分頁蓋過去，過一段時間再切回來 */
    const away = async (ms) => {
      const other = await root.cdp("Target.createTarget", { url: "about:blank", browserContextId });
      await sleep(ms);
      const seen = await eval_("document.visibilityState");
      await root.cdp("Target.activateTarget", { targetId });
      await root.cdp("Target.closeTarget", { targetId: other.targetId });
      return seen;
    };
    /** 把存著的那一局改掉幾個欄位再回來（例如只剩 0.3 秒），省得每次都等一分鐘 */
    const resumeWith = async (url, patch) => {
      await go(new URL("/robots.txt", url).href);
      await eval_(`(() => { const k = "cat-can:game:v1"; const g = JSON.parse(sessionStorage.getItem(k)); sessionStorage.setItem(k, JSON.stringify({ ...g, ...${JSON.stringify(patch)} })); })()`);
      await go(url);
      await until(() => eval_(`!!document.querySelector(".cc-paused")`), "接回那一局");
    };
    const close = () => root.cdp("Target.disposeBrowserContext", { browserContextId });
    return { cdp, on, eval: eval_, go, swipe, onPlate, resumeWith, tap, tapAt, spot, key, shot, size, download, away, close, problems, requests };
  }

  const close = async () => {
    proc.kill();
    await sleep(500);
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  };
  return { page, close, base };
}
