// 抽獎頁的實測、截圖共用的小工具：開一個全新、沒有任何紀錄的無頭 Edge（或 Chrome），每一頁都是新的無痕分頁。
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
export async function until(fn, what, ms = 9000) {
  const end = Date.now() + ms;
  for (;;) {
    let v;
    try {
      // 問了沒回也算時間到，不能一直等
      v = await Promise.race([fn(), sleep(Math.max(0, end - Date.now()) + 1000).then(() => null)]);
    } catch {
      // 換頁途中會讀不到，再試
    }
    if (v) return v;
    if (Date.now() > end) throw new Error("等不到：" + (typeof what === "function" ? what() : what));
    await sleep(30);
  }
}
export const ok = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
export const same = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}\n      要 ${JSON.stringify(b)}\n      得 ${JSON.stringify(a)}`);

const connect = (url) =>
  new Promise((done, fail) => {
    const ws = new WebSocket(url);
    const wait = new Map();
    const subs = [];
    let seq = 0;
    ws.onerror = fail;
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (!m.id) return subs.forEach((s) => s(m));
      const w = wait.get(m.id);
      wait.delete(m.id);
      if (m.error) w.fail(new Error(m.error.message));
      else w.done(m.result);
    };
    // 瀏覽器被砍掉或分頁關了：還在等的都算失敗，不然測試會永遠卡住
    ws.onclose = () => {
      for (const w of wait.values()) w.fail(new Error("瀏覽器斷線了"));
      wait.clear();
    };
    const send = (method, params = {}) =>
      new Promise((d, f) => {
        if (ws.readyState !== WebSocket.OPEN) return f(new Error("瀏覽器斷線了"));
        wait.set(++seq, { done: d, fail: f });
        ws.send(JSON.stringify({ id: seq, method, params }));
      });
    ws.onopen = () => done({ on: (f) => subs.push(f), close: () => ws.close(), send });
  });

const CODES = { " ": ["Space", 32], Enter: ["Enter", 13], Escape: ["Escape", 27], Tab: ["Tab", 9], PageDown: ["PageDown", 34], PageUp: ["PageUp", 33], ArrowLeft: ["ArrowLeft", 37], ArrowUp: ["ArrowUp", 38], ArrowRight: ["ArrowRight", 39], ArrowDown: ["ArrowDown", 40], Delete: ["Delete", 46], Backspace: ["Backspace", 8], "/": ["Slash", 191], "+": ["Equal", 187] };

/** profile 給一個資料夾，就用它存的資料開（測斷電再開機）；不給就開全新的，關掉時一起清掉 */
export async function launch({ profile } = {}) {
  if (!EXE) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");
  const dir = profile ?? fs.mkdtempSync(path.join(os.tmpdir(), "lucky-draw-"));
  fs.rmSync(path.join(dir, "DevToolsActivePort"), { force: true });
  const proc = spawn(EXE, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--mute-audio", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "about:blank"], { stdio: "ignore" });
  const portFile = path.join(dir, "DevToolsActivePort");
  const [port, ws] = (await until(() => fs.existsSync(portFile) && /devtools/.test(fs.readFileSync(portFile, "utf8")) && fs.readFileSync(portFile, "utf8"), "瀏覽器開好", 20000)).split("\n");
  const browser = await connect(`ws://127.0.0.1:${port}${ws}`);

  /** 開一頁。space 給同一個值，就是同一個瀏覽器的另一個分頁（共用 localStorage）；"disk" 是會寫進硬碟的一般分頁 */
  async function open({ url, w = 390, h = 664, mobile = false, scale = 1, ua, init = "", space, calm = false } = {}) {
    const browserContextId = space === "disk" ? undefined : (space ?? (await browser.send("Target.createBrowserContext")).browserContextId);
    const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", browserContextId });
    const c = await connect(`ws://127.0.0.1:${port}/devtools/page/${targetId}`);
    const errors = [];
    c.on((m) => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
      // 離開頁面前的確認框一律按「離開」
      if (m.method === "Page.javascriptDialogOpening") c.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    });
    await Promise.all(["Page.enable", "Runtime.enable", "Network.enable"].map((m) => c.send(m)));
    if (init) await c.send("Page.addScriptToEvaluateOnNewDocument", { source: init });
    const size = (w2, h2) => c.send("Emulation.setDeviceMetricsOverride", { width: w2, height: h2, deviceScaleFactor: scale, mobile, screenOrientation: w2 > h2 ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });
    await size(w, h);
    if (mobile) await c.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    else await c.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "hover" }, { name: "pointer", value: "fine" }] });
    if (calm) await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    if (ua) await c.send("Emulation.setUserAgentOverride", { userAgent: ua });
    const ev = async (expression) => {
      const r = await c.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const go = (to) => c.send("Page.navigate", { url: to });
    const tapAt = async (x, y, times = 1) => {
      for (let i = 1; i <= times; i++) {
        if (mobile) {
          await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
          await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        } else {
          await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
          for (const type of ["mousePressed", "mouseReleased"]) await c.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: i });
        }
      }
    };
    /** 找看得到、點得到的東西：css 選擇器，或 "=文字"（按鈕或連結上有這些字） */
    const where = (t) =>
      ev(`(()=>{const t=${JSON.stringify(t)};const top=[...document.querySelectorAll('dialog[open]')].pop()||document;
        const list=t.startsWith('=')?[...top.querySelectorAll('button,a,summary,label')].filter(b=>(b.innerText+' '+(b.getAttribute('aria-label')||'')).includes(t.slice(1))):[...top.querySelectorAll(t)];
        const b=list.find(b=>b.checkVisibility({visibilityProperty:true})&&!b.disabled);if(!b)return null;
        let r=b.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight||r.left<0||r.right>innerWidth){b.scrollIntoView({block:'center',inline:'center',behavior:'instant'});r=b.getBoundingClientRect()}
        const x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return hit&&(b.contains(hit)||hit.contains(b))?[x,y]:null})()`);
    const tap = async (t, times = 1) => {
      let last = "";
      const p = await until(async () => {
        const q = await where(t);
        const good = q && String(q) === last;
        last = String(q);
        return good && q;
      }, `點得到「${t}」`);
      await tapAt(...p, times);
    };
    const type = (text, sel) =>
      ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].pop();const P=e.tagName==='TEXTAREA'?HTMLTextAreaElement:HTMLInputElement;Object.getOwnPropertyDescriptor(P.prototype,'value').set.call(e,${JSON.stringify(text)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`).then(() => sleep(50));
    const keyRaw = (type2, k, extra = {}) => {
      const [code, vk] = CODES[k] ?? (/^\d$/.test(k) ? [`Digit${k}`, 48 + Number(k)] : [`Key${k.toUpperCase()}`, k.toUpperCase().charCodeAt(0)]);
      const text = k === "Enter" ? "\r" : k.length === 1 ? k : undefined;
      return c.send("Input.dispatchKeyEvent", { type: type2, key: k, code, windowsVirtualKeyCode: vk, ...(type2 === "keyDown" && text ? { text } : {}), ...extra });
    };
    const key = async (k, times = 1) => {
      for (let i = 0; i < times; i++) {
        await keyRaw("keyDown", k);
        await keyRaw("keyUp", k);
      }
    };
    const text = (sel = "body") => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText??''`);
    const shot = async (file, clip) => {
      const { data } = await c.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      const buf = Buffer.from(data, "base64");
      if (file) fs.writeFileSync(file, buf);
      return buf;
    };
    const page = { ...c, space: browserContextId, errors, ev, go, size, tap, tapAt, where, type, key, keyRaw, text, shot };
    page.shut = () => browser.send("Target.closeTarget", { targetId }).catch(() => {});
    page.end = () => browser.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
    if (url) await go(url);
    return page;
  }
  async function close() {
    await browser.send("Browser.close").catch(() => {});
    await until(() => proc.exitCode !== null, "瀏覽器關好", 5000).catch(() => proc.kill());
    if (profile) return;
    // 只刪這支程式剛剛自己建的暫存資料夾
    for (let i = 0; i < 10; i++) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
        break;
      } catch {
        await sleep(200);
      }
    }
  }
  /** 直接砍掉，像跳電一樣，不給瀏覽器收尾的機會 */
  async function crash() {
    proc.kill("SIGKILL");
    await until(() => proc.exitCode !== null || proc.signalCode !== null, "瀏覽器被砍掉", 20000);
    await sleep(700);
  }
  return { open, close, crash };
}
