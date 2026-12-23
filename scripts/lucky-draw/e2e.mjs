// 轉桌抽獎的瀏覽器實測。先 npm run build，再跑：node scripts/lucky-draw/e2e.mjs
// 預覽（4367）沒開會自己開、跑完自己關。這是電腦上的模擬，不能代替實機。
// 只跑幾項：--only=重整　分兩半同時跑：--shard=1/2 和 --shard=2/2
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import "./load-ts.mjs";
import { launch, ok, same, sleep, until } from "./browser.mjs";
import { serve } from "./serve.mjs";

const P = await import("../../app/lucky-draw/party.ts");
const R = await import("../../app/lucky-draw/roster.ts");
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const ONLY = arg("only");
const [SHARD, OF] = (arg("shard") ?? "1/1").split("/").map(Number);

const srv = await serve();
const URL0 = `${srv.base}/lucky-draw`;
const web = await launch();

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.8.0";
const NAMES = "王小明 陳怡君 林志豪 張雅婷 李俊賢 黃淑芬 吳承恩 劉佳玲 蔡宗翰 楊雅筑 許家豪 鄭宜庭 謝孟哲 洪詩涵 郭建宏 邱郁雯 曾柏翰 廖婉婷 賴冠宇 徐嘉慧 周子軒 葉佩珊 蘇品妤 莊凱文".split(" ");
/** 直接放好一場，跳過貼名單 */
const make = (people, prizes, title = "測試尾牙") => P.createParty(title, R.parseRoster(people).people, R.parsePrizes(prizes));
const KEY = { party: "lucky-draw:party:v1", setup: "lucky-draw:setup:v1", games: "lucky-draw:games:v1" };
const setup = (pace = "quick", more = {}) => ({ v: 1, title: "", roster: "", prizes: "", nameCol: null, tagCol: null, pace, ...more });
/** 只在第一次載入時放，重新整理不會蓋掉 */
const seed = (party, pace = "quick") => `if(!sessionStorage.__seed){sessionStorage.__seed=1;localStorage.setItem('${KEY.setup}',${JSON.stringify(JSON.stringify(setup(pace)))});${party ? `localStorage.setItem('${KEY.party}',${JSON.stringify(JSON.stringify(party))});` : ""}}`;

/** 台上的操作。page 是一個分頁 */
function stageOf(page) {
  const phase = () => page.ev("document.querySelector('.ld-stage')?.dataset.phase");
  const state = async () => JSON.parse((await page.ev(`localStorage.getItem('${KEY.party}')`)) ?? "null");
  const till = (p, ms = 15000) => until(async () => (await phase()) === p, `進到 ${p}`, ms);
  /** 對帳：同一人沒有中兩次、名額沒有超發、人數加得起來 */
  const books = async (what) => {
    const p = await state();
    same(P.audit(p), [], `${what}：帳對不起來`);
    return p;
  };
  const board = () => page.ev("[...document.querySelectorAll('.ld-many li > span, .ld-name')].map(e=>(e.childNodes[0].nodeType===3?e.childNodes[0].textContent:e.textContent).replace(/\\s/g,''))");
  const tally = () => page.ev("[...document.querySelectorAll('.ld-tally b')].map(b=>Number(b.textContent))");
  const press = async (k = " ") => {
    await sleep(760);
    await page.key(k);
  };
  /** 用空白鍵抽一次到揭曉 */
  const once = async () => {
    await till("idle");
    await press();
    await till("won");
  };
  const next = async () => {
    await sleep(1350);
    await page.key(" ");
    await till("idle");
  };
  const ready = () => until(() => page.ev("!!document.querySelector('.ld-stage[data-phase]') && document.fonts.status==='loaded'"), "台上");
  return { phase, state, till, books, board, tally, press, once, next, ready };
}
async function onStage(party, opt = {}) {
  const page = await web.open({ url: `${URL0}#draw`, w: 1280, h: 720, init: seed(party, opt.pace) + (opt.init ?? ""), ...opt, ...(opt.init ? { init: seed(party, opt.pace) + opt.init } : {}) });
  const s = stageOf(page);
  await s.ready();
  return [page, s];
}
const names = (p, ids) => ids.map((id) => P.nameTag(P.personOf(p, p.wins.find((w) => w.id === id).personId)));
const homeReady = (page) => until(() => page.ev("Object.keys(document.querySelector('#ld-roster,#ld-running')||{}).some(k=>k.startsWith('__react'))"), "首頁能操作", 15000);
const noError = (page) => same(page.errors, [], "主控台有錯誤");

const MESSY = ["姓名\t部門\t手機\tEmail", "王小明\t業務部\t0912-345-678\ta@example.com", "", "陳怡君\t業務部\t0922333444\tb@example.com", "   ", "陳怡君\t會計部\t0933-222-111\tc@example.com", "林志豪\t倉管\t0955 666 777\td@example.com", "林志豪\t倉管\t0955 666 777\td@example.com", "\t\t\t", "歐陽菲菲\t客服\t0900111222\te@example.com", "🎉小花🎉\t設計\t0911000222\tf@example.com", "Alexandra Montgomery-Richardson\t工程\t0977888999\tg@example.com", "黃淑芬\t會計部\t0988777666\th@example.com", ""].join("\n");

/** 每個尺寸、每種狀態都量一次：字有沒有超出盤子、被按鈕蓋住、疊在一起，還有字夠不夠大 */
async function layouts(sizes) {
  let moves = 0;
  const long = "特獎 日本東京五天四夜雙人來回機票含住宿和早餐";
  const roster = [...NAMES, "Alexandra Montgomery-Richardson", "拉夫拉斯・巴力克", "歐陽菲菲\t業務部", "歐陽菲菲\t工廠"].join("\n");
  const say = [];
  for (const [w, h, mobile] of sizes) {
    let q = make(roster, `${long} ×20\n頭獎 iPhone`);
    const page = await web.open({ url: `${URL0}#draw`, w, h, mobile, init: `{const d=JSON.parse(sessionStorage.__p||'null');if(d){localStorage.setItem('${KEY.party}',JSON.stringify(d));delete sessionStorage.__p}}` + seed(q) });
    const s = stageOf(page);
    await s.ready();
    const check = async (what, party) => {
      if (party) {
        await page.ev(`sessionStorage.__p=${JSON.stringify(JSON.stringify(party))}`);
        await page.go(`${URL0}?s=${encodeURIComponent(what)}#draw`);
        await s.ready();
      }
      if (!mobile) await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 40 + (moves++ % 9), y: h / 2 }); // 叫出按鈕列再量
      await sleep(650);
      const v = await page.ev(`(()=>{const W=innerWidth,H=innerHeight,R=e=>e.getBoundingClientRect();const plate=R(document.querySelector('.ld-plate'));
        const text=[...document.querySelectorAll('.ld-idle .ld-line span,.ld-idle .ld-line b,.ld-idle [data-fit],.ld-foot p,.ld-show .ld-line span,.ld-show .ld-line b,.ld-name,.ld-many li,p.ld-foot,.ld-show [data-fit]')].filter(e=>e.checkVisibility()&&e.textContent.trim());
        const btn=[...document.querySelectorAll('.ld-bar button,.ld-chip')].filter(e=>e.checkVisibility());
        const out=(r,b)=>r.left<b.left-1||r.top<b.top-1||r.right>b.right+1||r.bottom>b.bottom+1;
        const hit=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
        const page0={left:0,top:0,right:W,bottom:H};
        return{text:text.filter(e=>out(R(e),plate)).map(e=>e.className+':'+e.textContent.slice(0,14)),btn:btn.filter(e=>out(R(e),page0)).map(e=>e.textContent),
          over:text.filter(e=>btn.some(b=>hit(R(e),R(b)))).map(e=>e.className+':'+e.textContent.slice(0,14)),chips:hit(...[...document.querySelectorAll('.ld-chip')].map(R)),
          stack:text.filter((e,i)=>text.some((f,k)=>k>i&&!e.contains(f)&&!f.contains(e)&&hit(R(e),{left:R(f).left,right:R(f).right,top:R(f).top+4,bottom:R(f).bottom-4}))).map(e=>e.className+':'+e.textContent.slice(0,14)),
          small:[...document.querySelectorAll('.ld-bar button')].filter(e=>e.checkVisibility()&&(R(e).height<40||R(e).width<34)).map(e=>e.textContent),
          size:Math.round(Math.min(...[...document.querySelectorAll('.ld-idle .ld-fit [data-fit],.ld-name,.ld-many li')].map(e=>parseFloat(getComputedStyle(e).fontSize))))}})()`);
      const at = `${w}×${h} ${what}`;
      same([v.text, v.btn, v.over, v.stack, v.small, v.chips], [[], [], [], [], [], false], `${at}：字超出盤子／按鈕超出畫面／字被按鈕蓋住／字疊字／按鈕太小／標題疊到人數`);
      return v.size;
    };
    const line = [`${w}×${h}`];
    line.push(`獎名 ${await check("待抽")}`);
    const won = (party, n, id) => {
      let d = id ? P.selectPrize(party, id) : party;
      d = P.draw(d, n, () => 0);
      return P.reveal(d, d.batch.id);
    };
    for (const n of [5, 10, 20]) line.push(`${n} 位 ${await check(`${n} 位`, won(q, n))}`);
    for (const name of ["王小明", "Alexandra Montgomery-Richardson", "拉夫拉斯・巴力克", "歐陽菲菲"]) {
      const first = { ...q, people: [...q.people].sort((a, b) => Number(b.name === name) - Number(a.name === name)) };
      line.push(`${name.slice(0, 4)} ${await check(name, won(first, 1))}`);
      if (name.startsWith("Alex")) {
        // 取消後的說明要整段看得到，獎名也還夠大
        await page.key("x");
        await page.tap("=人不在，換人抽");
        await s.till("idle");
        ok(/不再抽，沒有放回抽獎池/.test(await page.text(".ld-foot .ld-note")), "取消後要說有沒有放回去");
        line.push(`取消後 ${await check("取消後的說明")}`);
      }
    }
    // 一次抽好幾位、裡面有英文全名和族語名字：全名都要出現，最長的那個也要看得到
    const fulls = ["Christopher Alexander Montgomery-Williams III", "拉夫拉斯・巴力克", "Alexandra Montgomery-Richardson"];
    for (const n of [5, 20]) {
      const mix = make([...fulls, ...NAMES].join("\n"), "普獎 禮券 ×20");
      const px = await check(`${n} 位有長名字`, won(mix, n));
      const seen = (await page.text(".ld-many")).replace(/\s/g, "");
      for (const name of fulls) ok(seen.includes(name.replace(/\s/g, "")), `${w}×${h} 一次 ${n} 位時，「${name}」沒有整個寫出來`);
      if (!mobile) ok(px >= h * (n > 5 ? 0.034 : 0.05), `${w}×${h} 一次 ${n} 位時，長名字只有 ${px} px，後排看不到`);
    }
    if (!mobile) for (const x of line.slice(1)) ok(Number(x.split(" ").pop()) >= h * 0.05, `${w}×${h} 的「${x}」不到畫面高度的 5%，後排看不清楚`);
    say.push(line.join("　"));
    noError(page);
    await page.end();
  }
  return say;
}

const tests = {
  async 雜亂名單只用鍵盤跑完整場() {
    const page = await web.open({ url: URL0, w: 1280, h: 720, init: seed(null) });
    await homeReady(page);
    await page.type(MESSY, "#ld-roster");
    await page.type("三獎 禮券 ×3\n\n二獎 氣炸鍋 2名\n頭獎 機票", "#ld-prizes");
    const text = await page.text(".ld-check");
    ok(text.includes("讀到 8 個人"), "應該讀到 8 個人：" + text.slice(0, 80));
    ok(/寫了 2 次/.test(text) && text.includes("林志豪"), "重複列要說明");
    ok(text.includes("有同名的人") && text.includes("業務部") && text.includes("會計部"), "同名要分得出來");
    ok(text.includes("已經擋下來"), "電話和信箱要說擋下來了");
    ok(!/09\d\d/.test(await page.text(".ld-names")), "名單預覽不能有電話");
    await page.tap("=開始抽獎");
    const s = stageOf(page);
    await s.ready();
    const won = [];
    for (let i = 0; i < 12; i++) {
      const p = await s.state();
      if (!P.nextPrize(p)) break;
      if (P.openSeats(p, p.prizeId) < 1) {
        await s.press();
        await s.till("idle");
        continue;
      }
      await s.once();
      const q = await s.books(`第 ${i + 1} 抽`);
      const seen = await s.board();
      same(seen.sort(), q.batch.winIds.map((id) => P.personOf(q, q.wins.find((w) => w.id === id).personId).name.replace(/\s/g, "")).sort(), "畫面上的名字和紀錄不同");
      won.push(...q.batch.winIds.map((id) => q.wins.find((w) => w.id === id).personId));
      const who = names(q, q.batch.winIds).filter((n) => n.startsWith("陳怡君"));
      if (who.length) ok(/業務部|會計部/.test(await page.text(".ld-main")), "同名的人中獎要看得出是哪一位");
      await s.next();
    }
    same(won.length, 6, "六個名額都要抽完");
    same(new Set(won).size, 6, "同一個人中了兩次");
    same(await s.tally(), [2, 6], "右上角人數");
    await page.key("l");
    await until(() => page.ev("!!document.querySelector('dialog[open]')"), "得獎名單");
    const all = await page.text("dialog[open]");
    const end = await s.books("收尾");
    for (const w of end.wins) ok(all.includes(P.nameTag(P.personOf(end, w.personId))), "得獎名單少了人");
    const raw = await page.ev(`localStorage.getItem('${KEY.party}')`);
    // 逐一比對名單上的電話和信箱。得獎時間是 13 位數字，只找「09 開頭」會誤中
    const secret = MESSY.split("\n").slice(1).flatMap((l) => l.split("\t").slice(2)).filter(Boolean);
    ok(secret.length >= 16, "要真的有電話和信箱可以比對");
    const flat = raw.replace(/"at":\d+/g, "").replace(/[\s-]/g, "");
    same(secret.filter((x) => flat.includes(x.replace(/[\s-]/g, ""))), [], "得獎紀錄裡有電話或信箱");
    ok(!/09\d\d|@example/.test(flat), "得獎紀錄裡有像電話或信箱的字：" + (flat.match(/.{12}(09\d\d|@example).{8}/)?.[0] ?? ""));
    noError(page);
    await page.end();
  },

  async 按住空白鍵到揭曉重整取消補抽切遊戲() {
    const [page, s] = await onStage(make(NAMES.slice(0, 9).join("\n"), "二獎 氣炸鍋 ×2\n頭獎 機票"));
    await page.keyRaw("keyDown", " ");
    // 手一直壓著：系統會每 30 毫秒送一次重複按鍵
    let held = true;
    const hold = (async () => {
      while (held) {
        await page.keyRaw("keyDown", " ", { autoRepeat: true });
        await sleep(30);
      }
    })();
    await s.till("won");
    const first = await s.books("揭曉");
    same(first.wins.length, 1, "按住不放抽了不只一次");
    await page.go(`${URL0}?r=1#draw`); // 揭曉的同一刻重新載入
    held = false;
    await hold;
    await s.ready();
    await s.till("won");
    const again = await s.books("重新整理後");
    same(again.wins, first.wins, "重新整理後得主變了");
    same((await s.board())[0], P.personOf(again, again.wins[0].personId).name, "重新整理後名字不對");
    await page.keyRaw("keyUp", " ");
    same((await s.state()).wins.length, 1, "放開空白鍵又多抽了");
    // 取消：人不在
    await page.key("x");
    await page.tap("=人不在，換人抽");
    await s.till("idle"); // 台上唯一的得主取消了，直接回到準備抽的畫面
    let p = await s.books("取消後");
    same(P.pool(p).length, 8, "人不在：不回抽獎池");
    ok(P.personOf(p, p.wins[0].personId).out, "人不在的那位應該標成不抽");
    ok(/沒有放回抽獎池/.test(await page.text(".ld-stage")), "要說明原得主沒有回抽獎池");
    // 補抽
    await s.once();
    p = await s.books("補抽");
    ok(p.wins[1].personId !== p.wins[0].personId, "補抽又抽到同一位");
    // 切遊戲、玩一下、切回
    const before = await page.ev(`localStorage.getItem('${KEY.party}')`);
    await page.key("g");
    await until(() => page.ev("document.querySelector('.ld-game')?.dataset.game==='password'"), "終極密碼");
    await page.key(" ");
    await page.key("5");
    await page.key("Enter");
    await page.tap("=看圖搶答");
    await page.key("1");
    await page.tap("=回抽獎");
    await s.ready();
    same(await page.ev(`localStorage.getItem('${KEY.party}')`), before, "玩遊戲動到抽獎進度");
    same(await s.phase(), "won", "切回來應該還停在剛剛的得主");
    await s.next();
    await s.once();
    p = await s.books("第二個名額");
    const perPrize = p.prizes.map((z) => P.activeWins(p, z.id).length);
    same(perPrize, [2, 0], "氣炸鍋兩個名額，各發一次");
    same(await s.tally(), [6, 2], "待抽 6、已中 2（一位不抽）");
    noError(page);
    await page.end();
  },

  async 每個階段重新整理() {
    for (const when of ["roll", "land", "won"]) {
      const [page, s] = await onStage(make(NAMES.join("\n"), "頭獎 機票\n二獎 禮券 ×5"));
      await page.key(" ");
      await s.till(when);
      const a = await s.state();
      await page.go(`${URL0}?r=${when}#draw`);
      await s.ready();
      const want = when === "won" ? "won" : "sealed";
      await s.till(want);
      if (want === "sealed") {
        const shown = await page.text(".ld-stage");
        ok(!shown.includes(P.personOf(a, a.wins[0].personId).name), "還沒揭曉就露出名字");
        same(await s.tally(), [24, 0], "還沒揭曉，人數不能先變");
        await s.press();
        await s.till("won");
      }
      const b = await s.books(`${when} 重整`);
      same(b.wins, a.wins, `${when} 時重新整理，得主變了`);
      same(await s.board(), [P.personOf(a, a.wins[0].personId).name], "揭曉的不是同一位");
      noError(page);
      await page.end();
    }
  },

  async 連點和亂按() {
    const [page, s] = await onStage(make(NAMES.join("\n"), "五獎 禮券 ×6\n頭獎 機票\n特獎 現金 ×2"));
    await page.tap(".ld-go", 12);
    await sleep(100);
    same((await s.books("連點")).wins.length, 5, "連點 12 下應該只抽一次（一次 5 位）");
    await s.till("won");
    await page.tap(".ld-go", 6);
    await sleep(300);
    same((await s.books("揭曉後連點")).wins.length, 5, "剛揭曉時連點，不能跳去下一抽");
    // 亂按 120 下，每六下對一次帳
    let r = 20261223;
    const rnd = (n) => (r = (r * 1103515245 + 12345) % 2147483648) % n;
    const keys = [" ", " ", " ", "Enter", "PageDown", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "b", "x", "l", "p", "n", "g", "m", "h", "Escape", "Tab", "Delete"];
    const end = Date.now() + 25000;
    let n = 0;
    let most = 5;
    while (n < 120 && Date.now() < end) {
      if (rnd(5) === 0) await page.tapAt(rnd(1280), rnd(720), 1 + rnd(3));
      else await page.key(keys[rnd(keys.length)], 1 + rnd(3));
      if (++n % 6 === 0) {
        const p = await s.state();
        if (p) {
          same(P.audit(p), [], `亂按第 ${n} 下，帳壞了`);
          ok(p.wins.length >= most, "得獎紀錄變少了");
          most = p.wins.length;
        }
      }
      await sleep(rnd(70));
    }
    ok(n > 60, "按得不夠多：" + n);
    noError(page);
    await page.end();
  },

  async 取消後有沒有回抽獎池() {
    const [page, s] = await onStage(make("甲君\n乙君\n丙君", "頭獎 機票"));
    await s.once();
    let p = await s.state();
    const who = P.personOf(p, p.wins[0].personId).name;
    await page.tap("=人不在？抽錯？");
    await page.tap("=先喊三聲");
    ok((await page.text("dialog[open]")).includes(`第一聲：${who}`), "喊三聲");
    await page.tap("=抽錯了，重抽");
    p = await s.books("放回");
    same([P.pool(p).length, p.wins[0].state], [3, "back"], "抽錯：人要回抽獎池");
    await s.till("idle");
    ok(new RegExp(`${who} 已經放回抽獎池，待抽 3 人`).test(await page.text(".ld-note")), "要說已經放回：" + (await page.text(".ld-note")));
    await s.once();
    p = await s.state();
    const second = P.personOf(p, p.wins[1].personId).name;
    await page.key("x");
    await page.tap("=人不在，換人抽");
    p = await s.books("不放回");
    same(P.pool(p).length, 2, "人不在：不回抽獎池");
    // 人回來了，名額還在就還他
    await page.key("l");
    const list = await page.text("dialog[open]");
    ok(list.includes("取消，已放回抽獎池") && list.includes("取消，沒有放回抽獎池"), "得獎名單要寫清楚兩種取消：" + list);
    await page.tap("=人來了，獎還他");
    p = await s.books("還他");
    same([P.activeWins(p).length, P.personOf(p, P.activeWins(p)[0].personId).name], [1, second], "獎要還給同一位");
    await page.key("Escape");
    noError(page);
    await page.end();
  },

  async 人數不足再補人() {
    const [page, s] = await onStage(make("甲君\n乙君\n丙君", "禮券 ×5\n頭獎 機票"));
    ok((await page.text(".ld-foot")).includes("待抽的只剩 3 人"), "要提醒人不夠");
    ok((await page.text(".ld-go")).includes("抽 3 位"), "最多只能抽 3 位");
    await s.once();
    same((await s.books("抽光")).wins.length, 3, "三個人各中一次");
    await s.next();
    ok((await page.text(".ld-foot")).includes("沒有人可以抽了"), "要說沒人可以抽");
    ok(await page.ev("document.querySelector('.ld-go').disabled"), "沒人時不能按開始");
    await page.key(" ");
    await sleep(200);
    same((await s.state()).wins.length, 3, "沒人還是抽了");
    await page.key("n");
    await page.tap("=補名單");
    await page.type("丁君\n甲君\n\n戊君", "dialog textarea");
    await page.tap("=加進抽獎池");
    const said = await page.text("dialog[open]");
    ok(said.includes("加了 2 位") && said.includes("甲君 已經在名單上"), "補人的說明：" + said.slice(0, 200));
    await page.key("Escape");
    await s.once();
    const p = await s.books("補抽");
    same(P.activeWins(p, p.prizes[0].id).length, 5, "補的兩位抽滿剩下的名額");
    noError(page);
    await page.end();
  },

  async 臨時加碼() {
    const [page, s] = await onStage(make(NAMES.join("\n"), "頭獎 機票"));
    await s.once();
    await page.tap("=加碼");
    await page.tap("=多 2 位");
    let p = await s.books("加名額");
    same(p.prizes[0].seats, 3, "名額要變 3");
    ok((await page.text(".ld-go")).includes("還有 2 位"), "按鈕要變成繼續抽");
    await s.next();
    await page.tap("=加碼");
    await until(() => page.ev("document.activeElement?.id==='ld-bonus'"), "游標在輸入框");
    for (const c of "8888") await page.key(c);
    await page.type("老闆加碼 現金 6000 元 ×2", "#ld-bonus");
    await page.key("Enter");
    p = await s.books("新獎");
    same([p.prizes.length, p.prizes[1].name, p.prizes[1].seats, p.prizeId === p.prizes[1].id], [2, "老闆加碼 現金 6000 元", 2, true], "加碼獎");
    ok((await page.text(".ld-idle")).includes("現金 6000 元"), "台上要跳到加碼獎");
    await s.once();
    same(P.activeWins(await s.books("加碼獎"), p.prizes[1].id).length, 1, "加碼獎抽出一位");
    noError(page);
    await page.end();
  },

  async 兩個分頁一起按() {
    const [a, sa] = await onStage(make(NAMES.join("\n"), "頭獎 機票\n二獎 禮券 ×2"));
    const b = await web.open({ url: `${URL0}#draw`, w: 1280, h: 720, space: a.space });
    const sb = stageOf(b);
    await sb.ready();
    for (let i = 0; i < 3; i++) {
      await Promise.all([a.key(" "), b.key(" ")]);
      await Promise.all([sa.till("won"), sb.till("won").catch(() => sb.press())]);
      await sb.till("won");
      const p = await sa.books(`兩邊同時按第 ${i + 1} 次`);
      same(P.activeWins(p).length, i + 1, "同時按，只能抽一次");
      same(await sa.board(), await sb.board(), "兩邊顯示的人要一樣");
      if (i === 2) break;
      await sleep(1400);
      await a.key(" ");
      await Promise.all([sa.till("idle"), sb.till("idle")]);
      await sleep(760);
    }
    noError(a);
    noError(b);
    await a.end();
  },

  async 上一頁和網址() {
    const page = await web.open({ url: URL0, init: seed(null) });
    await homeReady(page);
    const s = stageOf(page);
    await page.tap("=先看範例怎麼抽");
    await s.ready();
    same(await page.ev("location.hash"), "#draw", "網址");
    ok(await page.ev("document.querySelector('body > header').inert"), "後面的網頁不能點");
    await page.tap("=遊戲");
    await page.tap("=賓果");
    await page.ev("history.back()");
    await homeReady(page);
    same(await page.ev("location.hash"), "", "上一頁要回準備頁");
    ok(!(await page.ev("document.documentElement.classList.contains('ld-open')||document.querySelector('body > header').inert")), "回來後網頁要能捲動和點選");
    ok((await page.text()).includes("進行到一半"), "要能接著主持");
    await page.ev("history.forward()");
    await until(() => page.ev("document.querySelector('.ld-game')?.dataset.game==='bingo'"), "下一頁回到賓果");
    await page.tap("=回抽獎");
    await s.ready();
    await page.tap("=離開");
    await homeReady(page);
    await page.tap("=範例看完了");
    await until(() => page.ev("!!document.querySelector('#ld-roster')"), "貼名單");
    // 別人傳來的 #draw，這台沒有名單
    await page.go(`${URL0}?x=1#draw`);
    await homeReady(page);
    await until(() => page.ev("location.hash===''&&!document.documentElement.classList.contains('ld-boot')"), "沒名單要回準備頁");
    noError(page);
    await page.end();
  },

  async 同一份名單從頭抽和清掉() {
    const page = await web.open({ url: URL0, w: 1280, h: 720, init: seed(null) });
    await homeReady(page);
    await page.type("甲\n乙\n丙", "#ld-roster");
    await page.type("頭獎", "#ld-prizes");
    await page.tap("=開始抽獎");
    const s = stageOf(page);
    await s.ready();
    await s.once();
    await page.tap("=離開");
    await homeReady(page);
    await page.tap("=同一份名單，從頭抽");
    ok((await page.text("[role=alertdialog]")).includes("1 位得主"), "清掉前要講清楚");
    await page.tap("=先不要");
    same((await s.state()).wins.length, 1, "按先不要，紀錄要還在");
    await page.tap("=同一份名單，從頭抽");
    await page.tap("=清掉得主，從頭抽");
    await s.ready();
    same([(await s.state()).wins.length, P.pool(await s.state()).length], [0, 3], "從頭抽");
    await page.tap("=離開");
    await page.tap("=結束這場");
    await page.tap("=連名單一起清掉");
    await until(() => page.ev("document.querySelector('#ld-roster')?.value===''"), "名單清空");
    same(await page.ev(`localStorage.getItem('${KEY.party}')`), null, "紀錄要刪掉");
    ok(!/甲/.test((await page.ev(`localStorage.getItem('${KEY.setup}')`)) ?? ""), "名單要刪掉");
    noError(page);
    await page.end();
  },

  async 瀏覽器不給存也能抽() {
    const block = `Object.defineProperty(window,'localStorage',{get(){throw new DOMException('no','SecurityError')}});`;
    const page = await web.open({ url: URL0, w: 1280, h: 720, init: block });
    await homeReady(page);
    await page.type("甲\n乙", "#ld-roster");
    await page.type("頭獎", "#ld-prizes");
    await page.tap("=開始抽獎");
    const s = stageOf(page);
    await s.ready();
    ok((await page.text(".ld-warn")).includes("存不了"), "要提醒存不了");
    await page.key(" ");
    await s.till("won");
    ok(/^[甲乙]$/.test((await s.board())[0]), "還是要抽得出來");
    noError(page);
    await page.end();
    // 空間滿了
    const full = await onStage(make("甲\n乙", "頭獎"), { init: `const old=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(window.__full)throw new DOMException('full','QuotaExceededError');return old.call(this,k,v)};` });
    await full[0].ev("window.__full=1");
    await full[0].key(" ");
    await full[1].till("won");
    ok((await full[0].text(".ld-warn")).includes("存不了"), "存到一半滿了也要提醒");
    await full[0].end();
    // 存的東西壞掉
    const bad = await web.open({ url: `${URL0}#draw`, init: `if(!sessionStorage.b){sessionStorage.b=1;localStorage.setItem('${KEY.party}','{"v":1,"people":[');localStorage.setItem('${KEY.games}','[]');localStorage.setItem('${KEY.setup}','null')}` });
    await homeReady(bad);
    noError(bad);
    await bad.end();
  },

  async 斷網和慢網路() {
    // 中間放一個可以關掉、可以拖慢的轉接
    let mode = "ok";
    const proxy = http.createServer((req, res) => {
      if (mode === "off") return req.socket.destroy();
      const go = () => http.get(srv.base + req.url, (r) => (res.writeHead(r.statusCode, r.headers), r.pipe(res))).on("error", () => res.destroy());
      if (mode === "slow") setTimeout(go, 6000);
      else go();
    });
    await new Promise((d) => proxy.listen(0, "127.0.0.1", d));
    const base = `http://127.0.0.1:${proxy.address().port}/lucky-draw`;
    try {
      const page = await web.open({ url: base, init: seed(make(NAMES.join("\n"), "頭獎 機票\n二獎 禮券")) });
      await homeReady(page);
      await until(() => page.ev("navigator.serviceWorker.ready.then(r=>r.active?.state==='activated'&&!!navigator.serviceWorker.controller)"), "離線備份裝好", 20000);
      const s = stageOf(page);
      mode = "off";
      await page.go(`${base}?offline=1#draw`);
      await s.ready();
      await s.once();
      const a = await s.books("斷網時抽");
      await page.go(`${base}?offline=2#draw`);
      await s.ready();
      same((await s.state()).wins, a.wins, "斷網重整後紀錄要在");
      ok(await page.ev("[...document.querySelectorAll('.ld-cat img')].every(i=>i.complete&&i.naturalWidth>0)"), "斷網時貓圖要在");
      await page.go(`${base}?offline=3#quiz`);
      await until(() => page.ev("!!document.querySelector('.ld-tables button')"), "斷網也能開遊戲");
      mode = "slow";
      const t = Date.now();
      await page.go(`${base}?slow=1#draw`);
      await s.ready();
      ok(Date.now() - t < 5000, `網路很慢時，要先用存好的頁面，等了 ${Date.now() - t} 毫秒`);
      await page.end();
    } finally {
      proxy.closeAllConnections();
      proxy.close();
    }
  },

  async 聲音按了才響靜音看得懂() {
    const spy = `window.__a={ctx:0,play:0};{const C=window.AudioContext;window.AudioContext=class extends C{constructor(...x){super(...x);window.__a.ctx++;window.__a.now=this}};const S=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...x){window.__a.play++;return S.apply(this,x)}}`;
    const [page, s] = await onStage(make(NAMES.join("\n"), "二獎 禮券 ×2\n頭獎 機票"), { init: spy, pace: "normal" });
    await sleep(600);
    same(await page.ev("window.__a.play"), 0, "還沒按就出聲了");
    await page.key(" ");
    await until(() => page.ev("window.__a.play>1"), "鼓聲有放出來", 4000);
    await sleep(2200);
    await page.key("m");
    ok((await page.text(".ld-tools")).includes("沒聲音"), "靜音鈕要變");
    ok(await page.ev(`Object.values(localStorage).some((v) => v.includes('"muted":true'))`), "靜音要記住");
    await sleep(400);
    const at = await page.ev("window.__a.play");
    await s.till("won");
    await sleep(900);
    same(await page.ev("window.__a.play"), at, "靜音後又放聲音");
    same(await page.ev("window.__a.now.state"), "suspended", "靜音後聲音要停下來");
    ok((await page.text(".ld-foot")).includes("恭喜得獎"), "靜音也要看得出結果");
    ok((await page.ev("Number(getComputedStyle(document.querySelector('.ld-rays')).opacity)")) > 0.9, "揭曉時背景要亮起來");
    await page.go(`${URL0}?m=1#draw`);
    await s.ready();
    ok((await page.text(".ld-tools")).includes("沒聲音"), "重整後還是靜音");
    noError(page);
    await page.end();
  },

  async 鍵盤和面板() {
    const [page, s] = await onStage(make(NAMES.join("\n"), "三獎 禮券 ×8\n二獎 平板 ×2\n頭獎 機票"));
    ok((await page.text(".ld-go")).includes("5 位"), "預設一次 5 位");
    await page.tap("=多抽一位", 2);
    ok((await page.text(".ld-go")).includes("7 位"), "按 ＋ 要多抽");
    for (const [k, title] of [["p", "獎項"], ["l", "得獎名單"], ["n", "參加的人"], ["h", "鍵盤"]]) {
      await page.key(k);
      await until(async () => (await page.text("dialog[open] h2")).includes(title), `${k} 打開「${title}」`);
      await page.key(" ");
      same((await s.state()).wins.length, 0, "面板開著時空白鍵不能抽獎");
      await page.key("Escape");
      await until(() => page.ev("!document.querySelector('dialog[open]')"), "Esc 關面板");
    }
    await page.key("PageDown");
    await s.till("won");
    await sleep(1350);
    await page.key("Enter");
    await s.till("idle");
    // 滑鼠點過靜音鈕之後，空白鍵還是抽獎，不是再按一次靜音
    const muted = await page.text(".ld-tools");
    await page.tap(muted.includes("沒聲音") ? "=沒聲音" : "=有聲音");
    const after = await page.text(".ld-tools");
    await s.press();
    await s.till("won");
    same(await page.text(".ld-tools").then((t) => t.includes("沒聲音")), after.includes("沒聲音"), "空白鍵按到靜音鈕了");
    // 全螢幕
    await page.key("f");
    await until(() => page.ev("!!document.fullscreenElement"), "F 進全螢幕");
    await page.key("g");
    await until(() => page.ev("!!document.querySelector('.ld-game')"), "切去遊戲");
    await sleep(300);
    ok(await page.ev("!!document.fullscreenElement"), "切去遊戲時不能掉出全螢幕");
    await page.key("g");
    await s.till("won");
    ok(await page.ev("!!document.fullscreenElement"), "切回抽獎時不能掉出全螢幕");
    await page.key("l");
    await until(() => page.ev("(()=>{const d=document.querySelector('dialog[open]');if(!d)return false;const r=d.getBoundingClientRect();return d.contains(document.elementFromPoint(r.x+r.width/2,r.y+20))})()"), "全螢幕時面板要在最上面");
    await page.key("Escape");
    await until(() => page.ev("!document.querySelector('dialog[open]')"), "關面板");
    if (!(await page.ev("!!document.fullscreenElement"))) await page.key("f");
    await page.key("f");
    await until(() => page.ev("!document.fullscreenElement"), "F 離開全螢幕");
    await page.key("f");
    await until(() => page.ev("!!document.fullscreenElement"), "再進全螢幕");
    await page.tap("=離開");
    await homeReady(page);
    await until(() => page.ev("!document.fullscreenElement"), "回準備頁要離開全螢幕");
    await page.go(`${URL0}?k=1#draw`);
    await s.ready();
    // 停著不動，按鈕收起來；動一下滑鼠就回來
    await until(() => page.ev("document.querySelector('.ld-stage').hasAttribute('data-quiet')"), "按鈕自己收起來", 6000);
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 300, y: 300 });
    await until(() => page.ev("!document.querySelector('.ld-stage').hasAttribute('data-quiet')"), "動滑鼠按鈕回來");
    noError(page);
    await page.end();
  },

  async 我喊停和提早停() {
    const [page, s] = await onStage(make(NAMES.join("\n"), "頭獎 機票\n二獎 平板"), { pace: "manual" });
    await page.key(" ");
    await sleep(3500);
    same(await s.phase(), "roll", "沒按停就要一直轉");
    await page.key(" ");
    await s.till("won");
    await s.next();
    await page.key("p");
    await page.tap("=吊胃口");
    await page.key("Escape");
    await s.press();
    await sleep(1500);
    const t = Date.now();
    await page.key(" ");
    await s.till("won");
    ok(Date.now() - t < 6000, "提早停要馬上翻牌");
    await s.books("喊停");
    noError(page);
    await page.end();
  },

  async 手機單獨跑一場() {
    const page = await web.open({ url: URL0, w: 390, h: 664, mobile: true, ua: IPHONE, init: seed(null) + `for(const k of ['fullscreenEnabled','webkitFullscreenEnabled'])Object.defineProperty(Document.prototype,k,{get:()=>false,configurable:true});` });
    await homeReady(page);
    await page.type(NAMES.slice(0, 12).map((n, i) => `${i + 1}. ${n}`).join("\n"), "#ld-roster");
    await page.type("禮券 ×3\n頭獎 機票", "#ld-prizes");
    ok((await page.text(".ld-check")).includes("讀到 12 個人"), "接龍編號要拿掉");
    await page.tap("=開始抽獎");
    const s = stageOf(page);
    await s.ready();
    ok(!(await page.text(".ld-tools")).includes("全螢幕"), "手機瀏覽器不給全螢幕，就不要放按鈕");
    await page.tap(".ld-go");
    await sleep(500);
    await page.size(844, 340); // 抽到一半轉橫
    await s.till("won");
    await page.size(390, 664);
    await s.till("won");
    await sleep(1350);
    await page.tap(".ld-go");
    await s.till("idle");
    await page.tap("=多抽一位");
    await page.tap(".ld-go"); // 改完人數馬上按，也要算數
    await until(async () => (await s.phase()) !== "idle", "改完人數，下一次按就要開始", 1500);
    await s.till("won");
    const p = await s.books("手機");
    same(P.activeWins(p).length, 3, "一次一位、再一次兩位");
    noError(page);
    await page.end();
  },

  async 怪名單() {
    const page = await web.open({ url: URL0, w: 1280, h: 720, init: seed(null) });
    await homeReady(page);
    const start = () => page.ev("[...document.querySelectorAll('button')].find(b=>b.innerText.includes('開始抽獎')).disabled");
    await page.type("  \n\n\t\n　", "#ld-roster");
    await page.type("\n  \n", "#ld-prizes");
    ok(await start(), "全空白不能開始");
    const odd = ["<img src=x onerror=alert(1)>", "👨‍👩‍👧‍👦", "字".repeat(300), "\"引號\" & ＆", "O'Brien", "ابراهيم", "山田 太郎", "A"];
    await page.type(odd.join("\n"), "#ld-roster");
    await page.type(`${"很長的獎".repeat(40)} ×8`, "#ld-prizes");
    ok(!(await start()), "怪名字也要能開始");
    same(await page.ev("document.querySelectorAll('.ld-check img').length"), 0, "名字裡的程式碼被當成網頁");
    ok(await page.ev("document.documentElement.scrollWidth<=innerWidth"), "超長字把頁面撐寬了");
    await page.tap("=開始抽獎");
    const s = stageOf(page);
    await s.ready();
    const most = (await s.state()).people.length;
    await page.tap("=多抽一位", 10);
    await s.once();
    same(P.activeWins(await s.books("怪名單")).length, most, "全部抽出來");
    ok(await page.ev("[...document.querySelectorAll('.ld-many li')].every(l=>{const a=l.getBoundingClientRect(),b=l.firstElementChild.getBoundingClientRect();return b.width<=a.width+1&&b.height<=a.height+1})"), "名字超出格子");
    // 三千人
    const big = await onStage(make(Array.from({ length: 3000 }, (_, i) => `同事${i + 1}號`).join("\n"), "禮券 ×20"));
    const t = Date.now();
    await big[0].tap(".ld-all");
    await big[1].once();
    same(P.activeWins(await big[1].books("三千人")).length, 20, "三千人抽 20 位");
    ok(Date.now() - t < 15000, "三千人太慢");
    await big[0].key("n");
    ok((await big[0].text("dialog[open]")).includes("還有 2800 位沒列出來"), "名單太長要說");
    noError(page);
    noError(big[0]);
    await page.end();
    await big[0].end();
  },

  async 遊戲玩完一輪() {
    const speed = `{const d=Date.now.bind(Date),t=d();Date.now=()=>t+(d()-t)*(window.__x||1)+(window.__jump||0)}`;
    const page = await web.open({ url: `${URL0}#password`, w: 1280, h: 720, init: seed(null) + speed });
    const games = async () => JSON.parse(await page.ev(`localStorage.getItem('${KEY.games}')`));
    await until(() => page.ev("!!document.querySelector('.ld-intro .ld-go')"), "終極密碼");
    await page.key(" ");
    await until(async () => (await games())?.password, "開局");
    // 範圍外的不算
    for (const c of "999") await page.key(c);
    await page.key("Enter");
    ok((await page.text(".ld-pw-say")).includes("不在範圍裡"), "超出範圍要說");
    for (let i = 0; i < 12; i++) {
      const g = (await games()).password;
      if (g.done) break;
      const mid = Math.floor((g.low + g.high) / 2);
      for (const c of String(mid)) await page.key(c);
      await page.key("Enter");
      if (i === 1) {
        await page.go(`${URL0}?g=1#password`);
        await until(() => page.ev("!!document.querySelector('.ld-pw')"), "重整後還在同一局");
        same((await games()).password.secret, g.secret, "重整後密碼變了");
      }
    }
    ok((await games()).password.done, "二分法 12 次內要喊中");
    ok(/喊中了/.test(await page.text(".ld-pw-turn")), "要說誰喊中");
    await page.tap(".ld-award button");
    ok((await games()).tables[0].score === 1, "記分");
    // 比手畫腳
    await page.tap("=比手畫腳");
    await page.tap(".ld-go");
    await until(() => page.ev("/[^0-9\\s]/.test(document.querySelector('.ld-cz-word')?.innerText||'')"), "開始計時", 6000);
    await sleep(200);
    const words = [];
    for (let i = 0; i < 6; i++) {
      words.push(await page.text(".ld-cz-word"));
      await page.key(i % 3 === 2 ? "ArrowLeft" : " ");
      await sleep(380);
    }
    same(new Set(words).size, 6, "題目重複：" + words);
    const r = (await games()).charades.round;
    // 切走再回來要停在暫停，時間不會偷跑
    await page.tap("=看圖搶答");
    await page.ev("window.__jump=(window.__jump||0)+20000");
    await page.tap("=比手畫腳");
    ok((await page.text(".ld-cz")).includes("暫停"), "切回來要先暫停");
    ok((await games()).charades.round.left > 40000, "切走的時候時間偷跑了");
    ok(r.right?.length === 4 || (await page.text(".ld-cz-top")).includes("4"), "猜對 4 題");
    await page.key(" ");
    await until(() => page.ev("/[^0-9\\s]/.test(document.querySelector('.ld-cz-word')?.innerText||'')&&!document.querySelector('.ld-cz').innerText.includes('暫停中')"), "繼續", 6000);
    await sleep(200);
    await page.ev("window.__jump+=70000");
    await until(() => page.ev("!!document.querySelector('.ld-cz-end')||/時間到/.test(document.querySelector('.ld-game').innerText)"), "時間到");
    // 看圖搶答
    await page.tap("=看圖搶答");
    await page.key("3");
    await page.key("5");
    ok((await page.text(".ld-qz-say")).includes("第 3 桌先"), "只認第一個搶的");
    await sleep(450);
    await page.key("x");
    ok(await page.ev("document.querySelectorAll('.ld-tables button')[2].disabled"), "答錯的那桌這題不能再搶");
    await page.key("5");
    await sleep(450);
    await page.key(" ");
    same((await games()).tables[4].score, 1, "答對加分");
    await page.key("z");
    same((await games()).tables[4].score, 0, "復原加分");
    // 賓果：蓋滿第一排，完全不出聲
    await page.tap("=致詞賓果");
    for (let i = 1; i <= 4; i++) await page.tap(`.ld-bg-card li:nth-child(${i}) button`);
    ok((await page.text(".ld-bg-card")).includes("連線"), "連成一線要說");
    await page.tap("=老闆走過來了");
    ok((await page.text(".ld-cover")).includes("今晚菜單") && !(await page.text(".ld-cover")).includes("賓果"), "掩護畫面要是菜單");
    ok(await page.ev("[[60,20],[640,20],[1200,20],[640,360],[640,700]].every(([x,y])=>document.elementFromPoint(x,y)?.closest('.ld-cover'))"), "掩護畫面要蓋滿，不能露餡");
    await page.tap(".ld-cover");
    await page.tap("=換一張");
    ok((await games()).bingo.hits.filter(Boolean).length === 4, "第一次按只是確認");
    await page.tap("=確定換");
    same((await games()).bingo.hits.filter(Boolean).length, 0, "換一張");
    noError(page);
    await page.end();
  },

  投影的版面: () => layouts([[1920, 1080], [1280, 720]]),
  小投影和筆電的版面: () => layouts([[1024, 768], [1366, 768]]),
  手機直拿的版面: () => layouts([[390, 664, true], [320, 454, true], [412, 839, true]]),
  手機橫拿的版面: () => layouts([[844, 340, true], [667, 311, true]]),
  async 其他畫面不會超出() {
    for (const [w, h, mobile] of [[1920, 1080], [1024, 768], [390, 664, true], [320, 454, true], [844, 340, true]]) {
      const page = await web.open({ url: URL0, w, h, mobile, init: seed(null) });
      await homeReady(page);
      ok(await page.ev("document.documentElement.scrollWidth<=innerWidth"), `${w}×${h} 首頁可以左右捲`);
      for (const g of ["password", "charades", "quiz", "bingo"]) {
        await page.go(`${URL0}?g=${g}#${g}`);
        await until(() => page.ev("!!document.querySelector('.ld-game button:not(.ld-tabs button)')&&document.fonts.status==='loaded'"), g);
        const look = async (what) => {
          await sleep(350);
          const bad = await page.ev(`(()=>{const W=innerWidth,H=innerHeight;const root=document.querySelector('.ld-intro,.ld-bg');const roll=root&&root.scrollHeight>root.clientHeight+1;
            return[...document.querySelectorAll('.ld-game button,.ld-game h1,.ld-game [data-fit],.ld-tabs button')].filter(e=>e.checkVisibility()&&!e.closest('.ld-tables')).filter(e=>{const r=e.getBoundingClientRect();return r.left<-1||r.right>W+1||(!roll&&(r.top<-1||r.bottom>H+1))}).map(e=>e.textContent.slice(0,12))})()`);
          same(bad, [], `${w}×${h} ${g} ${what} 超出畫面`);
        };
        await look("說明");
        if (g === "password") {
          await page.tap(".ld-go");
          await look("進行中");
        }
        if (g === "charades") {
          await page.tap(".ld-go");
          await sleep(3000);
          await look("進行中");
        }
        if (g === "quiz") {
          await page.tap(".ld-tables button");
          await look("搶到");
        }
      }
      noError(page);
      await page.end();
    }
  },

  async 減少動態效果也能抽() {
    const [page, s] = await onStage(make(NAMES.join("\n"), "頭獎 機票"), { calm: true });
    await page.key(" ");
    await s.till("won");
    ok((await page.text(".ld-foot")).includes("恭喜"), "要看得出結果");
    same(await page.ev("document.getAnimations().filter(a=>a.playState==='running'&&a.effect.getTiming().iterations===Infinity).length"), 0, "還有一直在動的東西");
    noError(page);
    await page.end();
  },

  async 抽完馬上斷電得主還在() {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "lucky-draw-power-"));
    let now = null;
    try {
      for (const when of ["roll", "won"]) {
        const one = (now = await launch({ profile }));
        const page = await one.open({ url: URL0, w: 1280, h: 720, space: "disk" });
        await homeReady(page);
        if (when === "roll") {
          await page.type(NAMES.join("\n"), "#ld-roster");
          await page.type("三獎 ×3\n頭獎", "#ld-prizes");
          await page.tap("=開始抽獎");
        } else await page.tap("=繼續主持");
        const s = stageOf(page);
        await s.ready();
        if ((await s.phase()) === "sealed") {
          await s.press();
          await s.till("won");
          await s.next();
        }
        await s.press();
        await s.till(when);
        const a = await s.state();
        // 兩秒內要寫進硬碟，寫好就馬上斷電
        const at = await page.ev(`localStorage.getItem('${KEY.party}:at')`);
        await until(async () => Number(await page.ev(`new Promise(d=>{const r=indexedDB.open('lucky-draw');r.onerror=()=>d(0);r.onsuccess=()=>{try{const q=r.result.transaction('saved').objectStore('saved').get('${KEY.party}');q.onsuccess=()=>{r.result.close();d(q.result?.at??0)}}catch{r.result.close();d(0)}}})`)) >= Number(at), "得主寫進硬碟", 2000);
        await one.crash();
        now = null;
        const two = (now = await launch({ profile }));
        const back = await two.open({ url: `${URL0}#draw`, w: 1280, h: 720, space: "disk" });
        const t = stageOf(back);
        await t.ready();
        same((await t.books("斷電再開")).wins, a.wins, `${when} 時斷電，得主不見了`);
        same(await t.phase(), when === "won" ? "won" : "sealed", "回來要停在原來的地方");
        await two.close();
        now = null;
      }
    } finally {
      await now?.close().catch(() => {});
      // 只刪這支測試剛剛自己建的資料夾
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  },

  async 清掉之後備份裡也沒有名單() {
    const page = await web.open({ url: URL0, w: 1280, h: 720 });
    await homeReady(page);
    await page.type("甲甲甲\n乙乙乙", "#ld-roster");
    await page.type("頭獎", "#ld-prizes");
    await page.tap("=開始抽獎");
    const s = stageOf(page);
    await s.ready();
    const disk = () => page.ev("new Promise(d=>{const r=indexedDB.open('lucky-draw');r.onsuccess=()=>{const q=r.result.transaction('saved').objectStore('saved').getAll();q.onsuccess=()=>{r.result.close();d(JSON.stringify(q.result))}}})");
    await until(async () => (await disk()).includes("甲甲甲"), "第二份備份寫好");
    await page.tap("=離開");
    await page.tap("=結束這場");
    await page.tap("=連名單一起清掉");
    await until(async () => !/甲甲甲|乙乙乙/.test(await disk()), "備份也清掉");
    await page.go(`${URL0}?again=1`);
    await homeReady(page);
    await sleep(300);
    same(await page.ev("document.querySelector('#ld-roster').value"), "", "清掉的名單不能自己跑回來");
    noError(page);
    await page.end();
  },

  async 連點離開不會跳出網站() {
    const page = await web.open({ url: `${srv.base}/tools`, w: 1280, h: 720 });
    await until(() => page.ev("document.readyState==='complete'"), "總頁");
    await page.go(URL0);
    await homeReady(page);
    await page.tap("=先看範例怎麼抽");
    await stageOf(page).ready();
    await page.ev("(()=>{const b=[...document.querySelectorAll('.ld-stage button')].find(b=>b.innerText.includes('離開')||b.ariaLabel==='離開');b.click();b.click()})()");
    await sleep(1200);
    same(await page.ev("location.pathname"), "/lucky-draw", "連點離開，不能多退一頁");
    ok((await page.text()).includes("進行到一半"), "要回到準備頁");
    await page.end();
  },

  async 程式還沒載完就貼名單() {
    // 每支程式慢 1.5 秒：畫面已經看得到，但還不能動
    const slow = http.createServer((req, res) => setTimeout(() => http.get(srv.base + req.url, (r) => (res.writeHead(r.statusCode, r.headers), r.pipe(res))).on("error", () => res.destroy()), /\.js/.test(req.url) ? 1500 : 0));
    await new Promise((d) => slow.listen(0, "127.0.0.1", d));
    try {
      const page = await web.open({ url: `http://127.0.0.1:${slow.address().port}/lucky-draw` });
      await until(() => page.ev("!!document.querySelector('#ld-roster')"), "看得到格子");
      ok(!(await page.ev("Object.keys(document.querySelector('#ld-roster')).some(k=>k.startsWith('__react'))")), "這時候程式應該還沒到");
      await page.type("王小明\n陳怡君", "#ld-roster");
      await page.type("頭獎 機票", "#ld-prizes");
      await page.type("春酒", "#ld-title");
      await homeReady(page);
      await until(async () => (await page.text(".ld-check").catch(() => "")).includes("讀到 2 個人"), "先貼的名單有收進來");
      await page.tap("=開始抽獎");
      const s = stageOf(page);
      await s.ready();
      const p = await s.state();
      same([p.title, p.people.length, p.prizes[0].name], ["春酒", 2, "頭獎 機票"], "先貼的東西都要在");
      noError(page);
      await page.end();
    } finally {
      slow.closeAllConnections();
      slow.close();
    }
  },

  async 一直按空白鍵不會把獎抽光() {
    const [page, s] = await onStage(make(NAMES.join("\n"), "五獎\n四獎\n三獎\n二獎\n頭獎"));
    // 在頁面裡面按，才準。電腦太忙、中間隔超過 0.7 秒，就不算「一直按」，重來
    const mash = () => page.ev(`(async()=>{let last=performance.now(),worst=0;for(let i=0;i<18;i++){document.body.dispatchEvent(new KeyboardEvent('keydown',{key:i%2?'Enter':' ',code:i%2?'Enter':'Space',bubbles:true,cancelable:true}));await new Promise(d=>setTimeout(d,450));const now=performance.now();worst=Math.max(worst,now-last);last=now}return worst})()`);
    let had = 0;
    for (let i = 0; ; i++) {
      if ((await mash()) < 660) break;
      ok(i < 5, "電腦太忙，量不準，這條沒測到");
      if ((await s.phase()) === "won") {
        await sleep(1400);
        await s.next();
      }
      await sleep(800);
      had = (await s.state()).wins.length;
    }
    ok((await s.books("每半秒按一次")).wins.length <= had + 1, "一直按，最多抽掉一個獎");
    same(await s.phase(), "won", "得主要留在台上");
    had = (await s.state()).wins.length;
    await s.next();
    await s.once();
    same((await s.state()).wins.length, had + 1, "停一下再按，就要能繼續");
    noError(page);
    await page.end();
  },

  async 簡報筆按錯沒事() {
    const [page, s] = await onStage(make(NAMES.join("\n"), "三獎 禮券 ×2\n二獎 平板\n頭獎 機票"), { pace: "manual" });
    const look = async () => [(await s.state()).prizeId, (await s.state()).wins.length, await s.phase(), await page.text(".ld-go"), await page.ev("!!document.querySelector('dialog[open]')")];
    const wrong = async (when) => {
      const before = await look();
      for (const k of ["ArrowLeft", "ArrowUp", "PageUp", "b"]) {
        await page.key(k, 2);
        await sleep(60);
        same(await look(), before, `${when}按 ${k}，不能有動作`);
      }
    };
    // 往前的三種鍵都是抽，一次只抽一個獎
    for (const [i, k] of ["ArrowRight", "ArrowDown", "PageDown"].entries()) {
      await wrong("還沒抽，");
      await sleep(750);
      await page.key(k);
      await until(async () => (await s.phase()) !== "idle", `${k} 要開始抽`, 1500);
      await wrong("轉到一半，");
      await sleep(1400);
      await page.key(k); // 喊停
      await s.till("won");
      same((await s.books(k)).wins.length, i + 1, `按一次 ${k}，只能多一位得主`);
      await wrong("得主在台上，");
      if (i === 2) break;
      await sleep(1400);
      await page.key(k);
      await s.till("idle");
    }
    // 滑鼠剛按過「獎項」，焦點還在那顆按鈕上，往前鍵也是主持人的大按鈕
    const [two, t] = await onStage(make("甲\n乙", "頭獎"));
    await two.tap("=獎項");
    await two.key("Escape");
    await until(() => two.ev("!document.querySelector('dialog[open]')"), "關面板");
    await two.key("ArrowRight");
    await t.till("won");
    for (const x of [page, two]) {
      noError(x);
      await x.end();
    }
  },

  async 收起來的按鈕按Tab會出現() {
    const [page] = await onStage(make("甲\n乙", "頭獎"));
    await until(() => page.ev("document.querySelector('.ld-stage').dataset.quiet!==undefined"), "按鈕自己收起來", 6000);
    await page.key("Tab");
    await until(() => page.ev("getComputedStyle(document.querySelector('.ld-bar')).opacity==='1'&&!!document.activeElement.closest('.ld-bar')"), "按鈕要看得到", 3000);
    await page.end();
  },

  async 獎名改一半就關掉也有存到() {
    for (const how of ["Escape", "Enter", "旁邊"]) {
      const [page, s] = await onStage(make("甲\n乙", "頭獎\n二獎"));
      await page.key("p");
      await page.type("頭獎 沖繩機票", ".ld-prizes li:first-child input");
      if (how === "旁邊") await page.tapAt(5, 5);
      else await page.key(how);
      await sleep(150);
      same((await s.state()).prizes[0].name, "頭獎 沖繩機票", `按 ${how}，改的字要留著`);
      noError(page);
      await page.end();
    }
  },

  async 同名不同人和標題列() {
    const page = await web.open({ url: URL0, w: 1280, h: 720, init: seed(null) });
    await homeReady(page);
    const seen = () => page.ev("[...document.querySelectorAll('.ld-names > span')].map(e=>e.innerText.replace(/\\s+/g,''))");
    await page.type("王小明、陳怡君、陳怡君、林志豪", "#ld-roster");
    await page.tap("=不是，他們同名不同人");
    await sleep(100);
    same(await seen(), ["王小明", "陳怡君第1位", "陳怡君第2位", "林志豪"], "寫在同一行也要能分開");
    // 兩位都能改成部門
    for (const [i, tag] of [[0, "業務部"], [1, "會計部"]]) {
      await page.ev(`(()=>{const e=document.querySelectorAll('.ld-same input')[${i}];e.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'${tag}');e.dispatchEvent(new Event('input',{bubbles:true}));e.blur()})()`);
      await sleep(100);
    }
    same(await seen(), ["王小明", "陳怡君業務部", "陳怡君會計部", "林志豪"], "兩位都要改得到");
    await page.type("時間戳記\t您的姓名\t部門\n2026/12/1\t王小明\t業務\n2026/12/2\t陳怡君\t會計", "#ld-roster");
    await sleep(100);
    same(await seen(), ["王小明", "陳怡君"], "表單的標題不能變成參加者");
    await page.type("二獎 氣炸鍋 2台\n普獎 禮券 二十名", "#ld-prizes");
    await sleep(100);
    ok((await page.text("#ld-setup")).includes("先算 1 位。要抽 2 位"), "看不準的名額要提醒");
    ok((await page.text(".ld-preview")).includes("20 位"), "二十名是 20 位");
    noError(page);
    await page.end();
  },

  async 彩排完從頭抽老闆不會跑回來() {
    const [page, s] = await onStage(P.setOut(make("老闆\n甲\n乙", "頭獎"), "p1", true));
    await s.once();
    await page.tap("=離開");
    await page.tap("=同一份名單，從頭抽");
    ok((await page.text("[role=alertdialog]")).includes("設成不抽的 1 位，還是不抽"), "要說清楚");
    await page.tap("=清掉得主，從頭抽");
    await s.ready();
    const p = await s.books("從頭抽");
    same([p.wins.length, P.pool(p).map((x) => x.name)], [0, ["甲", "乙"]], "老闆還是不抽");
    await page.end();
  },

  async 手機橫著點進來第一眼() {
    for (const [w, h] of [[844, 390], [667, 375], [568, 320]]) {
      const page = await web.open({ url: URL0, w, h, mobile: true });
      await homeReady(page);
      const out = await page.ev("[...document.querySelectorAll('.ld-hero-text > div > *, .ld-hero-art p')].filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.bottom>innerHeight}).map(e=>e.innerText)");
      same(out, [], `${w}×${h} 有東西被切掉`);
      await page.end();
    }
  },

  async 內建瀏覽器不給複製和下載() {
    const [page, s] = await onStage(make("甲君\n乙君\n丙君", "頭獎"), { w: 390, h: 664, mobile: true, ua: IPHONE, init: "Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true});document.execCommand=()=>false;" });
    await page.tap(".ld-go");
    await s.till("won", 20000);
    await page.tap("=得獎");
    await page.tap("=複製得獎名單");
    const p = await s.state();
    const box = await until(() => page.ev("document.querySelector('.ld-take textarea')?.value"), "不能複製就把字列出來");
    ok(box.includes(P.personOf(p, p.wins[0].personId).name), "列出來的要有得主");
    ok((await page.ev("getComputedStyle(document.querySelector('.ld-take textarea')).userSelect")) !== "none", "要能長按選取");
    await page.tap("=存成 Excel");
    ok((await until(() => page.text(".ld-take p"), "下載後的提醒")).includes("改用「複製得獎名單」"), "下載沒反應時，要說怎麼辦");
    await page.end();
  },

  async 得獎名單帶得走() {
    const [page, s] = await onStage(make("甲君\t業務\n甲君\t會計\n乙君\t倉管", "禮券 ×2"), { init: `Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied=t}},configurable:true});const mk=URL.createObjectURL;URL.createObjectURL=b=>{b.text().then(t=>window.__csv=t);return mk(b)};` });
    await page.tap("=多抽一位");
    await s.once();
    const p = await s.state();
    await page.key("l");
    await page.tap("=複製得獎名單");
    const text = await until(() => page.ev("window.__copied"), "複製");
    for (const w of p.wins) ok(text.includes(P.nameTag(P.personOf(p, w.personId))), "複製的文字少了人");
    await page.tap("=存成 Excel");
    const csv = await until(() => page.ev("window.__csv"), "存檔");
    for (const w of p.wins) ok(csv.includes(P.personOf(p, w.personId).name), "檔案少了人");
    noError(page);
    await page.end();
  },
};

let list = Object.entries(tests).filter(([n]) => !ONLY || n.includes(ONLY));
if (OF > 1) list = list.filter((_, i) => i % OF === SHARD - 1);
let bad = 0;
const t0 = Date.now();
// 一個瀏覽器，同時最多六頁，免得把電腦拖慢、量到的時間不準
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let job; (job = list.shift()); ) {
      const [name, run] = job;
      const t = Date.now();
      try {
        const say = await run();
        console.log(`✓ ${name}（${((Date.now() - t) / 1000).toFixed(1)} 秒）${say ? "\n    " + say.join("\n    ") : ""}`);
      } catch (e) {
        bad++;
        console.log(`✗ ${name}\n    ${e.message}`);
      }
    }
  }),
);
await web.close();
srv.stop();
console.log(`${bad ? `${bad} 項沒過` : "全部通過"}，${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
process.exit(bad ? 1 : 0);
