// 真的開瀏覽器把考卷玩過一遍（無頭 Edge，模擬手機，不是實機）：
//   npm run build，再 node scripts/preview.mjs 4356，再 node scripts/life-exam-e2e.mjs
//   只跑一段：加 --only 上一頁。截圖：加 --shots <資料夾>。換網址：加 --url http://127.0.0.1:4356
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LINE_ANDROID, LINE_IOS, launch, wait } from "./life-exam-browser.mjs";

const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const BASE = arg("--url", "http://127.0.0.1:4356");
const SHOTS = arg("--shots", "");
const U = `${BASE}/life-exam`;
const BANK = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "app", "life-exam", "bank.json"), "utf8")).questions;
// 同時開好幾個瀏覽器，每一段各用一個，互相不拖慢
const CREW = process.argv.includes("--only") ? 2 : 8;
const DESKS = await Promise.all(Array.from({ length: CREW }, launch));
let turn = 0;
const b = { open: (o) => DESKS[turn++ % DESKS.length].open(o) };
let good = 0;
const bad = [];
const check = (name, ok, got) => {
  if (ok) good += 1;
  else bad.push(`${name}${got === undefined ? "" : `：${JSON.stringify(got)}`}`);
};
const LIVE = "document.querySelector('.lx') && !document.querySelector('.lx-html')";
const asks = "[...document.querySelectorAll('.lx-ask')].map((e) => e.lastChild.textContent)";
const CARD = "document.querySelector('.lx-card img')?.complete";
const wide = "Math.max(document.documentElement.scrollWidth, innerWidth) - document.documentElement.clientWidth";
const start = async (opt, url = U) => { const p = await b.open(opt); await p.go(url); await p.until(LIVE); return p; };
/** 等章蓋下來，再等到可以答下一題 */
const settle = async (p) => { await p.until("!document.querySelector('.lx-hush')"); await wait(820); };
/** picks 沒給就全部答對 */
const fill = async (p, picks) => {
  const list = await p.ev(asks);
  for (let i = 0; i < 5; i += 1) {
    const q = BANK.find((x) => x.q === list[i]);
    await p.tap(`[data-pick="${i}:${picks ? picks[i] : q.answer}"]`);
    await p.until(`document.querySelectorAll('.lx-told').length === ${i + 1}`);
    await wait(820);
  }
  return list;
};
const hand = async (p) => { await p.tap(".lx-bar .lx-go-red"); await p.until(CARD); await wait(850); };
const button = (p, text) => p.ev(`(() => { const e = [...document.querySelectorAll('.lx-do .lx-go, .lx-look')].find((x) => x.textContent.includes(${JSON.stringify(text)})); e.id = 'pick-me'; document.querySelectorAll('#pick-me').forEach((x) => x !== e && x.removeAttribute('id')); })()`).then(() => p.tap("#pick-me"));

const cases = {
  async "整場：作答、交卷、上一頁、下一頁、重新整理、連玩三張"() {
    const p = await b.open();
    await p.go(`${BASE}/tools`);
    await p.go(U);
    await p.until(LIVE);
    const first = await fill(p);
    check("五題都蓋了章", (await p.ev("document.querySelectorAll('.lx-stamp').length")) === 5);
    await hand(p);
    check("網址帶 #score", (await p.ev("location.hash")) === "#score");
    check("一百分", (await p.ev("document.querySelector('h1').textContent")).includes("100 分"));
    check("成績單在畫面最上面", (await p.ev("scrollY")) === 0);
    await p.ev("history.back()");
    await p.until("document.querySelector('.lx-paper .lx-ask')");
    check("上一頁回到改好的考卷", (await p.ev("document.querySelectorAll('.lx-stamp').length")) === 5);
    await p.ev("history.forward()");
    await p.until(CARD);
    await p.ev("location.reload()");
    await wait(300);
    await p.until(CARD);
    check("重新整理還在成績單", (await p.ev("document.querySelector('h1').textContent")).includes("100 分"));
    await wait(850);
    const all = [...first];
    for (let r = 2; r <= 4; r += 1) {
      await button(p, "再考一張");
      await p.until("document.querySelectorAll('.lx-ask').length === 5 && !document.querySelector('.lx-stamp') && location.hash === ''");
      await wait(850);
      check(`第 ${r} 張從頂端開始`, (await p.ev("scrollY")) === 0, await p.ev("scrollY"));
      const list = await fill(p, [0, 1, 0, 1, 2]);
      check(`第 ${r} 張五題都是新的`, list.every((q) => !all.includes(q)), list);
      all.push(...list);
      await hand(p);
    }
    check("連玩四張，二十題都不同", new Set(all).size === 20);
    await button(p, "回去看改好的考卷");
    await p.until("document.querySelector('.lx-ask')");
    await p.ev("history.back()");
    await p.until("location.pathname.startsWith('/tools')");
    check("玩很多張，再退一次就回到免費工具", true);
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "亂按：同一題狂點、換答案、連點交卷和再考一張"() {
    const p = await start();
    const [x, y] = await p.at('[data-pick="0:0"]');
    for (let i = 0; i < 15; i += 1) await p.tapAt(x, y);
    await p.tapAt(x + 84, y, 2);
    await settle(p);
    check("只算第一次", JSON.stringify(await p.ev("[...document.querySelectorAll('.lx-mine')].map((e) => e.dataset.pick)")) === '["0:0"]');
    await p.tap('[data-pick="0:1"]');
    check("不能改答案", (await p.ev("document.querySelector('.lx-mine').dataset.pick")) === "0:0");
    for (const i of [4, 2, 1]) {
      await p.tap(`[data-pick="${i}:0"]`, 3);
      await settle(p);
    }
    check("跳著寫會提醒補寫", (await p.ev("document.querySelector('.lx-bar .lx-go').textContent")).includes("補寫第 4 題"));
    await p.tap(".lx-bar .lx-go");
    await wait(700);
    check("帶到漏掉的那題", (await p.ev("document.activeElement.id")) === "lx-q4");
    await p.tap('[data-pick="3:0"]', 2);
    await settle(p);
    const n = await p.ev("history.length");
    await p.mash(".lx-bar .lx-go-red", 6);
    await p.until(CARD);
    check("連點交卷只多一頁紀錄", (await p.ev("history.length")) === n + 1);
    check("沒誤觸成績單上的按鈕", (await p.ev("location.href")).endsWith("#score") && !(await p.ev("document.querySelector('.lx-note').textContent")));
    await wait(850);
    await button(p, "再考一張");
    // 新考卷一出現就立刻有第二下落在答案上
    await p.ev("new Promise((ok) => { const go = () => { const e = !document.querySelector('.lx-stamp') && location.hash === '' && document.querySelector('[data-pick=\"0:0\"]'); if (e) { e.click(); let n = 0; const more = setInterval(() => { document.elementFromPoint(188, 400)?.click(); document.querySelector('[data-pick=\"1:0\"]').click(); if (++n === 4) { clearInterval(more); ok(); } }, 80); } else requestAnimationFrame(go); }; go(); })");
    await wait(500);
    check("連點再考一張，不會順手答掉新題目", !(await p.ev("document.querySelectorAll('.lx-mine').length")));
    check("連點再考一張不會壞", (await p.ev("document.querySelectorAll('.lx-ask').length")) === 5);
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "朋友的連結：同一張、分數、怪網址"() {
    const p = await start({}, `${U}?p=hnfpfrcngm&s=80`);
    const list = await p.ev(asks);
    check("題目跟連結一樣", JSON.stringify(list) === JSON.stringify(["horn", "flowerpot", "finder", "cinema", "gum"].map((i) => BANK.find((q) => q.id === i).q)), list);
    check("寫著朋友的分數", (await p.ev("document.querySelector('.lx-dare').textContent")).includes("80"));
    await fill(p, [0, 0, 0, 1, 1]);
    await hand(p);
    check("成績單比高下", (await p.ev("document.querySelector('.lx-versus').textContent")).includes("朋友 80 分，你 60 分"), await p.ev("document.querySelector('.lx-versus').textContent"));
    await button(p, "再考一張");
    await p.until("!location.search && document.querySelector('.lx-ask')");
    check("換新考卷後網址乾淨，也不再提朋友", !(await p.ev("!!document.querySelector('.lx-dare')")));
    for (const [q, dare] of [["?p=zzzzzzzzzz&s=40", true], ["?p=hnfpfrcnzz&s=40", true], ["?p=%3Cscript%3Ealert(1)%3C/script%3E&s=%3Cb%3E", false], [`?p=${"a".repeat(3000)}&s=100`, false], ["?p=gm", false], ["?s=80", false], ["#score", false], ["?p=%E0%A4%A", false]]) {
      const o = await start({}, U + q);
      const s = await o.ev(`[document.querySelectorAll('.lx-ask').length, !!document.querySelector('.lx-dare'), !!document.querySelector('.lx-dare small')]`);
      check(`怪網址 ${q.slice(0, 30)}`, s[0] === 5 && s[1] === dare && s[2] === dare && !o.errors.length, [s, o.errors]);
      await o.close();
    }
  },
  async "成績單的網址被直接傳出去、再考一張後按下一頁：寫完看得到最後一題的解答"() {
    const p = await start({}, `${U}#score`);
    await p.until("location.hash === ''");
    await fill(p);
    check("帶 #score 的網址，寫完不會自己跳走", !(await p.ev("!!document.querySelector('.lx-report')")) && (await p.ev("document.querySelectorAll('.lx-told').length")) === 5);
    await hand(p);
    await button(p, "再考一張");
    await p.until("document.querySelectorAll('.lx-ask').length === 5 && !document.querySelector('.lx-stamp') && location.hash === ''");
    await wait(850);
    await p.ev("history.forward()");
    await wait(400);
    await p.until("location.hash === ''");
    await fill(p);
    check("按過下一頁，寫完不會自己跳走", !(await p.ev("!!document.querySelector('.lx-report')")) && (await p.ev("document.querySelectorAll('.lx-told').length")) === 5);
    await hand(p);
    check("再交卷照樣有成績單", await p.ev(CARD));
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "同一張考卷，兩個朋友傳來"() {
    const p = await start({}, `${U}?p=hnfpfrcngm&s=40`);
    await fill(p, [0, 0, 0, 1, 1]);
    await p.ev("location.reload()");
    await wait(300);
    await p.until(LIVE);
    check("同一個連結重新整理會接著寫", (await p.ev("document.querySelectorAll('.lx-stamp').length")) === 5);
    await p.go(`${U}?p=hnfpfrcngm&s=80`);
    await p.until(LIVE);
    check("換一個朋友就是他的分數，而且從頭寫", (await p.ev("document.querySelector('.lx-dare').textContent")).includes("80") && !(await p.ev("document.querySelectorAll('.lx-stamp').length")), await p.ev("document.querySelector('.lx-dare').textContent"));
  },
  async "程式一直載不到：12 秒後請人重新整理，不會一直空白"() {
    await Promise.all([["第一次來", ""], ["朋友連結", "?p=hnfpfrcngm&s=40"]].map(async ([who, q]) => {
      const p = await b.open();
      await p.cdp("Network.setBlockedURLs", { urls: ["*/_next/*.js"] });
      await p.go(U + q);
      await p.until("getComputedStyle(document.querySelector('.lx-late')).display !== 'none'", 16000);
      check(`${who} 看得到重新整理`, (await p.ev("document.querySelector('.lx-late').innerText")).includes("重新整理"));
      await p.cdp("Network.setBlockedURLs", { urls: [] });
      await p.tap("[data-reload]");
      await wait(300);
      await p.until(LIVE, 12000);
      check(`${who} 按下去就好了`, (await p.ev("document.querySelectorAll('.lx-ask').length")) === 5 && !(await p.ev("document.documentElement.classList.contains('lx-slow')")));
      await p.close();
    }));
  },
  async "字放大到 150%、200%：按鈕都在畫面裡，印章不蓋住答案"() {
    await Promise.all([[375, 667, 24], [375, 667, 32], [320, 568, 24], [320, 568, 32]].map(async ([w, h, px]) => {
      const p = await start({ width: w, height: h, scale: 1, before: `document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "${px}px"; });` });
      const tag = `${w} 寬 ${px / 16 * 100}%`;
      const out = "[...document.querySelectorAll('.lx-go, .lx-pick, .lx-stamp, .lx-got b, .lx-name input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > document.documentElement.clientWidth + 1 || r.left < -1 || (e.matches('.lx-pick') ? e.lastElementChild.getBoundingClientRect().width > r.width : e.scrollWidth > e.clientWidth + 2)); }).map((e) => e.className + e.textContent.slice(0, 9))";
      await fill(p, [0, 0, 1, 0, 1]);
      await wait(400);
      check(`${tag} 考卷沒有東西跑出去`, !(await p.ev(out)).length, await p.ev(out));
      const over = await p.ev("[...document.querySelectorAll('.lx-q')].filter((q) => { const s = q.querySelector('.lx-stamp').getBoundingClientRect(); return [...q.querySelectorAll('.lx-pick > span:last-child, .lx-ask')].some((e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].some((r) => Math.min(r.right, s.right) - Math.max(r.left, s.left) > 12 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 12); }); }).length");
      check(`${tag} 印章沒蓋住題目和答案`, over === 0, over);
      await hand(p);
      check(`${tag} 成績單的按鈕都按得到`, !(await p.ev(out)).length, await p.ev(out));
      await p.close();
    }));
  },
  async "各種畫面大小：不左右捲、按鈕夠大、字不被切"() {
    await Promise.all([[320, 568], [360, 640], [375, 600], [430, 932], [667, 375], [844, 390], [768, 1024], [1280, 800]].map(async ([w, h]) => {
      const p = await start({ width: w, height: h, scale: 1 });
      const tag = `${w}×${h}`;
      const small = "[...document.querySelectorAll('.lx button, .lx a, .lx input, .lx summary')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 44 || r.width < 44) && !e.closest('.lx-law ul, p'); }).map((e) => e.textContent.slice(0, 12))";
      check(`${tag} 第一題的 ○ 看得到`, h < 420 || (await p.ev("document.querySelector('[data-pick=\"0:0\"]').getBoundingClientRect().bottom < document.querySelector('.lx-bar').getBoundingClientRect().top")));
      check(`${tag} 考卷不左右捲`, (await p.ev(wide)) <= 0);
      check(`${tag} 按鈕夠大`, !(await p.ev(small)).length, await p.ev(small));
      await fill(p, [1, 0, 1, 0, 1]);
      await p.ev("document.querySelectorAll('details').forEach((d) => { d.open = true; })");
      await wait(700);
      check(`${tag} 改完不左右捲`, (await p.ev(wide)) <= 0);
      const out = await p.ev("[...document.querySelectorAll('.lx-stamp')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth || r.left < 0 || e.scrollWidth > e.clientWidth + 1; }).length");
      check(`${tag} 印章沒出界`, out === 0, out);
      if (SHOTS) await p.shot(path.join(SHOTS, `paper-${w}x${h}.png`), true);
      await hand(p);
      check(`${tag} 成績單不左右捲`, (await p.ev(wide)) <= 0);
      check(`${tag} 成績單按鈕夠大`, !(await p.ev(small)).length, await p.ev(small));
      if (SHOTS) await p.shot(path.join(SHOTS, `score-${w}x${h}.png`));
      if (w === 375) {
        await p.size(667, 375);
        await wait(200);
        check("寫到一半轉橫，成績單還在", (await p.ev(CARD)) && (await p.ev(wide)) <= 0);
      }
      check(`${tag} 沒有程式錯誤`, !p.errors.length, p.errors);
      await p.close();
    }));
  },
  async "名字：空白、超長、表情符號，而且不外傳"() {
    const p = await start();
    for (const [i, name] of ["   ", "王小明的超級無敵長到寫不下的名字真的很長很長", "👨‍👩‍👧‍👦🐱🎉👨‍👩‍👧‍👦🐱🎉👨‍👩‍👧‍👦🐱🎉👨‍👩‍👧‍👦🐱🎉👨‍👩‍👧‍👦", "W".repeat(300), "<img src=x onerror=alert(1)>"].entries()) {
      await p.ev("document.querySelector('.lx-name input').scrollIntoView({ block: 'center', behavior: 'instant' })");
      await p.tap(".lx-name input");
      await p.ev("document.querySelector('.lx-name input').select()");
      await p.cdp("Input.insertText", { text: name });
      await p.key("Enter");
      await wait(60);
      const v = await p.ev("document.querySelector('.lx-name input').value");
      check(`名字收成 12 個字以內：${name.slice(0, 8)}`, [...new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(v)].length <= 12 && v.trim() === v, v);
      if (i === 0) await fill(p);
      if (i === 0) await hand(p);
      else {
        await wait(700);
        await p.until(CARD);
        if (SHOTS) fs.writeFileSync(path.join(SHOTS, `card-name-${i}.png`), Buffer.from((await p.ev("document.querySelector('.lx-card img').src")).split(",")[1], "base64"));
      }
    }
    const sent = p.requests.filter((u) => /^https?:/.test(u) && /王小明|WWWW|onerror/.test(decodeURIComponent(u)));
    check("名字沒有送到任何網址", !sent.length, sent);
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "慢網路：網頁還沒載完就按，答案不會不見"() {
    const p = await b.open();
    await p.cdp("Network.setCacheDisabled", { cacheDisabled: true });
    await p.cdp("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 90000 });
    await p.cdp("Page.navigate", { url: U });
    await p.until("performance.getEntriesByName('first-contentful-paint').length", 20000);
    const seen = await p.ev("performance.getEntriesByName('first-contentful-paint')[0].startTime");
    check("慢網路 8 秒內看到題目", seen < 8000, seen);
    await p.until(LIVE, 20000);
    await p.tap('[data-pick="0:0"]');
    await p.until("document.querySelector('.lx-stamp')");
    // 程式還沒來就先打名字；儲存空間被擋時先按的答案也要留住
    for (const before of [undefined, "for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('no', 'SecurityError'); } });"]) {
      const n = await b.open({ late: true, before });
      n.cdp("Page.navigate", { url: U });
      await n.until("document.querySelector('.lx-html .lx-name input') && performance.getEntriesByName('first-contentful-paint').length");
      await n.tap(".lx-name input");
      await n.cdp("Input.insertText", { text: "阿明" });
      await n.tap('[data-pick="0:0"]');
      check("打字和按的時候程式還沒載好", await n.ev("!!document.querySelector('.lx-html')"));
      n.release();
      await n.until(LIVE, 15000);
      await wait(300);
      check(`先打的名字、先按的答案都還在${before ? "（儲存空間被擋）" : ""}`, (await n.ev("document.querySelector('.lx-name input').value")) === "阿明" && (await n.ev("document.querySelectorAll('.lx-stamp').length")) === 1, await n.ev("document.querySelector('.lx-name input').value"));
      check("沒有程式錯誤", !n.errors.length, n.errors);
    }
    // 題目看得到、程式還沒來的那一段：把程式檔擋住，按完才放行
    for (const [url, picks, want] of [[U, ["0:0", "1:1", "0:1"], ["0:0", "1:1"]], [`${U}?p=hnfpfrcngm`, ["0:0"], []]]) {
      const q = await b.open({ late: true });
      q.cdp("Page.navigate", { url });
      await q.until("document.querySelector('.lx-html [data-pick=\"0:0\"]') && performance.getEntriesByName('first-contentful-paint').length");
      for (const x of picks) await q.tap(`[data-pick="${x}"]`);
      check("按的時候程式還沒載好", await q.ev("!!document.querySelector('.lx-html')"));
      q.release();
      await q.until(LIVE, 15000);
      await wait(300);
      const mine = await q.ev("[...document.querySelectorAll('.lx-mine')].map((e) => e.dataset.pick)");
      check(`載好後補蓋章，換卷時不亂補 ${url.slice(-12)}`, JSON.stringify(mine) === JSON.stringify(want), mine);
      check("沒有程式錯誤", !q.errors.length, q.errors);
    }
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "斷網：開著的考卷照樣寫完、畫出成績單、換一張"() {
    const p = await start({ before: "Object.defineProperty(navigator, 'share', { value: undefined })" });
    await p.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await fill(p, [0, 0, 0, 0, 0]);
    await hand(p);
    await button(p, "再考一張");
    await p.until("document.querySelectorAll('.lx-ask').length === 5 && !document.querySelector('.lx-stamp')");
    await wait(850);
    await fill(p);
    await hand(p);
    check("斷網也有成績單", await p.ev("document.querySelector('.lx-card img').naturalWidth === 1080"));
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "只用鍵盤"() {
    const p = await start({ width: 1280, height: 800, scale: 1, touch: false });
    const where = "(() => { const e = document.activeElement; return e.dataset.pick ?? e.className + '|' + e.textContent.slice(0, 8); })()";
    const to = async (want) => { for (let i = 0; i < 60; i += 1) { if ((await p.ev(where)).includes(want)) return true; await p.key("Tab"); } return false; };
    let ok = true;
    for (let i = 0; i < 5; i += 1) {
      ok &&= await to(`${i}:1`);
      await p.key(i % 2 ? "Enter" : " ");
      ok &&= await p.until(`document.querySelectorAll('.lx-told').length === ${i + 1}`).then(() => true, () => false);
      await wait(820);
    }
    check("Tab、Enter、空白鍵寫得完", ok);
    check("看得到焦點框", await to("看條文") && (await p.ev("getComputedStyle(document.activeElement).outlineStyle")) === "solid");
    ok = await to("交卷");
    await p.key("Enter");
    await p.until(CARD);
    check("鍵盤交卷，焦點到成績單標題", ok && (await p.ev("document.activeElement.tagName")) === "H1");
    await wait(850);
    await to("再考一張");
    await p.key("Enter");
    await p.until("!document.querySelector('.lx-stamp') && document.querySelector('.lx-ask')");
    await wait(200);
    check("換新考卷，焦點回到標題", (await p.ev("document.activeElement.tagName")) === "H1", await p.ev(where));
  },
  async "儲存空間被擋、減少動態"() {
    const p = await b.open({ before: "for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('no', 'SecurityError'); } });" });
    await p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await p.go(U);
    await p.until(LIVE);
    await fill(p);
    check("減少動態時沒有動畫", (await p.ev("document.getAnimations().length")) === 0);
    await hand(p);
    check("擋了儲存空間也能玩完", (await p.ev("document.querySelector('h1').textContent")).includes("100 分"));
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "LINE 內建瀏覽器（只模擬尺寸、名稱和被擋的功能）"() {
    await Promise.all([["iOS", LINE_IOS], ["Android", LINE_ANDROID]].map(async ([os, ua]) => {
      const p = await start({ width: 375, height: 600, ua, before: "Object.defineProperty(navigator, 'share', { value: undefined }); Object.defineProperty(navigator, 'canShare', { value: undefined }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }); document.execCommand = (c) => { window.copied = document.activeElement.value; return true; };" });
      await fill(p);
      await hand(p);
      await button(p, "把成績單丟進群組");
      await p.until("document.querySelector('.lx-note').textContent.includes('複製好了')");
      const t = await p.ev("window.copied");
      check(`${os} 不能分享時改成複製，連結是同一張`, /我考 100 分[\s\S]*life-exam\?p=[a-z]{10}&s=100/.test(t), t);
      await button(p, "存成績單");
      await p.until("document.querySelector('.lx-note').textContent.includes('截圖')");
      check(`${os} 不能下載就請人長按或截圖，不說存好了`, !/存好了|開始下載/.test(await p.ev("document.querySelector('.lx-note').textContent")));
      check(`${os} LINE 按鈕帶著考卷連結`, decodeURIComponent(await p.ev("document.querySelector('a[href^=\"https://line.me/R/share\"]').href")).includes("&s=100"));
      check(`${os} 成績單可以長按存`, await p.ev("document.querySelector('.lx-card img').src.startsWith('data:image/png')"));
      check(`${os} 沒有程式錯誤`, !p.errors.length, p.errors);
    }));
  },
  async "分享面板：帶圖；取消就安靜；失敗改複製"() {
    const p = await start({ before: "window.sent = []; navigator.canShare = () => true; navigator.share = (d) => { window.sent.push([d.files?.[0]?.type, d.files?.[0]?.size > 20000, d.text]); return window.mode ? Promise.reject(new DOMException('x', window.mode)) : Promise.resolve(); };" });
    await fill(p);
    await hand(p);
    await button(p, "把成績單丟進群組");
    const s = await p.ev("window.sent[0]");
    check("分享帶圖和連結", s[0] === "image/png" && s[1] && s[2].includes("?p="), s);
    await p.ev("window.mode = 'AbortError'");
    await p.tap("#pick-me");
    await wait(80);
    check("取消不囉嗦", (await p.ev("document.querySelector('.lx-note').textContent")) === "");
    await p.ev("window.mode = 'NotAllowedError'");
    await p.tap("#pick-me");
    await p.until("document.querySelector('.lx-note').textContent");
    check("失敗改成複製或給網址", /複製好了|長按選取/.test(await p.ev("document.querySelector('.lx-note').textContent")));
  },
  async "從免費工具站內換頁進來，再退回去"() {
    const p = await b.open();
    await p.go(`${BASE}/tools`);
    await p.until("window.next?.router?.push");
    await wait(400);
    await p.ev("window.stay = 1; window.next.router.push('/life-exam')");
    await p.until(LIVE);
    check("沒有整頁重載", (await p.ev("window.stay")) === 1);
    await fill(p);
    await hand(p);
    check("站內進來也拿得到成績單", (await p.ev("document.querySelector('h1').textContent")).includes("100 分"));
    await button(p, "再考一張");
    await p.until("document.querySelector('.lx-ask') && location.hash === ''");
    await wait(200);
    await p.tap(".lx-back");
    await p.until("location.pathname === '/tools'");
    check("左上角回得去免費工具", true);
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "等章的那一拍：先寫好、暗下來、章落下才批改"() {
    const p = await start({ before: "window.shook = 0; const a = Element.prototype.animate; Element.prototype.animate = function (...x) { if (this.className === 'lx-desk') window.shook += 1; return a.apply(this, x); };" });
    const face = "[...document.querySelectorAll('.lx-mine')].map((e) => e.dataset.pick).join() + '|' + document.querySelectorAll('.lx-told').length + '|' + document.querySelectorAll('.lx-slots .lx-mark').length + '|' + !!document.querySelector('.lx-hush .lx-held .lx-stamper')";
    // 在網頁裡量：按下去到批改出來隔多久，這段時間按別題有沒有用
    const r = await p.ev(`new Promise((ok) => { const t = performance.now(); document.querySelector('[data-pick="0:1"]').click(); setTimeout(() => { const early = ${face}; document.querySelector('[data-pick="1:0"]').click(); document.querySelector('[data-pick="0:0"]').click(); const go = () => (document.querySelector('.lx-told') ? ok([early, performance.now() - t, ${face}]) : requestAnimationFrame(go)); go(); }, 300); })`);
    check("章還沒落下，只看得到自己選的", r[0] === "0:1|0|0|true", r[0]);
    check("停一拍再蓋", r[1] >= 950 && r[1] < 1700, r[1]);
    check("等章的時候按別題、改答案都不算", r[2] === "0:1|1|1|false", r[2]);
    check("章落下，桌面會震一次", (await p.ev("window.shook")) === 1, await p.ev("window.shook"));
    await p.until("!document.querySelector('.lx-bit')", 6000);
    // 捲動停下來之前按了不算，停了馬上能按
    const free = await p.ev("new Promise((ok) => { document.querySelector('[data-pick=\"2:0\"]').click(); let y = scrollY; const wait = () => { if (document.querySelectorAll('.lx-told').length < 2) return requestAnimationFrame(wait); const t = performance.now(); let end = 0; const watch = () => { if (scrollY !== y) { y = scrollY; end = performance.now() - t; } if (performance.now() - t < 1500) requestAnimationFrame(watch); else ok(end); }; watch(); }; wait(); })");
    check("章落下後有捲，0.75 秒內捲完", free > 0 && free < 750, free);
    await p.until("!document.querySelector('.lx-bit')", 6000);
    check("飛出來的東西會自己收乾淨", !(await p.ev("document.querySelectorAll('.lx-bit').length")));
    await wait(200);
    // 等章的時候離開，回來不會壞
    await p.ev("document.querySelector('[data-pick=\"1:0\"]').click(); setTimeout(() => location.reload(), 200)");
    await wait(300);
    await wait(300);
    await p.until(LIVE);
    await wait(1200);
    check("等章時重新整理，那題重寫就好", (await p.ev("document.querySelectorAll('.lx-stamp').length")) === 2 && (await p.ev("document.querySelectorAll('.lx-ask').length")) === 5);
    await p.ev("document.querySelector('[data-pick=\"1:0\"]').click()");
    await settle(p);
    check("回來接著寫", (await p.ev("document.querySelectorAll('.lx-stamp').length")) === 3);
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "遊戲罰款：每張考卷答錯的加起來，跟成績單同一個數字"() {
    const said = (t) => Number(t.replace(/[^\d]/g, ""));
    const seen = "document.querySelector('.lx-meter b').textContent";
    // 三張考卷把有罰則的和罰別人的都碰到：第一張、演唱會票那張、鳴喇叭那張
    await Promise.all(["", "?p=ccsrvpbtcd", "?p=hnfpfrcngm"].map(async (q) => {
      const p = await start({}, U + q);
      const list = (await p.ev(asks)).map((t) => BANK.find((x) => x.q === t));
      let sum = 0;
      let run = 0;
      // 在網頁裡一格一格記，電腦忙、問得慢的時候也不會漏看
      await p.ev(`window.steps = []; (function go() { const t = document.querySelector('.lx-meter b')?.textContent; if (t && window.steps.at(-1) !== t) window.steps.push(t); requestAnimationFrame(go); })()`);
      for (const [i, x] of list.entries()) {
        const right = i === 1;
        await p.ev("window.steps.length = 0");
        await p.tap(`[data-pick="${i}:${right ? x.answer : (x.answer + 1) % (x.options?.length ?? 2)}"]`);
        await p.until(`document.querySelectorAll('.lx-told').length === ${i + 1}`);
        const cost = right ? 0 : (x.loss ?? 0);
        const from = sum;
        sum += cost;
        run = right ? 1 : i === 2 ? 1 : run + 1;
        const told = await p.ev(`document.querySelectorAll('.lx-q')[${i}].querySelector('.lx-told').innerText`);
        check(`${x.id} 答錯才講罰款，金額對`, right ? !told.includes("遊戲罰款") : cost ? told.includes(`＋${cost.toLocaleString("en-US")} 元`) && told.includes("不是真的罰單") : told.includes("遊戲罰款不變"), told.slice(0, 60));
        check(`${x.id} 連錯幾題寫得對`, right || run < 2 ? !/連[對錯] \d/.test(told) : told.includes(`連錯 ${run} 題`), told.slice(0, 60));
        await p.until(`${seen} === "${sum.toLocaleString("en-US")}"`, 4000);
        if (cost >= 5000) {
          const steps = (await p.ev("window.steps")).map(said);
          check(`${x.id} 罰款是一路往上跳`, steps.every((v, k) => v >= (steps[k - 1] ?? from) && v <= sum) && steps.length >= 4, steps);
        }
        check(`${x.id} 跳到對的數字，唸出來也一樣`, (await p.ev("document.querySelector('.lx-meter .lx-sr').textContent")) === `遊戲罰款 ${sum.toLocaleString("en-US")} 元`);
        await settle(p);
      }
      await hand(p);
      const alt = await p.ev("document.querySelector('.lx-card img').alt");
      check(`成績單跟罰款那格同一個數字 ${q}`, sum ? alt.includes(`${sum.toLocaleString("en-US")} 元`) : !alt.includes("元"), [sum, alt]);
      check("成績單下面說明這是遊戲的算法", !sum || (await p.ev("document.querySelector('.lx-after').innerText")).includes("不會有人來收"));
      check("沒有程式錯誤", !p.errors.length, p.errors);
    }));
  },
  async "連對：越多題誇得越大，罰款不動"() {
    const p = await start();
    await fill(p);
    const t = await p.ev("[...document.querySelectorAll('.lx-told')].map((e) => e.innerText.match(/連對 \\d 題，[^！]+/)?.[0] ?? '')");
    check("連對的話", JSON.stringify(t) === JSON.stringify(["", "連對 2 題，甲", "連對 3 題，甲上", "連對 4 題，甲上上", "連對 5 題，甲上加蘋果"]), t);
    check("全對就是 0 元", (await p.ev("document.querySelector('.lx-meter b').textContent")) === "0");
    await p.ev("location.reload()");
    await wait(300);
    await p.until(LIVE);
    check("重新整理不會重演一次", !(await p.ev("document.querySelectorAll('.lx-bit, .lx-just').length")));
  },
  async "關閉動態效果：不震、不飛、不跳數字，只等半拍"() {
    const p = await b.open({ before: "window.buzzed = 0; navigator.vibrate = () => { window.buzzed += 1; return true; }; window.moved = 0; const a = Element.prototype.animate; Element.prototype.animate = function (...x) { window.moved += 1; return a.apply(this, x); };" });
    await p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await p.go(U);
    await p.until(LIVE);
    const r = await p.ev("new Promise((ok) => { const t = performance.now(); const a = []; document.querySelector('[data-pick=\"0:1\"]').click(); const go = () => { a.push(document.getAnimations().length + document.querySelectorAll('.lx-bit').length); if (document.querySelector('.lx-told')) ok([performance.now() - t, Math.max(...a), document.querySelector('.lx-meter b').textContent]); else requestAnimationFrame(go); }; go(); })");
    check("只等半拍", r[0] < 900, r[0]);
    check("等章時沒有東西在動", r[1] === 0, r[1]);
    check("罰款直接到位", r[2] === "1,500", r[2]);
    await wait(700);
    await p.tap('[data-pick="1:0"]');
    await wait(200);
    check("用文字說正在批改", (await p.ev("document.querySelector('.lx-held .lx-pad').innerText")).includes("批改中") && (await p.ev("getComputedStyle(document.querySelector('.lx-stamper')).display")) === "none");
    await settle(p);
    for (const i of [2, 3, 4]) { await p.tap(`[data-pick="${i}:1"]`); await p.until(`document.querySelectorAll('.lx-told').length === ${i + 1}`); await settle(p); }
    await hand(p);
    check("整場沒有震動、沒有飛的東西", (await p.ev("window.moved + window.buzzed + document.querySelectorAll('.lx-bit').length")) === 0, await p.ev("[window.moved, window.buzzed]"));
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "聲音：動手才出聲、看得到的開關、記住選擇、切走就停、載不到照玩"() {
    const ears = "window.ctxs = []; window.played = 0; const A = window.AudioContext; window.AudioContext = class extends A { constructor(o) { super(o); window.ctxs.push(this); } }; const s = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...x) { window.played += 1; (window.heard ??= []).push([this.buffer.duration, performance.now()]); return s.apply(this, x); }; window.hide = (v) => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };";
    const p = await start({ before: ears });
    await wait(1200);
    await p.ev("scrollTo(0, 300)");
    check("還沒動手，連聲音程式都沒開", (await p.ev("window.ctxs.length + window.played")) === 0);
    const box = await p.ev("(() => { const r = document.querySelector('.lx-sound').getBoundingClientRect(); return [r.width, r.height, r.top > 0 && r.bottom <= innerHeight]; })()");
    check("聲音開關一直看得到，手指按得到", box[0] >= 44 && box[1] >= 44 && box[2], box);
    await p.tap('[data-pick="0:1"]');
    await p.until("window.ctxs[0]?.state === 'running' && window.played > 0");
    check("寫下第一題才有聲音", (await p.ev("window.ctxs.length")) === 1);
    await settle(p);
    await p.until("document.querySelector('.lx-meter b').textContent === '1,500'");
    const ticks = await p.ev("window.heard.filter(([d]) => d < 0.13).length");
    check("罰款往上跳的時候有一格一格的聲音", ticks >= 5, ticks);
    // 章聲要跟畫面同一刻：在網頁裡量批改出來和蓋章聲差多久
    const gap = await p.ev("new Promise((ok) => { const n = window.heard.length; document.querySelector('[data-pick=\"4:0\"]').click(); const go = () => { if (document.querySelectorAll('.lx-told').length < 2) return requestAnimationFrame(go); const t = performance.now(); setTimeout(() => ok(Math.abs((window.heard.slice(n).find(([d]) => d > 0.7 && d < 1.1)?.[1] ?? 1e9) - t)), 100); }; go(); })");
    check("砰的聲音跟章落下同時", gap < 90, gap);
    await settle(p);
    await p.ev("window.hide('hidden')");
    await p.until("window.ctxs[0].state === 'suspended'");
    check("切到背景就停", true);
    await p.ev("window.hide('visible')");
    await p.until("window.ctxs[0].state === 'running'");
    check("回來接著響", true);
    await p.tap(".lx-sound");
    await p.until("window.ctxs[0].state === 'suspended'");
    const n = await p.ev("window.played");
    await p.tap('[data-pick="1:0"]');
    await settle(p);
    check("關掉就真的沒聲音，照樣批改", (await p.ev("window.played")) === n && (await p.ev("document.querySelectorAll('.lx-told').length")) === 3);
    await p.ev("location.reload()");
    await wait(300);
    await p.until(LIVE);
    // 瀏覽器會把畫面捲回剛才的位置，捲好再按
    await wait(900);
    check("記得上次關掉了", (await p.ev("document.querySelector('.lx-sound').getAttribute('aria-pressed')")) === "false");
    const asked = p.requests.filter((u) => u.includes("/sounds/")).length;
    await p.tap('[data-pick="2:0"]');
    await settle(p);
    check("關掉的人不下載聲音", p.requests.filter((u) => u.includes("/sounds/")).length === asked && (await p.ev("window.ctxs.length")) === 0);
    await p.tap(".lx-sound");
    await p.until("window.ctxs[0]?.state === 'running'");
    check("打開就有", (await p.ev("document.querySelector('.lx-sound').getAttribute('aria-pressed')")) === "true");
    await p.tap('[data-pick="3:0"]');
    await p.until("document.querySelectorAll('.lx-told').length === 5");
    await settle(p);
    await hand(p);
    const heard = await p.ev("window.heard.map(([d]) => d)");
    check("交卷會打鐘", heard.some((d) => d > 0.7 && d < 1.1) && heard.some((d) => d > 2 && d < 3.5), heard.map((d) => +d.toFixed(2)));
    check("成績單上也有開關", await p.ev("!!document.querySelector('.lx-report .lx-sound')"));
    check("沒有程式錯誤", !p.errors.length, p.errors);
    await Promise.all([["聲音檔載不到", "", true], ["瀏覽器沒有聲音功能", "delete window.AudioContext; delete window.webkitAudioContext;", false], ["瀏覽器不准出聲", "AudioContext.prototype.resume = () => Promise.reject(new Error('no'));", false]].map(async ([why, before, block]) => {
      const o = await b.open({ before });
      if (block) await o.cdp("Network.setBlockedURLs", { urls: ["*/sounds/*"] });
      await o.go(U);
      await o.until(LIVE);
      await fill(o);
      await hand(o);
      check(`${why}，照樣考完`, (await o.ev("document.querySelector('h1').textContent")).includes("100 分") && !o.errors.length, o.errors);
      await o.close();
    }));
  },
  async "聲音：連點不疊音，三款遊戲記同一個靜音，離開就停"() {
    const ears = "window.ctxs = []; window.heard = []; window.loops = new Set(); const A = window.AudioContext; window.AudioContext = class extends A { constructor(o) { super(o); window.ctxs.push(this); } }; const P = AudioBufferSourceNode.prototype; const s = P.start, e = P.stop; P.start = function (...x) { window.heard.push(this.buffer.duration); if (this.loop) window.loops.add(this); return s.apply(this, x); }; P.stop = function (...x) { window.loops.delete(this); return e.apply(this, x); };";
    const p = await start({ before: ears });
    const [x, y] = await p.at('[data-pick="0:1"]');
    for (let i = 0; i < 12; i += 1) await p.tapAt(x, y);
    await settle(p);
    await p.until("window.loops.size === 3");
    const n = await p.ev("[window.ctxs.length, window.heard.filter((d) => d > 0.7 && d < 1.1).length, window.heard.filter((d) => d > 0.13 && d < 0.2).length]");
    check("狂點同一題：下筆最多一聲、蓋章只有一聲", n[0] === 1 && n[1] === 1 && n[2] <= 1, n);
    for (let i = 0; i < 8; i += 1) await p.tap(".lx-sound");
    await p.until("window.ctxs[0].state === 'running'");
    check("狂點聲音鈕：音樂還是同一份，沒有疊起來", (await p.ev("window.loops.size")) === 3 && (await p.ev("window.ctxs.length")) === 1, await p.ev("window.loops.size"));
    for (const i of [1, 2, 3, 4]) { await p.tap(`[data-pick="${i}:0"]`); await p.until(`document.querySelectorAll('.lx-told').length === ${i + 1}`); await settle(p); }
    await p.mash(".lx-bar .lx-go-red", 3);
    await p.until(CARD);
    await wait(900);
    check("交卷後音樂停，鐘只打一次", (await p.ev("window.loops.size")) === 0 && (await p.ev("window.heard.filter((d) => d > 2.4 && d < 3).length")) === 1, await p.ev("window.heard.filter((d) => d > 2.4 && d < 3).length"));
    await button(p, "再考一張");
    await p.until("document.querySelectorAll('.lx-ask').length === 5 && !document.querySelector('.lx-stamp') && location.hash === ''");
    await p.until("window.loops.size === 3");
    await wait(850);
    check("再考一張，音樂重新來一份", (await p.ev("window.loops.size")) === 3);
    await p.tap(".lx-back");
    await p.until("location.pathname === '/tools'");
    await p.until("window.loops.size === 0 && window.ctxs[0].state === 'closed'");
    await p.ev("history.back()");
    await p.until(LIVE);
    await wait(900);
    await p.tap('[data-pick="0:0"]');
    await p.until("window.ctxs.length === 2 && window.ctxs[1].state === 'running' && window.loops.size === 3");
    check("離開考卷頁就停，回來寫下去才又有聲音", true);
    check("沒有程式錯誤", !p.errors.length, p.errors);
    const o = await start({ before: `localStorage.setItem("judy-games:sound:v1", JSON.stringify({ muted: true, volume: 0.45 }));${ears}` });
    await o.tap('[data-pick="0:0"]');
    await settle(o);
    check("在別款遊戲關過聲音，這裡也是關的", (await o.ev("document.querySelector('.lx-sound').getAttribute('aria-pressed')")) === "false" && (await o.ev("window.ctxs.length")) === 0);
  },
  async "答錯的考卷重新整理、成績單走回來：不重演"() {
    const p = await start();
    await fill(p, [1, 0, 1, 0, 1]);
    await p.until("document.querySelector('.lx-meter b').textContent === '45,100'");
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.sums = new Set(); (function go() { const b = document.querySelector('.lx-meter b'); if (b && !document.querySelector('.lx-html')) window.sums.add(b.textContent); requestAnimationFrame(go); })();" });
    await p.ev("location.reload()");
    await wait(300);
    await p.until(LIVE);
    await wait(900);
    check("重新整理，罰款直接是原來的數字，不從 0 再跳一次", (await p.ev("[...window.sums].join()")) === "45,100", await p.ev("[...window.sums].slice(0, 6)"));
    await p.tap(".lx-bar .lx-go-red");
    await p.until("document.querySelector('.lx-bit')");
    check("交卷那一下會演", true);
    await p.until(`${CARD} && !document.querySelector('.lx-bit')`);
    await p.ev("history.back()");
    await p.until("document.querySelectorAll('.lx-stamp').length === 5");
    check("回去看考卷，章不會再蓋一次", !(await p.ev("document.querySelectorAll('.lx-just, .lx-stamper').length")));
    await p.ev("history.forward()");
    await p.until("document.querySelector('.lx-report')");
    const bits = await p.ev("new Promise((ok) => { let n = 0; const t = performance.now(); const go = () => { n = Math.max(n, document.querySelectorAll('.lx-bit').length); performance.now() - t < 900 ? requestAnimationFrame(go) : ok(n); }; go(); })");
    check("下一頁走回成績單，錢不會再飛一次", bits === 0 && !(await p.ev("!!document.querySelector('.lx-fresh')")), bits);
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "等不及一直按：最後一題的解答還看得到"() {
    const p = await start();
    const list = await p.ev(asks);
    for (let i = 0; i < 4; i += 1) { await p.tap(`[data-pick="${i}:0"]`); await p.until(`document.querySelectorAll('.lx-told').length === ${i + 1}`); await wait(820); }
    await p.tap(`[data-pick="4:${BANK.find((q) => q.q === list[4]).answer}"]`);
    // 等章的時候按鈕還寫「下一題」，一路按到章落下之後
    const [x, y] = await p.ev("(() => { const r = document.querySelector('.lx-bar .lx-go').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
    for (let i = 0; i < 14; i += 1) { await p.tapAt(x, y); await wait(130); }
    await wait(300);
    await wait(200);
    check("章一落下不會順手交卷", (await p.ev("location.hash")) === "" && (await p.ev("document.querySelectorAll('.lx-told').length")) === 5);
    await wait(500);
    await p.tap(".lx-bar .lx-go-red");
    await p.until(CARD);
    check("停下來再按，一次就交卷", (await p.ev("location.hash")) === "#score");
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "等章的時候去做別的事：打名字、切走再回來、馬上按下一題"() {
    const p = await start();
    await p.tap('[data-pick="0:1"]');
    await wait(150);
    await p.tap(".lx-name input");
    const y = await p.ev("scrollY");
    // 一個鍵一個鍵打：字只會進到現在有游標的那一格
    for (const c of "judyx") { await p.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: c, text: c }); await p.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: c }); await wait(330); }
    check("章落下，打到一半的名字不會斷掉", (await p.ev("document.querySelectorAll('.lx-told').length + document.querySelector('.lx-name input').value")) === "1judyx", await p.ev("document.querySelector('.lx-name input').value"));
    check("章落下，畫面不會從名字那裡跑掉", (await p.ev("scrollY")) === y);
    await p.ev("document.activeElement.blur()");
    // 手機卡住或從別的 App 回來：章晚了才落下，落下後畫面在動，這時候的點擊不算
    const late = await p.ev("new Promise((ok) => { document.querySelector('[data-pick=\"1:0\"]').click(); setTimeout(() => { const t = performance.now(); while (performance.now() - t < 1500); const go = () => { if (document.querySelectorAll('.lx-told').length < 2) return setTimeout(go, 4); let n = 0; const more = setInterval(() => { document.querySelector('[data-pick=\"2:0\"]').click(); if (++n === 8) { clearInterval(more); ok(document.querySelectorAll('.lx-mine').length); } }, 60); }; go(); }, 500); })");
    check("章晚到，畫面還在動的時候按別題不算", late === 2, late);
    await wait(900);
    const next = await p.ev("new Promise((ok) => { document.querySelector('[data-pick=\"2:0\"]').click(); const go = () => { if (document.querySelectorAll('.lx-told').length < 3) return requestAnimationFrame(go); setTimeout(() => { document.querySelector('.lx-bar .lx-go').click(); setTimeout(() => ok([document.activeElement.id, Math.round(document.getElementById('lx-q4').getBoundingClientRect().top)]), 1500); }, 20); }; go(); })");
    check("章剛落下就按下一題，真的到下一題", next[0] === "lx-q4" && next[1] > 60 && next[1] < 130, next);
    check("沒有程式錯誤", !p.errors.length, p.errors);
  },
  async "底下那條：罰款五位數也只佔一行，字放大才換行"() {
    await Promise.all([[320, 568], [360, 640], [375, 667], [390, 664], [430, 932]].map(async ([width, height]) => {
      const p = await start({ width, height }, `${U}?p=srccjkdrtb`);
      const list = (await p.ev(asks)).map((t) => BANK.find((x) => x.q === t));
      await fill(p, list.map((q) => (q.answer + 1) % (q.options?.length ?? 2)));
      await p.until("document.querySelector('.lx-meter b').textContent === '87,500'");
      const r = await p.ev("(() => { const at = (s) => document.querySelector(s).getBoundingClientRect(); const [t, s, g] = [at('.lx-tally'), at('.lx-sound'), at('.lx-bar .lx-go')]; return [at('.lx-bar').height, t.right <= s.left, s.right <= g.left, g.right <= innerWidth, g.top < t.bottom && s.top < t.bottom]; })()");
      check(`${width} 寬，罰款、聲音、交卷排成一行，不重疊`, r[0] < 80 && r.slice(1).every(Boolean), r);
      await p.ev("document.documentElement.style.fontSize = '32px'");
      await wait(150);
      const big = await p.ev("(() => { const g = document.querySelector('.lx-bar .lx-go').getBoundingClientRect(); return [innerWidth - g.right, g.left >= 0]; })()");
      check(`${width} 寬，字放大 200% 換行後，交卷還是在右手邊`, big[0] >= 0 && big[0] < 24 && big[1], big);
      await p.close();
    }));
  },
  async "錯的題目都罰不到自己：一題說「這題」，好幾題才說「這幾題」"() {
    // 開車門、六歲小孩遛狗，這兩題罰的都是別人
    await Promise.all([[[3], "還好，錯的這題罰不到自己"], [[3, 4], "還好，錯的這幾題都罰不到自己"]].map(async ([miss, line]) => {
      const p = await start({}, `${U}?p=mwbdsrcdkd`);
      const list = (await p.ev(asks)).map((t) => BANK.find((x) => x.q === t));
      await fill(p, list.map((q, i) => (miss.includes(i) ? (q.answer + 1) % q.options.length : q.answer)));
      await hand(p);
      const alt = await p.ev("document.querySelector('.lx-card img').alt");
      check(line, alt.includes(`${line}。`), alt);
      await p.close();
    }));
  },
  async "短片：有對應片才給片，沒有就老實說"() {
    const p = await start();
    await fill(p);
    check("口香糖那題有短片", (await p.ev("[...document.querySelectorAll('.lx-q .lx-video')].map((a) => a.href)")).join() === "https://youtube.com/shorts/H8XgpkXHsGY");
    await hand(p);
    check("成績單下面也有", (await p.ev("document.querySelectorAll('.lx-after .lx-video').length")) === 1);
    const o = await start({}, `${U}?p=hnfpfrcncr`);
    await fill(o);
    await hand(o);
    check("沒有對應片就直說", (await o.ev("document.querySelector('.lx-after').textContent")).includes("沒有對應短片") && !(await o.ev("document.querySelectorAll('.lx-video').length")));
  },
};

if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const t0 = Date.now();
const names = Object.keys(cases).filter((n) => n.includes(arg("--only", "")));
let k = 0;
await Promise.all(Array.from({ length: CREW }, async () => {
  while (k < names.length) {
    const name = names[k++];
    const t = Date.now();
    await cases[name]().catch((e) => bad.push(`${name}：${e.message}`));
    console.log(`${((Date.now() - t) / 1000).toFixed(0).padStart(3)} 秒　${name}`);
  }
}));
await Promise.all(DESKS.map((d) => d.close()));
console.log(`\n${good} 項通過，${bad.length} 項沒過，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
if (bad.length) console.log(bad.map((x) => `✗ ${x}`).join("\n"));
process.exit(bad.length ? 1 : 0);
