// 大字牌的瀏覽器實測：先 npm run build、node scripts/preview.mjs 4353，再跑 node scripts/big-sign-browser.mjs
// 會開一個全新、沒有任何紀錄的無頭 Edge（或 Chrome），每一項都用新的無痕分頁。這是電腦上的模擬，不能代替實機。
// 換網址：node scripts/big-sign-browser.mjs http://127.0.0.1:4353　只跑幾項：加 --only=連結
// 趕時間就分兩半同時跑：一個加 --shard=1/2、一個加 --shard=2/2
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import sharp from "sharp";
import { MAX_CHARS, MAX_URL, STYLES, encodeSign } from "../app/big-sign/sign.ts";
import { LANGS, READY, SCENES, TRAVEL, plain } from "../app/big-sign/phrases.ts";

const BASE = (process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://127.0.0.1:4353").replace(/\/$/, "") + "/big-sign";
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const EXE = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!EXE) throw new Error("找不到 Edge 或 Chrome，請用 BROWSER_PATH 指定位置");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) {
    let v;
    try {
      v = await fn();
    } catch {
      // 換頁途中會讀不到，再試
    }
    if (v) return v;
    if (Date.now() > end) throw new Error("等不到：" + (typeof what === "function" ? what() : what));
    await sleep(40);
  }
}
const ok = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const same = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}\n      要 ${JSON.stringify(b)}\n      得 ${JSON.stringify(a)}`);

// ── 瀏覽器 ─────────────────────────────────────────────
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "big-sign-"));
const proc = spawn(EXE, ["--headless=new", "--mute-audio", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "about:blank"], { stdio: "ignore" });
const portFile = path.join(dir, "DevToolsActivePort");
const [port, wsPath] = (await until(() => fs.existsSync(portFile) && /devtools/.test(fs.readFileSync(portFile, "utf8")) && fs.readFileSync(portFile, "utf8"), "瀏覽器開好", 20000)).split("\n");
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
    ws.onopen = () => done({ on: (f) => subs.push(f), send: (method, params = {}) => new Promise((d, f) => (wait.set(++seq, { done: d, fail: f }), ws.send(JSON.stringify({ id: seq, method, params })))) });
  });
const browser = await connect(`ws://127.0.0.1:${port}${wsPath}`);

// 每頁都先放進去的量尺：字有沒有超出畫面、有沒有被按鈕蓋住、內容對不對
const RULER = `window.__look=()=>{
  const v=document.querySelector('.bs-view');if(!v||!v.querySelector('[data-line]'))return null;
  if(v.getAnimations({subtree:true}).some(a=>a.playState==='running'))return null;
  if(document.fonts.status==='loading')return null;
  const W=innerWidth,H=innerHeight,bar=v.dataset.bar==='on',roll=v.querySelector('.bs-roll');
  if(roll)roll.scrollTop=1e6;
  const lines=[...v.querySelectorAll('[data-line]')];
  const rects=lines.map(l=>l.getBoundingClientRect());
  const check=roll?rects.slice(-1):rects;
  const bars=bar?[...v.querySelectorAll('.bs-status,.bs-buttons button')].map(b=>b.getBoundingClientRect()):[];
  const out=check.filter(r=>r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1).length;
  const barOut=bars.filter(r=>r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1).length;
  const hit=check.filter(r=>bars.some(b=>r.left<b.right-1&&r.right>b.left+1&&r.top<b.bottom-1&&r.bottom>b.top+1)).length;
  return{out,barOut,hit,bar,roll:!!roll,size:parseFloat(getComputedStyle(v.querySelector('.bs-face p')).fontSize),lines:v.querySelectorAll('.bs-face p:first-child [data-line]').length,
    text:[...v.querySelectorAll('.bs-face p:first-child [data-line]')].map(l=>l.textContent).join('').replace(/\\s/g,''),
    note:[...v.querySelectorAll('.bs-note [data-line]')].map(l=>l.textContent).join('').replace(/\\s/g,''),
    bg:getComputedStyle(v).backgroundColor,fg:getComputedStyle(v).color,W,H,
    used:Math.max(...rects.map(r=>r.width))/W,
    high:(Math.max(...rects.map(r=>r.bottom))-Math.min(...rects.map(r=>r.top)))/H}};
window.__btn=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes(t)&&b.checkVisibility({visibilityProperty:true}));`;

async function open({ w = 390, h = 664, mobile = true, ua, init = "", url = BASE, wait = true } = {}) {
  const { browserContextId } = await browser.send("Target.createBrowserContext");
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", browserContextId });
  const c = await connect(`ws://127.0.0.1:${port}/devtools/page/${targetId}`);
  const errors = [];
  c.on((m) => {
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  await Promise.all(["Page.enable", "Runtime.enable", "Network.enable"].map((m) => c.send(m)));
  await c.send("Page.addScriptToEvaluateOnNewDocument", { source: RULER + init });
  const size = (w2, h2) =>
    c.send("Emulation.setDeviceMetricsOverride", { width: w2, height: h2, deviceScaleFactor: 2, mobile, screenOrientation: w2 > h2 ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });
  await size(w, h);
  if (mobile) await c.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  if (ua) await c.send("Emulation.setUserAgentOverride", { userAgent: ua });
  const ev = async (expression) => {
    const r = await c.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const ready = () => until(() => ev(`!!document.querySelector('.bs-eyes')&&Object.keys(document.querySelector('#bs-text')||{}).some(k=>k.startsWith('__reactProps'))`), "頁面能操作", 15000);
  const go = async (to, w2 = wait) => {
    await c.send("Page.navigate", { url: to });
    if (w2) await ready();
  };
  const at = (x, y, type) => c.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const tapAt = async (x, y) => {
    if (mobile) {
      await at(x, y, "touchStart");
      return at(x, y, "touchEnd");
    }
    for (const type of ["mousePressed", "mouseReleased"]) await c.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  };
  // 真的用手指點：先捲到看得到的地方，再點正中間
  const find = (t) => ev(`(()=>{const b=__btn(${JSON.stringify(t)});if(!b)return null;b.scrollIntoView({block:'center',behavior:'instant'});const r=b.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()`);
  const tap = async (t) => {
    let last = "";
    const p = await until(async () => {
      // 舉牌時按鈕會自己收起來，跟真人一樣先點一下叫回來
      if (await ev("document.querySelector('.bs-view')?.dataset.bar==='off'")) await tapAt(20, 20);
      const q = await find(t);
      const good = q && String(q) === last;
      last = String(q);
      return good && q;
    }, `「${t}」按鈕停好`);
    return tapAt(...p);
  };
  const type = (text, sel = "#bs-text") =>
    ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,${JSON.stringify(text)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`).then(() => sleep(60));
  // 等瀏覽器真的重畫過兩次才量。電腦忙的時候，剛轉向就量會量到轉向前的排版
  const look = () => ev("new Promise(done=>{const go=()=>done(__look());const late=setTimeout(go,1500);requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(late);go()}))})");
  // 等排版停下來：連續兩次量到一樣才算
  const still = async (want = () => true) => {
    let last = "";
    const seen = () => `牌子排好，最後量到 ${last}`;
    return until(async () => {
      const v = await look();
      const key = JSON.stringify(v);
      const good = v && key === last && want(v);
      last = key;
      if (!good) await sleep(60);
      return good && v;
    }, seen);
  };
  const text = (sel = "body") => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText??''`);
  const key = async (k, code) => {
    for (const type2 of ["keyDown", "keyUp"]) await c.send("Input.dispatchKeyEvent", { type: type2, key: k, windowsVirtualKeyCode: code });
  };
  if (url) await go(url);
  return { ...c, errors, ev, go, size, tap, tapAt, type, look, still, text, key, ready, end: () => browser.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {}) };
}
const inside = (v, what) => {
  ok(v.out === 0, `${what}：有 ${v.out} 行超出畫面 ${JSON.stringify(v)}`);
  ok(v.barOut === 0, `${what}：按鈕超出畫面 ${JSON.stringify(v)}`);
  ok(v.hit === 0, `${what}：字和按鈕疊在一起 ${JSON.stringify(v)}`);
};
const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
const S = (text, style = "y", note = "") => ({ text, note, style });
const url = (s) => BASE + encodeSign(s);
const squash = (t) => t.replace(/\s/g, "");

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const LINE_UA = IPHONE.replace("Version/18.5 ", "").replace("Safari/604.1", "Safari Line/15.8.0");
const NO_FS = `for(const k of ['fullscreenEnabled','webkitFullscreenEnabled'])Object.defineProperty(Document.prototype,k,{get:()=>false,configurable:true});`;
const wakeMock = (body) => `window.__asked=0;window.__locks=[];Object.defineProperty(Navigator.prototype,'wakeLock',{configurable:true,get:()=>({request:async()=>{window.__asked++;${body}}})});
const mk=()=>{const t=new EventTarget();t.released=false;t.release=async()=>{if(!t.released){t.released=true;t.dispatchEvent(new Event('release'))}};window.__locks.push(t);return t};`;
const HIDE = `(async()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));for(const l of window.__locks||[])await l.release()})()`;
const SHOW = `(()=>{delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'))})()`;

// ── 檢查項目 ───────────────────────────────────────────
const NASTY = [
  "第一行\n第二行\n\n空一行後",
  "👩‍👩‍👧‍👦 我們在這 👋🏽 🇹🇼",
  "A&B #1 100% ?x=1&y=2#z",
  "%E4%BD%A0 %00 %",
  "<b>粗體</b> \"引號\" '單引號' \\ / `",
  "＃＆％ 100% & 🎉\n換行 #tag",
];
const LONG = "各位旅客您好，今天下午原定三點半從臺北車站東三門出發的接駁車，因為道路施工，改到四點十分在同一個地方上車，請大家先到便利商店旁邊的休息區等候。";
const SIZES = [
  [390, 664, "LINE／Safari 直"],
  [375, 553, "小 iPhone"],
  [360, 560, "小 Android"],
  [320, 454, "舊手機"],
  [280, 653, "摺疊外螢幕"],
  [412, 839, "大 Android 全螢幕"],
  [844, 330, "橫"],
  [667, 311, "小手機橫"],
  [768, 954, "平板直"],
  [1024, 698, "平板橫"],
];

const tests = {
  "連結：換行、表情符號、&、#、% 在全新瀏覽器打開，內容和樣式都對": async () => {
    await Promise.all(
      NASTY.map(async (text, i) => {
        const st = STYLES[i % STYLES.length];
        const t = await open({ url: url(S(text, st.id, "小字 50% & #2")) });
        const v = await t.still();
        same(v.text, squash(text), "內容");
        same(v.note, squash("小字 50% & #2"), "小字");
        same([v.bg, v.fg], [rgb(st.bg), rgb(st.fg)], "樣式");
        inside(v, text);
        await t.tap("做我的牌");
        await until(() => t.ev("!document.querySelector('.bs-view')"), "關閉");
        same(await t.ev("document.querySelector('#bs-text').value"), text, "回到編輯畫面的原文（含換行）");
        same(t.errors, [], "主控台錯誤");
        await t.end();
      }),
    );
  },
  "連結：自己做的牌按「複製連結」，另一個全新分頁打開是同一張": async () => {
    const a = await open({ init: `Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied=t}}});` });
    const text = "歡迎 Amy & 小安 🎉\n#3 出口，100% 等你";
    await a.type(text);
    await a.ev(`document.querySelector('.bs-swatch input[value=b]').click()`);
    await a.tap("傳給朋友");
    const panel = await until(() => a.text("#bs-share"), "分享說明");
    ok(/全都寫在連結裡/.test(panel) && /個資/.test(panel), "分享前要說網址含文字、別放個資");
    await a.tap("複製連結");
    const link = await until(() => a.ev("window.__copied"), "複製");
    ok(!/[&%?\s]/.test(link.split("#")[1]), "連結不該有 & % ?");
    const b = await open({ url: link });
    const v = await b.still();
    same(v.text, squash(text), "內容");
    same(v.bg, rgb("#1D4FC4"), "樣式");
    await a.end();
    await b.end();
  },
  "連結：被切掉一段，會說不完整，不會顯示錯的牌": async () => {
    const t = await open({ url: url(S("請載我到這裡：\n中山路 1 段 100 號")).slice(0, -6) });
    ok(/連結不完整/.test(await until(() => t.text("[role=alert]"), "提醒")), "提醒文字");
    ok(await t.ev("!document.querySelector('.bs-view')&&!document.querySelector('.bs-boot.on')"), "不該出現牌子");
    await t.end();
  },
  "超過可分享長度會說，照它說的字數刪掉就真的能傳": async () => {
    const t = await open();
    await t.type("字".repeat(10000));
    same(await t.ev("document.querySelector('#bs-text').value.length"), MAX_CHARS, "輸入上限");
    ok((await t.text("#bs-tip")).includes(`最多 ${MAX_CHARS} 個字`), "要說有沒放進來的字");
    await t.type("字".repeat(400));
    await t.tap("傳給朋友");
    const msg = await until(() => t.text("#bs-share [role=alert]"), "超長提醒");
    ok(await t.ev("!__btn('複製連結')"), "超長時不該還能複製");
    const cut = Number(/大約 (\d+) 個字/.exec(msg)?.[1]);
    await t.type("字".repeat(400 - cut));
    await until(() => t.ev("!!__btn('複製連結')"), "刪完可以複製");
    ok(url(S("字".repeat(400 - cut))).length <= MAX_URL, "連結長度");
    await t.end();
  },
  "短字盡量大、長句完整：每種畫面大小，按鈕開著和收起都沒切到": async () => {
    const texts = [
      [S("馬上回來"), 0.8],
      [S("王小明"), 0],
      [S("Mr. Christopher Montgomery", "w"), 0.8],
      [S(LONG, "k"), 0.8],
      [S("この住所までお願いします。\n東京都台東区浅草2-3-1", "w", "請載我到這個地址。"), 0],
      [S("👋🏽🎉"), 0],
      [S("1\n2\n3\n4\n5\n6\n7\n8", "b"), 0],
      [S("https://example.com/very/long/path?with=query&and=more#hash", "p"), 0.8],
    ];
    await Promise.all(
      texts.map(async ([s, fill]) => {
        const t = await open({ url: url(s) });
        for (const [w, h, name] of SIZES) {
          await t.size(w, h);
          const what = `${s.text.slice(0, 8)} @ ${name} ${w}×${h}`;
          for (const bar of ["on", "off"]) {
            // 按鈕 4 秒會自己收，電腦忙的時候可能量到一半就收了，那就再點一次
            const v = await until(async () => {
              const x = await t.still((y) => y.W === w && y.H === h);
              if (x.bar === (bar === "on")) return x;
              await t.tapAt(w / 2, 24);
            }, `${what} 按鈕${bar}`, 20000);
            inside(v, `${what} 按鈕${bar}`);
            same(v.text, squash(s.text), what);
            if (bar === "off" && w < h && !v.roll) ok(v.used >= fill, `${what} 只用了 ${v.used.toFixed(2)} 的寬度`);
          }
        }
        same(t.errors, [], "主控台錯誤");
        await t.end();
      }),
    );
  },
  "現成牌和旅行句全部舉一次，直的橫的都完整": async () => {
    const all = [...READY.map((r) => S(plain(r.marked), r.style)), ...LANGS.flatMap((l) => SCENES.map((s) => S(plain(TRAVEL[l.id][s.id].marked), "y", s.zh)))];
    const lanes = 4;
    await Promise.all(
      Array.from({ length: lanes }, async (_, n) => {
        const t = await open();
        for (const s of all.filter((_, i) => i % lanes === n)) {
          await t.ev(`location.hash=${JSON.stringify(encodeSign(s))}`);
          for (const [w, h] of [[390, 664], [844, 330]]) {
            await t.size(w, h);
            const v = await t.still((x) => x.W === w && x.H === h && x.text === squash(s.text));
            inside(v, `${s.text} ${w}×${h}`);
            ok(!v.roll && v.size > (w < h ? 44 : 50), `${s.text} ${w}×${h} 字只有 ${v.size}`);
          }
        }
        same(t.errors, [], "主控台錯誤");
        await t.end();
      }),
    );
  },
  "字多到放不下時可以捲，最後一行捲得到": async () => {
    const t = await open({ url: url(S(LONG.repeat(9), "w")), w: 320, h: 454 });
    const v = await t.still((x) => x.roll);
    inside(v, "捲到底");
    ok(v.size >= 17.9, `最小字 ${v.size}`);
    await t.end();
  },
  "鍵盤收起、網址列伸縮、轉向：每一步停下來都沒切到，而且用滿新的高度": async () => {
    const t = await open({ h: 364, init: NO_FS });
    await t.ev("document.querySelector('#bs-text').focus({preventScroll:true})");
    await t.type(LONG);
    await t.tap("舉牌");
    const small = await t.still((v) => v.H === 364);
    inside(small, "鍵盤還開著");
    ok(await t.ev("document.activeElement?.id!=='bs-text'"), "輸入框要先放開，鍵盤才會收");
    for (const h of [420, 520, 610, 664]) {
      await t.size(390, h);
      await sleep(70);
    }
    const big = await t.still((v) => v.H === 664);
    inside(big, "鍵盤收完");
    ok(big.size > small.size * 1.15, `收完鍵盤字要變大：${small.size} → ${big.size}`);
    for (const [w, h] of [[390, 714], [390, 664], [390, 745], [844, 330], [844, 390], [390, 664], [844, 330], [390, 664]]) {
      await t.size(w, h);
      inside(await t.still((v) => v.W === w && v.H === h), `${w}×${h}`);
    }
    // 連續亂轉不停下來
    for (let i = 0; i < 12; i++) await t.size(...(i % 2 ? [390, 664] : [844, 330]));
    const end = await t.still((v) => v.W === 390 && v.H === 664);
    inside(end, "亂轉之後");
    same(end.size, big.size, "回到原本大小");
    same(t.errors, [], "主控台錯誤");
    await t.end();
  },
  "像 iPhone 的鍵盤：只有「看得到的範圍」變小、還往下推，字也不會跑到鍵盤後面": async () => {
    // iPhone 開鍵盤時 innerHeight 不變，只有 visualViewport 變；這裡用假的 visualViewport 重演
    const fake = `const vv=Object.assign(new EventTarget(),{width:390,height:290,offsetTop:0,offsetLeft:0,scale:1,pageTop:0,pageLeft:0});Object.defineProperty(window,'visualViewport',{value:vv});
      window.__vv=(h,top=0,scale=1)=>{Object.assign(vv,{height:h,offsetTop:top,scale});vv.dispatchEvent(new Event('resize'));vv.dispatchEvent(new Event('scroll'))};
      window.__in=()=>{const r=[...document.querySelectorAll('.bs-view [data-line]')].map(l=>l.getBoundingClientRect());return r.every(q=>q.top>=vv.offsetTop-1&&q.bottom<=vv.offsetTop+vv.height+1)};`;
    const t = await open({ init: NO_FS + fake, url: url(S("請大家先到便利商店\n旁邊等候")) });
    const small = await t.still();
    ok(await t.ev("__in()"), "鍵盤開著");
    for (const [h, top] of [[290, 180], [400, 120], [553, 60], [640, 0]]) {
      await t.ev(`__vv(${h},${top})`);
      await t.still();
      await sleep(80);
      ok(await t.ev("__in()"), `看得到的範圍高 ${h}、往下 ${top}`);
    }
    const big = await t.still();
    ok(big.size > small.size * 1.15, `鍵盤收完要變大 ${small.size} → ${big.size}`);
    await t.ev("__vv(200,100,3)");
    await sleep(200);
    same((await t.still()).size, big.size, "兩指放大時不重排");
    same(t.errors, [], "主控台錯誤");
    await t.end();
  },
  "手機鎖住方向時按「轉橫」，字躺著也完整；短句真的變大": async () => {
    const t = await open({ url: url(S("Christopher")) });
    const a = await t.still();
    await t.tap("轉橫");
    const b = await t.still((v) => v.size !== a.size);
    inside(b, "轉橫");
    ok(b.size > a.size, `轉橫要變大 ${a.size} → ${b.size}`);
    await t.tapAt(195, 60);
    inside(await t.still((v) => !v.bar), "轉橫、按鈕收起");
    await t.tapAt(195, 60);
    await t.size(844, 330);
    inside(await t.still((v) => v.W === 844), "手機自己也轉了");
    ok(await t.ev("!__btn('轉回直的')"), "已經是橫的就不用這顆按鈕");
    await t.size(390, 664);
    await t.tap("轉回直的");
    inside(await t.still((v) => Math.abs(v.size - a.size) < 1), `轉回來要跟原本一樣大（${a.size}）`);
    await t.end();
  },
  "分享連結打開，切到背景再回來：重新量過，亮屏也重新要一次": async () => {
    const t = await open({ url: url(S(LONG)), init: wakeMock("return mk()") });
    await until(async () => /螢幕會保持亮著/.test(await t.text(".bs-status")), "已亮屏");
    await t.ev(HIDE);
    await t.size(390, 600);
    await until(async () => !/保持亮著/.test(await t.text(".bs-status")), "背景時收回，不能還說亮著");
    await t.ev(SHOW);
    await until(async () => /螢幕會保持亮著/.test(await t.text(".bs-status")), "回來後又亮著");
    ok((await t.ev("window.__asked")) >= 2, "回來要重新要求");
    inside(await t.still((v) => v.H === 600), "回來後");
    for (let i = 0; i < 6; i++) {
      await t.ev(HIDE);
      await t.ev(SHOW);
    }
    await until(async () => /螢幕會保持亮著/.test(await t.text(".bs-status")), "連續切換後");
    same(await t.ev("window.__locks.filter(l=>!l.released).length"), 1, "同時只留一個亮屏鎖");
    await t.tap("做我的牌");
    await until(() => t.ev("window.__locks.every(l=>l.released)"), "關掉牌子要放開亮屏");
    same(t.errors, [], "主控台錯誤");
    await t.end();
  },
  "亮屏被拒絕、不支援、半路失效，都不說已啟用": async () => {
    const cases = [
      ["拒絕", wakeMock("throw new DOMException('x','NotAllowedError')"), /可能會自己變暗/],
      ["不支援", "delete Navigator.prototype.wakeLock;", /沒辦法讓螢幕一直亮/],
      ["給了馬上收回", wakeMock("const l=mk();setTimeout(()=>l.release(),150);return l"), /可能會自己變暗/],
      ["一直沒回應", wakeMock("return new Promise(()=>{})"), /點螢幕/],
    ];
    await Promise.all(
      cases.map(async ([name, init, want]) => {
        const t = await open({ url: url(S("我在這裡")), init });
        await until(async () => want.test(await t.text(".bs-status")), `${name}：狀態文字`);
        // 接下來一秒，畫面說亮著的時候，手上一定要真的有沒收回的鎖
        for (let i = 0, lies = 0; i < 25; i++) {
          const lie = await t.ev("/保持亮著/.test(document.querySelector('.bs-status').textContent)&&!(window.__locks||[]).some(l=>!l.released)");
          lies = lie ? lies + 1 : 0;
          ok(lies < 2, `${name}：沒鎖住卻說亮著`);
          await sleep(40);
        }
        await until(async () => want.test(await t.text(".bs-status")), `${name}：最後的狀態文字`);
        inside(await t.still(), name);
        same(t.errors, [], "主控台錯誤");
        await t.end();
      }),
    );
  },
  "亮屏失效後點一下螢幕會再要一次": async () => {
    const t = await open({ url: url(S("我在這裡")), init: wakeMock("if(!window.__allow)throw new DOMException('x','NotAllowedError');return mk()") });
    await until(async () => /可能會自己變暗/.test(await t.text(".bs-status")), "先被拒絕");
    await t.ev("window.__allow=true");
    await t.tapAt(195, 200);
    await until(async () => /保持亮著/.test(await t.text(".bs-status")), "點了之後");
    await t.end();
  },
  "全螢幕：手機舉牌自動放滿，離開後按鈕說的是現況": async () => {
    const t = await open();
    await t.type("歡迎回家");
    await t.tap("舉牌");
    await until(() => t.ev("!!document.fullscreenElement"), "進全螢幕");
    await until(() => t.ev("!!__btn('離開全螢幕')"), "按鈕寫離開");
    await t.ev("document.exitFullscreen()");
    await until(() => t.ev("!__btn('離開全螢幕')&&!!__btn('全螢幕')"), "系統離開後按鈕要改回來");
    inside(await t.still(), "離開全螢幕後");
    await t.tap("改字");
    await until(() => t.ev("!document.querySelector('.bs-view')&&!document.fullscreenElement"), "關閉");
    await t.end();
  },
  "全螢幕被擋：說清楚，不顯示已啟用": async () => {
    const t = await open({ init: `Element.prototype.requestFullscreen=async()=>{throw new TypeError('no')};` });
    await t.type("歡迎回家");
    await t.tap("舉牌");
    await t.still();
    await t.tap("全螢幕");
    await until(async () => /不讓網頁放到全螢幕/.test(await t.text(".bs-status")), "失敗說明");
    ok(await t.ev("!__btn('離開全螢幕')"), "不能寫離開全螢幕");
    inside(await t.still(), "有失敗說明時");
    same(t.errors, [], "主控台錯誤");
    await t.end();
  },
  "像 iPhone（沒有全螢幕、沒有亮屏）：照樣能舉，限制和做法寫清楚": async () => {
    const t = await open({ ua: IPHONE, w: 390, h: 553, init: NO_FS + "delete Navigator.prototype.wakeLock;" });
    const page = await t.text();
    ok(/隱藏工具列/.test(page) && /自動鎖定/.test(page), "要有 Safari 隱藏工具列和自動鎖定的做法");
    await t.type("歡迎回家");
    await t.tap("舉牌");
    const v = await t.still();
    inside(v, "iPhone 大小");
    ok(await t.ev("!__btn('全螢幕')"), "沒有的功能不放按鈕");
    ok(!/保持亮著/.test(await t.text(".bs-status")), "不能說亮著");
    await t.end();
  },
  "LINE 裡打開朋友的牌：有改用瀏覽器開的連結，字也帶過去": async () => {
    const s = S("接 Amy & 小安 🎉", "r");
    const t = await open({ ua: LINE_UA, url: url(s), init: NO_FS });
    inside(await t.still(), "LINE");
    same(await t.ev("document.querySelector('.bs-status a')?.getAttribute('href')"), `/big-sign?openExternalBrowser=1${encodeSign(s)}`, "外開連結");
    const u = await open({ url: `${BASE}?openExternalBrowser=1${encodeSign(s)}` });
    same((await u.still()).text, squash(s.text), "外面打開同一張");
    await t.end();
    await u.end();
  },
  "連點、亂按、上一頁、下一頁、重新整理": async () => {
    const t = await open();
    await t.type("我在這裡");
    const btn = await t.ev("(()=>{const r=__btn('舉牌').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()");
    const len = await t.ev("history.length");
    for (let i = 0; i < 10; i++) await t.tapAt(...btn);
    await t.still();
    ok((await t.ev("history.length")) <= len + 1, "連點只多一頁");
    await t.ev("for(let i=0;i<6;i++)__btn('改字')?.click()");
    await until(() => t.ev("!document.querySelector('.bs-view')&&location.hash===''"), "關閉");
    await sleep(700);
    ok((await t.ev("location.pathname")) === "/big-sign", "連點關閉不能跳出這一頁");
    same(await t.ev("document.querySelector('#bs-text').value"), "我在這裡", "字還在");
    await t.ev("history.forward()");
    await t.still();
    await t.ev("history.back()");
    await until(() => t.ev("!document.querySelector('.bs-view')"), "上一頁關閉");
    // 快速開開關關
    for (let i = 0; i < 12; i++) {
      await t.ev("__btn('舉牌')?.click()");
      await sleep([0, 15, 40, 90][i % 4]);
      await t.ev("__btn('改字')?.click()");
      await sleep([60, 5, 30, 0][i % 4]);
    }
    await sleep(900);
    ok((await t.ev("location.pathname")) === "/big-sign", "開關 12 次還在這一頁");
    const st = await t.ev("({open:!!document.querySelector('.bs-view'),hash:location.hash,locked:document.documentElement.classList.contains('bs-open')})");
    ok(st.open === (st.hash !== "") && st.open === st.locked, "畫面和網址要一致 " + JSON.stringify(st));
    if (!st.open) await t.ev("__btn('舉牌').click()");
    await t.still();
    await t.send("Page.reload");
    await sleep(200);
    await t.ready();
    same((await t.still()).text, "我在這裡", "舉牌時重新整理還是同一張");
    await t.ev("__btn('改字')?.click()??__btn('做我的牌')?.click()");
    await until(() => t.ev("!document.querySelector('.bs-view')"), "重新整理後也關得掉");
    await t.key("Escape", 27);
    await t.send("Page.reload");
    await sleep(200);
    await t.ready();
    same(await until(() => t.ev("document.querySelector('#bs-text').value"), "還原"), "我在這裡", "重新整理字還在");
    same(t.errors, [], "主控台錯誤");
    await t.end();
  },
  "空白、只有空格、看不見的字：不會舉出空牌": async () => {
    const t = await open();
    for (const text of ["", "   \n\n　", "\u200B\u200D", "\u3164", "\u2800\u2800", "\u00AD"]) {
      await t.type(text);
      await t.tap("舉牌");
      await until(async () => /先打幾個字/.test(await t.text("#bs-tip")), "提示");
      ok(await t.ev("!document.querySelector('.bs-view')&&location.hash===''"), "不該打開");
    }
    await t.tap("傳給朋友");
    ok(/先打幾個字/.test(await until(() => t.text("#bs-share"), "分享面板")), "空白也不能傳");
    await t.end();
  },
  "像個資的字會提醒；普通的牌子不會": async () => {
    const t = await open();
    await t.tap("傳給朋友");
    for (const [text, want] of [["電話 0912-345-678", "電話"], ["中山路一段 100 號 3 樓", "地址"], ["a@example.com", "Email"], ["A123456789", "身分證"]]) {
      await t.type(text);
      ok((await t.text("#bs-share")).includes(`好像有${want}`), text);
    }
    await t.type("接 BR 189，14:30，3 號出口");
    ok(!/好像有/.test(await t.text("#bs-share")), "不該誤報");
    await t.end();
  },
  "複製失敗：給一串可以自己長按的連結": async () => {
    const t = await open({ init: `Object.defineProperty(navigator,'clipboard',{value:undefined});Document.prototype.execCommand=()=>false;` });
    await t.type("我在這裡");
    await t.tap("傳給朋友");
    await t.tap("複製連結");
    same(await until(() => t.ev("document.querySelector('#bs-share textarea')?.value"), "手動複製"), url(S("我在這裡")), "連結");
    ok(!/複製好了/.test(await t.text("#bs-share")), "不能說複製好了");
    await t.end();
  },
  "點現成牌會直接舉起；蓋掉自己打的字可以換回來": async () => {
    const t = await open();
    await t.type("我自己打的");
    await t.tap("馬上回來");
    same((await t.still()).text, "馬上回來", "舉起來");
    await t.tap("改字");
    await t.tap("換回剛剛打的字");
    await until(() => t.ev("document.querySelector('#bs-text').value==='我自己打的'"), "換回來");
    await t.tap("請載");
    await until(() => t.ev("document.querySelector('#bs-text').value==='請載我到這裡：\\n'"), "地址牌先放好開頭");
    same(await t.ev("[document.activeElement.id,document.activeElement.selectionStart,location.hash]"), ["bs-text", 8, ""], "游標停在下一行");
    ok(await t.ev("(()=>{const r=document.querySelector('#bs-text').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()"), "輸入框看得到");
    await t.tap("화장실").catch(() => {});
    await t.ev("document.querySelector('input[name=bs-lang][value=ko]').click()");
    await t.tap("화장실이");
    const v = await t.still();
    same([v.text, v.note], ["화장실이어디예요?", "洗手間在哪裡？"], "韓文牌附中文");
    await t.end();
  },
  "捲到下面點旅行句，關掉後還在原本的位置": async () => {
    const t = await open();
    const y0 = await t.ev("(()=>{__btn('救急車').scrollIntoView({block:'center',behavior:'instant'});return scrollY})()");
    await t.tap("救急車");
    await t.still();
    await t.tap("改字");
    await until(() => t.ev("!document.querySelector('.bs-view')"), "關閉");
    await sleep(300);
    const y1 = await t.ev("scrollY");
    ok(Math.abs(y1 - y0) < 60, `位置 ${y0} → ${y1}`);
    await t.end();
  },
  "慢網路：程式還沒到，朋友的牌已經看得到": async () => {
    await Promise.all(
      NASTY.concat(LONG).map(async (text, i) => {
        const t = await open({ url: null });
        await t.send("Network.setBlockedURLs", { urls: ["*.js"] });
        await t.go(url(S(text, STYLES[i % 6].id, i % 2 ? "小字" : "")), false);
        const v = await until(() => t.ev("(()=>{const b=document.querySelector('.bs-boot.on');if(!b)return null;const r=document.createRange();r.selectNodeContents(b);const q=r.getBoundingClientRect();return{t:b.children[0].textContent,out:q.left<-1||q.right>innerWidth+1||q.top<-1||q.bottom>innerHeight+1,bg:getComputedStyle(b).backgroundColor,s:b.children[0].style.fontSize}})()"), "開機畫面");
        same([v.t, v.out, v.bg], [text, false, rgb(STYLES[i % 6].bg)], "開機畫面 " + v.s);
        await t.end();
      }),
    );
    // 預覽伺服器沒有壓縮，線上有；中間墊一層 gzip，量到的時間才像真的
    const gz = http.createServer(async (req, res) => {
      const r = await fetch(new URL(req.url, BASE));
      res.writeHead(r.status, { "content-type": r.headers.get("content-type"), "content-encoding": "gzip" });
      res.end(zlib.gzipSync(Buffer.from(await r.arrayBuffer())));
    });
    await new Promise((r) => gz.listen(0, "127.0.0.1", r));
    const t = await open({ url: null });
    await t.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 20_000 });
    const start = Date.now();
    await t.go(`http://127.0.0.1:${gz.address().port}/big-sign${encodeSign(S("我在這裡"))}`, false);
    await until(() => t.ev("!!document.querySelector('.bs-boot.on,.bs-view')"), "慢網路先看到字", 20000);
    const first = Date.now() - start;
    await until(() => t.ev("!!document.querySelector('.bs-view')&&!document.querySelector('.bs-boot.on')"), "接手", 40000);
    gz.close();
    note(`400kbps／延遲 400ms：${(first / 1000).toFixed(1)} 秒看到字，${((Date.now() - start) / 1000).toFixed(1)} 秒可以操作`);
    same(t.errors, [], "主控台錯誤");
    await t.end();
  },
  "載完以後斷網：打字、舉牌、換顏色、旅行句、複製都還能用": async () => {
    const t = await open({ init: `Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied=t}}});` });
    await t.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await t.type("歡迎 Zoë 回家");
    await t.ev(`document.querySelector('.bs-swatch input[value=r]').click()`);
    await t.tap("舉牌");
    const v = await t.still();
    same([squash(v.text), v.bg], ["歡迎Zoë回家", rgb("#C4281C")], "斷網舉牌");
    inside(v, "斷網");
    await t.tap("改字");
    await t.tap("傳給朋友");
    await t.tap("複製連結");
    ok(await until(() => t.ev("window.__copied"), "斷網複製"), "複製");
    await t.tap("トイレ");
    inside(await t.still((x) => x.text.startsWith("トイレ")), "斷網旅行句");
    ok((await t.ev("location.pathname")) === "/big-sign", "沒有跳走");
    same(t.errors.filter((e) => !/Failed to (load|fetch)|NetworkError/.test(e)), [], "主控台錯誤");
    await t.end();
  },
  "編輯頁：各種寬度不左右捲，按鈕夠大，第一眼看得到輸入框和舉牌": async () => {
    await Promise.all(
      [[280, 653], [320, 454], [360, 560], [390, 664], [768, 954], [844, 330], [1280, 720]].map(async ([w, h]) => {
        const t = await open({ w, h, mobile: w < 1000 });
        for (const style of ["", "long"]) {
          if (style) {
            await t.type("Supercalifragilisticexpialidocious".repeat(4) + "\n🎉");
            await t.tap("傳給朋友");
          }
          const over = await t.ev("[document.documentElement.scrollWidth,innerWidth]");
          ok(over[0] <= w && over[1] <= w, `${w} 寬會左右捲 ${over}`);
        }
        const small = await t.ev(`[...document.querySelectorAll('main button, main a, main label.bs-swatch, main summary, #bs-share button')].filter(b=>b.offsetParent&&!b.closest('details'))
          .map(b=>[b.textContent.trim().slice(0,12),Math.round(b.getBoundingClientRect().height)]).filter(x=>x[1]<${w < 360 ? 33 : 44})`);
        same(small, [], `${w} 寬太小的按鈕`);
        if ([390, 844, 1280].includes(w)) {
          const u = await open({ w, h, mobile: w < 1000 });
          ok(await u.ev("[document.querySelector('#bs-text'),__btn('舉牌'),document.querySelector('.bs-hint')].every(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})"), `${w}×${h} 第一眼要看到牌子、輸入框和舉牌`);
          await u.end();
        }
        same(t.errors, [], "主控台錯誤");
        await t.end();
      }),
    );
  },
  "手指連點兩下：現成牌不會打開又關掉，改字不會換成別張牌": async () => {
    const t = await open({ w: 390, h: 700 });
    // 第二下不等第一下處理完，跟真的手指一樣；中間讓手機卡住半秒多，慢手機也要擋得住
    const twice = async (p, gap) => {
      await t.ev("if(!window.__taps)addEventListener('click',e=>{if(e.detail)__taps.push(e.timeStamp)},true);window.__taps=[];addEventListener('click',()=>{const end=performance.now()+600;while(performance.now()<end);},{once:true})");
      const quick = () => Promise.all(["touchStart", "touchEnd"].map((type) => t.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: p[0], y: p[1] }] })));
      const first = quick();
      await sleep(gap);
      await Promise.all([first, quick()]);
      await until(() => t.ev("__taps.length>=2"), "兩下都點到");
      await sleep(500);
      // 電腦太忙，兩下隔太久就不算連點，這一輪重來
      return t.ev("__taps[1]-__taps[0]<430");
    };
    const retry = async (once) => {
      for (let i = 0; i < 6; i++) if (await once()) return;
      throw new Error("電腦太忙，兩下一直隔太久");
    };
    for (const [name, gap] of [["馬上回來", 90], ["我在這裡", 220], ["我今天沒聲音", 320]]) {
      await retry(async () => {
        // 捲到畫面最下面，正好是舉牌後按鈕出現的位置
        const p = await t.ev(`(()=>{const e=__btn('${name}');const r=e.getBoundingClientRect();scrollTo({top:scrollY+r.top+r.height/2-innerHeight*.92,behavior:'instant'});const q=e.getBoundingClientRect();return[q.x+q.width/2,q.y+q.height/2]})()`);
        await sleep(80);
        const real = await twice(p, gap);
        const stays = await t.ev("document.querySelector('.bs-view')?.dataset.bar==='on'");
        if (real) ok(stays, `連點「${name}」要停在牌子上`);
        if (stays) await t.ev("history.back()");
        await until(() => t.ev("!document.querySelector('.bs-view')"), "關閉");
        return real;
      });
    }
    for (const gap of [40, 120, 300])
      await retry(async () => {
        await t.type("我自己打的字");
        await t.ev("(()=>{const r=__btn('馬上回來').getBoundingClientRect();scrollTo({top:scrollY+r.bottom-innerHeight+10,behavior:'instant'});__btn('舉牌').click()})()");
        await t.still();
        const p = await t.ev("(()=>{const r=__btn('改字').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()");
        if (await twice(p, gap)) {
          same(await t.ev("[!!document.querySelector('.bs-view'),document.querySelector('#bs-text').value]"), [false, "我自己打的字"], `連點「改字」間隔 ${gap}`);
          return true;
        }
        if (await t.ev("!!document.querySelector('.bs-view')")) await t.ev("history.back()");
        await until(() => t.ev("!document.querySelector('.bs-view')"), "關閉");
      });
    // 改完字馬上按別的地方，也不能沒反應
    await t.type("我自己打的字");
    await t.tap("舉牌");
    await t.still();
    await sleep(500);
    await t.tap("改字");
    await until(() => t.ev("!document.querySelector('.bs-view')"), "關閉");
    await t.ev("scrollTo({top:0,behavior:'instant'})");
    await t.tapAt(...(await t.ev("(()=>{const r=__btn('傳給朋友').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()")));
    await until(() => t.ev("!!document.querySelector('#bs-share')"), "改字之後馬上按傳給朋友");
    // 擋的只有連點：用上一頁關掉牌子以後，馬上點別的要有反應
    await t.ev("__btn('舉牌').click()");
    await t.still();
    await sleep(500);
    await t.ev("history.back()");
    await until(() => t.ev("!document.querySelector('.bs-view')"), "關閉");
    await t.tapAt(...(await t.ev("(()=>{const e=__btn('馬上回來');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()")));
    same((await t.still()).text, "馬上回來", "上一頁之後馬上點");
    same(t.errors, [], "主控台錯誤");
    await t.end();
  },
  "手機字級調大（內建瀏覽器會把字再放大一次）：上下左右都沒切到": async () => {
    for (const zoom of [1.3, 2]) {
      // 內建瀏覽器放大的是每一行字，這裡用同樣的效果代替
      const fat = `document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.bs-line{font-size:${zoom}em}';document.head.appendChild(s)});`;
      for (const [text, small] of [["歡迎\n回家\n小安\n謝謝", "小字說明"], ["馬上回來", ""], ["一\n二\n三\n四\n五\n六", ""], [LONG, ""]]) {
        const t = await open({ w: 390, h: 700, url: url(S(text, "y", small)), init: fat });
        inside(await t.still(), `${zoom} 倍 ${text.slice(0, 5)} 按鈕開著`);
        await t.tapAt(20, 20);
        const v = await t.still((x) => !x.bar);
        inside(v, `${zoom} 倍 ${text.slice(0, 5)} 按鈕收起`);
        // 不是頂到左右，就是頂到上下
        ok(!v.roll && Math.max(v.used, v.high) > 0.85, `還是要盡量大 ${v.used} ${v.high}`);
        await t.end();
      }
    }
  },
  "字級調到兩倍：編輯頁不左右晃，按鈕上的字不會一個一個直排": async () => {
    for (const w of [320, 390]) {
      const t = await open({ w, h: 700, init: `document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='html{font-size:200%}';document.head.appendChild(s)});` });
      await t.type("歡迎小安回家！");
      await t.tap("傳給朋友");
      // 站上共用的頁首、頁尾不是這一頁管的，只看工具自己的部分
      const wide = await t.ev("[...document.querySelectorAll('.bs-page *')].filter(e=>e.checkVisibility()&&!e.closest('svg,.sr-only,details')&&!e.matches('.sr-only,input')&&e.getBoundingClientRect().right>innerWidth+1).map(e=>e.tagName+' '+e.textContent.trim().slice(0,12)+' '+Math.round(e.getBoundingClientRect().right)).slice(0,5)");
      same(wide, [], `${w} 寬有東西超出畫面`);
      const rows = await t.ev("['舉牌','傳給朋友'].map(n=>{const x=document.createTreeWalker(__btn(n),NodeFilter.SHOW_TEXT).nextNode(),r=document.createRange();r.selectNodeContents(x);return r.getClientRects().length})");
      same(rows, [1, 1], `${w} 寬按鈕上的字要排成一行`);
      await t.end();
    }
  },
  "高對比模式：牌子顏色還在，按鈕有框": async () => {
    const t = await open({ url: null });
    await t.send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] });
    await t.go(url(S("高對比", "y")));
    const v = await t.still();
    same([v.bg, v.fg], [rgb("#FFD53D"), rgb("#1B1B19")], "黃底黑字");
    const bare = () => t.ev("[...document.querySelectorAll('.bs-view .bs-buttons button,.bs-page .bs-hero-form button')].filter(b=>b.checkVisibility()&&/做我的牌|轉橫|舉牌|傳給朋友/.test(b.textContent)&&!(parseFloat(getComputedStyle(b).borderTopWidth)>0)).map(b=>b.textContent.trim())");
    same(await bare(), [], "沒有框的按鈕");
    await t.end();
  },
  "瀏覽器開自動深色：黃底還是黃底，白底還是白底": async () => {
    const t = await open({ url: null });
    await t.send("Emulation.setAutoDarkModeOverride", { enabled: true });
    for (const s of STYLES) {
      await t.go("about:blank", false);
      await t.go(url(S("深色", s.id)), false);
      await t.still();
      const { data } = await t.send("Page.captureScreenshot", { clip: { x: 0, y: 0, width: 6, height: 6, scale: 1 } });
      const { data: px } = await sharp(Buffer.from(data, "base64")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      same([...px.subarray(0, 3)], [1, 3, 5].map((i) => parseInt(s.bg.slice(i, i + 2), 16)), s.name);
    }
    await t.end();
  },
  "字躺著又很長：手指左右滑可以看完；按鈕列不會跟字疊在一起": async () => {
    const t = await open({ w: 390, h: 700, url: url(S("這是一段很長的文字用來測試牌子會不會壞掉。\n".repeat(36))) });
    await t.still();
    ok(await t.ev("getComputedStyle(document.querySelector('.bs-bar')).backgroundColor===getComputedStyle(document.querySelector('.bs-view')).backgroundColor"), "按鈕列要有底色");
    const swipe = async (dx, dy) => {
      let [x, y] = [195, 350];
      const at = (type) => t.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
      await at("touchStart");
      for (let i = 0; i < 12; i++) {
        x += dx / 12;
        y += dy / 12;
        await at("touchMove");
        await sleep(12);
      }
      await sleep(60);
      await at("touchEnd");
      await sleep(250);
    };
    const top = () => t.ev("document.querySelector('.bs-roll').scrollTop");
    const from = () => t.ev("document.querySelector('.bs-roll').scrollTop=200");
    await from();
    await swipe(0, -180);
    ok((await top()) > 260, "直拿往上滑");
    await t.tap("轉橫");
    await until(() => t.ev("!!document.querySelector('.bs-roll[data-turned]')"), "轉橫");
    await from();
    await swipe(180, 0);
    ok((await top()) > 260, "轉橫後往右滑，看後面的字");
    await from();
    await swipe(-150, 0);
    ok((await top()) < 140, "轉橫後往左滑，看前面的字");
    await t.end();
  },
  "慢網路：程式還沒到就先打字，字不會被清掉": async () => {
    const t = await open({ url: null });
    // 把程式檔攔住，打完字才放行，電腦快慢都測得到
    const held = [];
    t.on((m) => m.method === "Fetch.requestPaused" && held.push(m.params.requestId));
    await t.send("Fetch.enable", { patterns: [{ resourceType: "Script" }] });
    await t.go(BASE, false);
    await until(() => t.ev("!!document.querySelector('#bs-text')"), "輸入框", 15000);
    await until(() => held.length > 0, "程式檔被攔住");
    const early = await t.ev("(()=>{const e=document.querySelector('#bs-text');if(Object.keys(e).some(k=>k.startsWith('__react')))return false;e.focus();return true})()");
    ok(early, "這時程式應該還沒接手");
    await t.send("Input.insertText", { text: "先打好的字" });
    const release = setInterval(() => held.splice(0).forEach((requestId) => t.send("Fetch.continueRequest", { requestId }).catch(() => {})), 20);
    await t.ready().finally(() => clearInterval(release));
    await t.send("Fetch.disable");
    await sleep(200);
    same(await t.ev("[document.querySelector('#bs-text').value,document.querySelector('.bs-card .bs-face')?.textContent]"), ["先打好的字", "先打好的字"], "字還在，預覽也有");
    same(t.errors, [], "主控台錯誤");
    await t.end();
  },
  "別人用網址塞程式碼、冒充官方：不會執行，也會說字是誰打的": async () => {
    const trap = "window.__hacked=0;window.alert=()=>{window.__hacked++};";
    for (const [text, small] of [["<img src=x onerror=alert(1)><script>alert(2)</script>", "\"><svg onload=alert(3)>"], ["javascript:alert(1)", "{{constructor.constructor('alert(1)')()}}"]]) {
      const t = await open({ url: url(S(text, "w", small)), init: trap });
      const v = await t.still();
      same([v.text, v.note], [squash(text), squash(small)], "原樣顯示成字");
      await sleep(150);
      same(await t.ev("[window.__hacked,document.querySelectorAll('.bs-view img,.bs-view script,.bs-view .bs-face svg,.bs-view .bs-face a').length]"), [0, 0], "沒有執行，也沒有變成標籤");
      await t.end();
    }
    const t = await open({ url: `${BASE}#1y"><img src=x onerror=alert(1)>`, init: trap });
    ok(/連結不完整/.test(await until(() => t.text("[role=alert]"), "提醒")), "亂塞的網址");
    same(await t.ev("window.__hacked"), 0, "亂塞的網址沒有執行");
    await t.end();
    const u = await open({ url: url(S("【官方通知】您的帳號異常", "w", "客服中心")) });
    await u.still();
    ok(/牌上的字是傳連結給你的人打的，不是網站公告/.test(await u.text(".bs-status")), "要說字是誰打的");
    await sleep(4600);
    ok(await u.ev("document.querySelector('.bs-view').dataset.bar==='on'"), "多留一下，讓人看完");
    await u.tap("做我的牌");
    await until(() => u.ev("!document.querySelector('.bs-view')"), "關閉");
    await sleep(500);
    await u.tap("舉牌");
    await u.still();
    ok(!/傳連結給你的人/.test(await u.text(".bs-status")), "自己舉的牌不用說");
    ok(await u.ev("document.querySelector('meta[name=format-detection]')?.content.includes('telephone=no')"), "電話不能自動變成連結");
    await u.end();
  },
  "壞掉的連結：自己做一張以後，警告不會再跑出來；同一頁打開朋友的牌，自己的字換得回來": async () => {
    const t = await open({ url: url(S("朋友的牌")).slice(0, -4) });
    const warned = () => t.ev("[...document.querySelectorAll('[role=alert]')].some(e=>/連結不完整/.test(e.textContent))");
    await until(warned, "警告");
    await t.type("我自己做");
    await t.tap("舉牌");
    await t.still();
    await t.ev("history.back()");
    await until(() => t.ev("!document.querySelector('.bs-view')"), "關閉");
    ok(!(await warned()), "警告不該再出現");
    await t.ev(`location.hash=${JSON.stringify(encodeSign(S("朋友的牌")))}`);
    same((await t.still()).text, "朋友的牌", "朋友的牌");
    await t.tap("做我的牌");
    await until(() => t.ev("!document.querySelector('.bs-view')"), "關閉");
    await sleep(500);
    await t.tap("換回剛剛打的字");
    same(await until(() => t.ev("document.querySelector('#bs-text').value"), "換回"), "我自己做", "自己的字");
    // 小字也有上限，切掉要說，表情符號不能切成一半
    await t.tap("加一行小字");
    await t.type("a" + "😀".repeat(200) + "尾巴", "#bs-note");
    same(await t.ev("[document.querySelector('#bs-note').value.isWellFormed(),/小字最多 200 個字/.test(document.querySelector('#bs-tip').textContent)]"), [true, true], "小字上限");
    await t.end();
  },
  "只用鍵盤：Esc 關閉、焦點回到原本的按鈕、按鈕不會在操作時消失": async () => {
    const t = await open({ w: 1280, h: 720, mobile: false });
    await t.type("會議中");
    await t.ev("__btn('舉牌').focus()");
    await t.ev("document.activeElement.click()");
    await t.still();
    await t.key("Tab", 9);
    await sleep(4600);
    ok(await t.ev("document.querySelector('.bs-view').dataset.bar==='on'&&!!document.activeElement.closest('.bs-bar')"), "停在按鈕上時不收起");
    await t.key("Escape", 27);
    await until(() => t.ev("!document.querySelector('.bs-view')"), "Esc 關閉");
    ok(await t.ev("document.activeElement===__btn('舉牌')"), "焦點回來");
    await t.end();
  },
};

// ── 跑 ─────────────────────────────────────────────────
const notes = [];
const note = (s) => notes.push(s);
const started = Date.now();
const [shard, shards] = (process.argv.find((a) => a.startsWith("--shard="))?.slice(8) ?? "1/1").split("/").map(Number);
const queue = Object.entries(tests).filter(([n], i) => (!ONLY || n.includes(ONLY)) && i % shards === shard - 1);
const total = queue.length;
const failed = [];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let job; (job = queue.shift()); ) {
      const [name, run] = job;
      const t0 = Date.now();
      try {
        await run();
        console.log(`✔ ${name}（${((Date.now() - t0) / 1000).toFixed(1)}s）`);
      } catch (err) {
        failed.push(name);
        console.log(`✖ ${name}\n      ${err.message}`);
      }
    }
  }),
);
for (const n of notes) console.log("· " + n);
console.log(`\n${total - failed.length}/${total} 通過，${((Date.now() - started) / 1000).toFixed(0)} 秒`);
await browser.send("Browser.close").catch(() => {});
proc.kill();
await sleep(400);
try {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
} catch {
  // 瀏覽器還沒放手就留在暫存資料夾
}
process.exit(failed.length ? 1 : 0);
