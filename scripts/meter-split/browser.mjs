// 「共用電表分電費」的實際操作檢查：真的打開網頁打字、亂點、連點、重整、斷線。
// 先 npx next build，再 node scripts/preview.mjs 4361，然後：
//   PLAYWRIGHT=<playwright 的 index.mjs> node scripts/meter-split/browser.mjs [chromium|webkit|firefox|all] [只跑名稱含這幾個字的]
// 部落格本身沒有裝 Playwright，用別處裝好的就行。每一項都是全新的瀏覽器環境，同時跑，全部約一分鐘。
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const pw = await import(process.env.PLAYWRIGHT ? pathToFileURL(path.resolve(process.env.PLAYWRIGHT)).href : pathToFileURL(createRequire(import.meta.url).resolve("playwright")).href);
const BASE = process.env.BASE ?? "http://127.0.0.1:4361";
const URL_ = `${BASE}/meter-split`;
const which = process.argv[2] ?? "chromium";
const only = process.argv[3] ?? "";
const LINE = {
  ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.9.0",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/137.0.0.0 Mobile Safari/537.36 Line/15.9.0/IAB",
};
const PHONE = { width: 390, height: 844 };

class Miss extends Error {}
const eq = (got, want, what) => { const [a, b] = [got, want].map((x) => JSON.stringify(x)); if (a !== b) throw new Miss(`${what}：應該是 ${b}，實際 ${a}`); };
const ok = (v, what) => { if (!v) throw new Miss(what); };

// ── 畫面上的動作 ──────────────────────────────────────

const id = (f) => `#ms-${f.replaceAll(".", "-")}`;
const fill = async (p, o) => { for (const [f, v] of Object.entries(o)) await p.locator(id(f)).fill(v); };
const mode = (p, v) => p.locator(`.ms-mode label:has(input[value=${v}])`).click();
const share = (p, v) => p.locator(`.ms-shares label:has(input[value=${v}])`).click();
const room = (p, n) => p.locator("fieldset.ms-room").nth(n - 1);
const chip = (p, n, name) => room(p, n).locator(".ms-chip", { hasText: name }).click();
const pays = (p) => p.locator(".ms-pay-yuan").evaluateAll((l) => l.map((e) => Number(e.firstChild.textContent.replaceAll(",", ""))));
const text = (p) => p.locator("#ms-text").innerText();
const todo = (p) => p.locator(".ms-todo").allInnerTexts();
const active = (p) => p.evaluate(() => document.activeElement?.id ?? "");
const side = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const copied = (p) => p.evaluate(() => window.__copied);
const copy = async (p) => { await p.locator(".ms-copy").click(); await p.getByText("複製好了").waitFor(); return (await copied(p)).at(-1); };
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("meter-split:v1")));
const total = (l) => l.reduce((t, n) => t + n, 0);
const gone = () => new Promise((r) => setTimeout(r, 650)); // 大動作 0.6 秒內連點只算一次

/** 只看貼出去的文字：每人金額、算式的答案、合計 */
function read(t) {
  const part = (name) => t.split("\n\n").find((b) => b.startsWith(`■ ${name}`))?.split("\n").slice(1) ?? [];
  const num = (s) => Number(s.replaceAll(",", ""));
  const people = part("每人付多少").filter((l) => !/^(合計|※)/.test(l)).map((l) => { const m = /^(.+?) ([\d,]+) 元/.exec(l); return [m[1], num(m[2])]; });
  const exact = [...part("換成錢"), ...part("怎麼算")].flatMap((l) => { const m = /＝([\d,]+(?:\.\d+)?)…?$/.exec(l); return m ? [num(m[1])] : []; });
  return { people, exact, sum: num(/合計 ([\d,]+) 元/.exec(t)[1]), diff: part("跟上一版差多少") };
}
function reconcile(t, amount) {
  const r = read(t);
  eq(r.sum, amount, "LINE 文字的合計");
  eq(total(r.people.map((x) => x[1])), amount, "LINE 文字每個人加起來");
  r.people.forEach(([n, v], i) => ok(v - r.exact[i] > -1 && v - r.exact[i] < 1, `${n} 的 ${v} 元跟算式 ${r.exact[i]} 差超過 1 元`));
  return r;
}

/** 三個人：阿明 1204→1384、小美 880→980、阿德 50→70；帳單 1,000 元 320 度 */
const three = { amount: "1000", kwh: "320", "r1.name": "阿明", "r1.prev": "1204", "r1.curr": "1384", "r2.name": "小美", "r2.prev": "880", "r2.curr": "980", "r3.name": "阿德", "r3.prev": "50", "r3.curr": "70" };
const OCT = { start: "2026-10-15", end: "2026-12-14" };

// ── 每一項 ────────────────────────────────────────────
// [名稱, 做什麼, 開網頁的設定]

const CASES = [
  ["三人平分 1,000 元", async (p) => {
    await mode(p, "even");
    await fill(p, { amount: "1000", "r1.name": "阿明", "r2.name": "小美", "r3.name": "阿德" });
    eq(await pays(p), [334, 333, 333], "每人");
    const box = await p.locator(".ms-odd").innerText();
    ok(/還差 1 元/.test(box) && /小數一樣大/.test(box) && /阿明多付 1 元/.test(box), `畫面沒說清楚零頭：${box}`);
    const t = await copy(p);
    ok(/阿明、小美、阿德的小數一樣大，照名單順序補，所以阿明多付 1 元/.test(t), `LINE 沒說清楚零頭：${t}`);
    reconcile(t, 1000);
    await p.locator(".ms-select").selectOption({ label: "小美" });
    eq(await pays(p), [333, 334, 333], "改從小美開始補");
    ok(/說好這次從小美開始/.test(await text(p)), "LINE 沒寫說好從小美開始");
    return "334、333、333；改從小美開始變 333、334、333";
  }],
  ["用量不一樣，跟手算的一樣", async (p) => {
    await fill(p, three);
    // 公電 320−180−100−20＝20 度，三人各 1/3。1000÷320＝3.125；(180＋6.666…)×3.125＝583.33、333.33、83.33
    eq(await pays(p), [584, 333, 83], "每人");
    ok((await p.locator(".ms-legend").innerText()).includes("公電 20 度"), "公電不是 20 度");
    reconcile(await copy(p), 1000);
    await share(p, "use"); // 照用量：180/300、100/300、20/300 → 600、333.33、66.67
    eq(await pays(p), [600, 333, 67], "公電照用量分");
    await share(p, "days");
    await room(p, 2).getByRole("button", { name: "多一個人" }).click(); // 4 份：(180＋5)、(100＋10)、(20＋5) → 578.125、343.75、78.125
    eq(await pays(p), [578, 344, 78], "小美那間住兩個人");
    ok((await text(p)).includes("小美 344 元（2 人平分，每人 172 元）"), "兩人同住沒寫每人多少");
    return "584／333／83；照用量 600／333／67；兩人同住 578／344／78";
  }],
  ["換過表，新舊兩段相加", async (p) => {
    await fill(p, three);
    await chip(p, 3, "換過表");
    await fill(p, { "r3.prev": "2210", "r3.oldEnd": "2220", "r3.newStart": "0", "r3.curr": "10" });
    eq(await pays(p), [584, 333, 83], "10＋10＝20 度，跟沒換表一樣");
    ok((await text(p)).includes("阿德 舊表 2210→2220、新表 0→10＝20 度（實抄，換過表，兩段相加）"), "LINE 沒寫兩段");
    await fill(p, { "r3.oldEnd": "2200" });
    await p.locator(id("amount")).focus();
    await p.locator(id("r3.oldEnd-say")).waitFor();
    ok((await todo(p))[0].includes("比上期 2210 還小"), "舊表倒退沒指出來");
    return "2210→2220、0→10 共 20 度";
  }],
  ["同一期有人漏抄又有人搬走，補回讀數再貼一次", async (p) => {
    // 真的度數：阿明 180、小美（住到 11/14）78、阿德 222，帳單 620 → 公電 140
    await fill(p, { amount: "3280", kwh: "620", ...OCT, "r1.name": "阿明", "r2.name": "小美", "r2.prev": "880", "r2.curr": "958", "r3.name": "阿德", "r3.prev": "2000", "r3.curr": "2222" });
    await chip(p, 1, "沒抄到");
    await chip(p, 2, "沒住滿");
    await fill(p, { "r2.to": "2026-11-14" });
    // 估：其他房 300 度 ÷ 92 人天 × 61 ＝ 198.9；公電只剩 620−78−222−198.9＝121.1
    const bar = await p.locator(".ms-legend").innerText();
    ok(bar.includes("198.9 度") && bar.includes("公電 121.1 度"), `估算沒有先扣掉：${bar}`);
    const one = await copy(p), a = reconcile(one, 3280);
    ok(one.includes("620−198.9−78−222＝121.1 度（估的度數已經先扣掉，不會再收一次）"), "LINE 沒寫估的先扣");
    ok(/※ 阿明的度數有估算/.test(one), "LINE 沒標估算");
    await chip(p, 1, "沒抄到");
    await fill(p, { "r1.prev": "1204", "r1.curr": "1384" });
    await p.getByText("跟你上次複製的那一版比").waitFor();
    const two = await copy(p), b = reconcile(two, 3280);
    ok(two.startsWith("【電費分帳・更正版】") && two.includes("620−180−78−222＝140 度") && !two.includes("※"), "更正版不對");
    const diff = b.people.map(([, v], i) => v - a.people[i][1]);
    eq(total(diff), 0, "多退少補加起來");
    b.people.forEach(([n, v], i) => { if (diff[i]) ok(b.diff.some((l) => l.startsWith(`${n} ${a.people[i][1].toLocaleString("en-US")}→${v.toLocaleString("en-US")} 元`)), `${n} 的差額沒寫或寫錯：${b.diff}`); });
    await p.reload();
    await p.locator("#ms-text").waitFor();
    eq(await text(p), two, "重整後那段話");
    return `估 198.9、公電 121.1 → 補回 180、公電 140；${a.people.map((x) => x[1])} → ${b.people.map((x) => x[1])}，差 ${diff}`;
  }],
  ["中途換人：先照天數拆，填了交接讀數改照讀數", async (p) => {
    await fill(p, { ...three, ...OCT });
    await chip(p, 2, "中途換人");
    await fill(p, { "r2.to": "2026-11-14", "r2.next.name": "阿芬" });
    eq(await p.locator(id("r2.next.from")).inputValue(), "2026-11-15", "後來的人自動接隔天");
    ok(/交接那天沒抄表，照 31 天比 30 天拆：小美 50.8 度、阿芬 49.2 度（估算）/.test(await text(p)), "沒照天數拆");
    await fill(p, { "r2.next.hand": "960" });
    ok(/照交接那天的讀數拆：小美 80 度、阿芬 20 度（實抄）/.test(await text(p)), "沒照交接讀數拆");
    reconcile(await text(p), 1000);
    await fill(p, { "r2.next.hand": "99" });
    await p.locator(id("amount")).focus();
    await p.locator(".ms-dock .ms-go", { hasText: "帶我去改" }).click();
    eq(await active(p), "ms-r2-next-hand", "帶到交接讀數");
    return "50.8／49.2（估算）→ 80／20（實抄）";
  }],
  ["資料對不起來，帶到要改的那一格", async (p) => {
    await fill(p, { ...three, ...OCT });
    const cases = [
      [{ "r2.curr": "100" }, "ms-r2-curr", "比上期 880 還小", { "r2.curr": "980" }],
      [{ kwh: "200" }, "ms-kwh", "還多 100 度", { kwh: "320" }],
      [{ end: "2026-09-01" }, "ms-end", "結束比開始還早", { end: OCT.end }],
      [{ amount: "12.5" }, "ms-amount", "帳單金額是整數", { amount: "1000" }],
      [{ "r1.prev": "abc" }, "ms-r1-prev", "只能填數字", { "r1.prev": "1204" }],
      [{ kwh: "-5" }, "ms-kwh", "不能是負數", { kwh: "320" }],
    ];
    for (const [wrong, where, says, right] of cases) {
      await fill(p, wrong);
      await p.locator(id("r3.name")).focus();
      ok((await todo(p)).some((x) => x.includes(says)), `沒說「${says}」：${await todo(p)}`);
      eq(await p.locator(".ms-pay").count(), 0, "對不起來時不該有金額");
      await p.locator(".ms-dock .ms-go").click();
      eq(await active(p), where, `「${says}」帶去哪一格`);
      await fill(p, right);
      eq(await pays(p), [584, 333, 83], "改回來就好了");
    }
    return `${cases.length} 種都帶對地方，改回來金額就回來`;
  }],
  ["各房加起來比帳單多，說好才照比例分", async (p) => {
    await fill(p, { ...three, kwh: "290" });
    await p.getByRole("button", { name: "都沒抄錯，照比例分" }).click();
    eq(await pays(p), [600, 333, 67], "照 180：100：20");
    ok(/這期不另外算公電/.test(await text(p)), "LINE 沒說明");
    await fill(p, { "r3.curr": "71" });
    ok((await todo(p))[0]?.includes("還多 11 度"), "數字變了沒有重新問");
    return "600／333／67；改一格就重新問";
  }],
  ["這期估過的，下期抄到不會再收一次", async (p) => {
    await fill(p, { ...three, kwh: "600" });
    await chip(p, 1, "沒抄到");
    await room(p, 1).getByText("大家談好一個度數").click();
    await fill(p, { "r1.est": "150" });
    await p.getByRole("button", { name: "換到下一期" }).click();
    eq(await p.locator(id("r1.prev")).inputValue(), "1354", "上期讀數＝1204＋150");
    ok((await room(p, 1).innerText()).includes("不會再收一次"), "沒說明為什麼是 1354");
    eq([await p.locator(id("r2.prev")).inputValue(), await p.locator(id("r2.curr")).inputValue(), await p.locator(id("amount")).inputValue()], ["980", "", ""], "其他格");
    await fill(p, { amount: "2000", kwh: "500", "r1.curr": "1500", "r2.curr": "1100", "r3.curr": "100" });
    ok((await text(p)).includes("阿明 1354→1500＝146 度（實抄，上期讀數含之前估過的 150 度）"), "LINE 沒寫");
    await fill(p, { "r1.curr": "1300" });
    await p.locator(id("amount")).focus();
    ok((await todo(p))[0].includes("多收的 54 度另外退給阿明"), "估太多沒說怎麼辦");
    return "150＋146＝296 度，等於 1204→1500";
  }],
  ["按下去的瞬間跳出錯誤，按鈕不會跑掉", async (p) => {
    await fill(p, three);
    await p.locator(id("r2.curr")).fill("100"); // 游標還在格子裡，錯誤還沒說
    const b = room(p, 2).locator(".ms-chip", { hasText: "換過表" });
    await b.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
    let at = await b.boundingBox(); // 等畫面捲完、停穩了才按
    for (let was = -1; was !== at.y; at = await b.boundingBox()) { was = at.y; await p.waitForTimeout(150); }
    await p.mouse.move(at.x + at.width / 2, at.y + at.height - 6);
    await p.mouse.down();
    await p.waitForTimeout(250);
    await p.mouse.up();
    await p.locator(id("r2.oldEnd")).waitFor({ timeout: 2000 });
    return "按住 0.25 秒再放開也按得到";
  }, { hover: true }],
  ["連點兩下", async (p) => {
    await p.locator(".ms-link").dblclick(); // 看範例的位置馬上變成清空
    eq(await p.locator(id("amount")).inputValue(), "3280", "看範例連點，不該又被清空");
    await gone();
    await room(p, 1).locator(".ms-x").dblclick(); // 刪掉後下一間會補上來
    eq(await p.locator("fieldset.ms-room").count(), 2, "刪一間連點，只刪一間");
    await p.getByRole("button", { name: "復原" }).click();
    eq(await p.locator("fieldset.ms-room").count(), 3, "復原");
    await chip(p, 1, "沒抄到"); await chip(p, 1, "沒抄到");
    eq(await p.locator(id("r1.curr")).inputValue(), "1384", "沒抄到按開又按掉，讀數還在");
    await p.locator(".ms-copy").dblclick();
    await p.getByText("複製好了").waitFor();
    const [a, b] = (await copied(p)).slice(-2);
    eq(a, b, "複製連點，兩次一樣");
    await gone();
    const before = await pays(p);
    await p.getByRole("button", { name: "換到下一期" }).dblclick();
    eq((await saved(p)).form.start, "2026-12-15", "換到下一期連點，只換一期");
    await p.locator(".ms-undo").click();
    eq(await pays(p), before, "復原回上一期");
    await gone();
    await p.locator(".ms-link").dblclick();
    eq(await p.locator(id("amount")).inputValue(), "", "清空連點，不該又跑出範例");
    await p.locator(".ms-undo").click();
    eq(await pays(p), before, "清空也能復原");
    return "範例、刪掉、複製、換期、清空都只算一次，也都能復原";
  }],
  ["重整、上一頁、下一頁，填的都在", async (p) => {
    await fill(p, three);
    const t = await text(p);
    await p.reload();
    await p.locator("#ms-text").waitFor();
    eq(await text(p), t, "重整後");
    await p.locator(".ms-head a").click();
    await p.waitForURL(/\/tools$/);
    await p.goBack();
    await p.locator("#ms-text").waitFor();
    eq(await text(p), t, "去工具總頁再回來");
    await p.goForward(); await p.waitForURL(/\/tools$/);
    await p.goBack(); await p.locator("#ms-text").waitFor();
    eq(await text(p), t, "再來一次");
    return "重整、回工具總頁、上一頁、下一頁都還在";
  }],
  ["亂點亂打 1,500 下", async (p) => {
    const r = await p.evaluate(async () => {
      let seed = 20261223;
      const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      const words = ["", "0", "1", "100", "320", "1000", "99999999", "-3", "1.5", "0.01", "abc", "１２３", "1,234", "🐱", "👨‍👩‍👧‍👦", " ", "1e9", "<b>x</b>", "阿明", "=1+1", "%", "\u202E倒過來", "9".repeat(30)];
      const days = ["", "2026-10-15", "2026-11-14", "2026-12-14", "2025-01-01", "2026-12-31"];
      const bad = [];
      let results = 0;
      const wait = () => new Promise((r) => setTimeout(r));
      for (let i = 0; i < 1500; i++) {
        const all = [...document.querySelectorAll(".ms button:not(:disabled), .ms input, .ms select")];
        const el = all[rnd(all.length)];
        if (el.tagName === "INPUT" && el.dataset.f) {
          el.focus();
          const list = el.type === "date" ? days : words;
          set.call(el, list[rnd(list.length)]);
          el.dispatchEvent(new Event("input", { bubbles: true }));
        } else if (el.tagName === "SELECT") {
          el.selectedIndex = rnd(el.options.length);
          el.dispatchEvent(new Event("change", { bubbles: true }));
        } else el.click();
        // 三不五時整組填對，才會一直有金額可以對
        if (i % 25 === 0) for (const x of document.querySelectorAll(".ms input[data-f]")) {
          const f = x.dataset.f, v = f === "amount" ? String(1 + rnd(9000)) : f === "kwh" ? "5000" : f === "start" ? days[1] : f === "end" ? days[3] : /prev|newStart/.test(f) ? "100" : /curr|oldEnd/.test(f) ? String(100 + rnd(300)) : f.endsWith(".to") ? days[2] : f.endsWith("next.from") ? "2026-11-15" : f.endsWith(".est") ? "50" : f.endsWith(".hand") || f.endsWith(".from") ? "" : null;
          if (v !== null) { set.call(x, v); x.dispatchEvent(new Event("input", { bubbles: true })); }
        }
        await wait();
        const list = [...document.querySelectorAll(".ms-pay-yuan")].map((e) => Number(e.firstChild.textContent.replaceAll(",", "")));
        if (list.length) {
          results++;
          const bill = Number(document.querySelector("#ms-amount").value.normalize("NFKC").replace(/[^\d.]/g, ""));
          const sum = list.reduce((a, b) => a + b, 0);
          const said = Number(/合計 ([\d,]+) 元/.exec(document.querySelector("#ms-text").textContent)[1].replaceAll(",", ""));
          if (sum !== bill || said !== bill) bad.push([i, bill, sum, said]);
          if (/NaN|undefined|null|Infinity/.test(document.querySelector("#ms-text").textContent)) bad.push([i, "怪字"]);
        }
        if (!document.querySelector(".ms-room")) bad.push([i, "房間全不見了"]);
      }
      return { bad: bad.slice(0, 5), results };
    });
    eq(r.bad, [], "亂點後金額對不起來");
    ok(r.results > 100, `有算出金額的只有 ${r.results} 次，亂點沒測到重點`);
    ok((await side(p)) <= 0, "亂點後畫面左右會滑動");
    await p.reload();
    await p.locator(".ms-room").first().waitFor();
    return `其中 ${r.results} 次有金額，每次加起來都等於帳單`;
  }, { share: "ok" }],
  ["超長名字、表情符號、空白、同名", async (p) => {
    await fill(p, { ...three, "r1.name": "超級無敵長的名字測試看看會不會爆版面啊啊", "r2.name": "👨‍👩‍👧‍👦🐱⚡", "r3.name": "   " });
    ok((await side(p)) <= 0, `左右會滑動 ${await side(p)}px`);
    ok((await text(p)).includes("第 3 間 83 元"), "空白名字沒有補上順序");
    // 每一種面板都打開，名字又是沒有空格的長英文，也不能撐開畫面
    for (const names of ["W".repeat(20), "啊".repeat(20)]) {
      await fill(p, { "r1.name": names, "r2.name": names, "r3.name": names });
      for (const [n, c] of [[1, "沒住滿"], [2, "中途換人"], [3, "沒抄到"]]) { await chip(p, n, c); ok((await side(p)) <= 0, `名字很長，按「${c}」後左右會滑動`); }
      await fill(p, { "r2.next.name": names });
      ok((await side(p)) <= 0, "後來的人名字很長，左右會滑動");
      await gone(); // 拿掉「中途換人」也算大動作，太快按第二次會被當成連點
      for (const [n, c] of [[1, "沒住滿"], [2, "中途換人"], [3, "沒抄到"]]) await chip(p, n, c);
    }
    await fill(p, { "r1.name": "阿明", "r2.name": "阿明", "r3.name": "Supercalifragilisti" });
    ok(/阿明\(1\) 584 元\n阿明\(2\) 333 元/.test(await text(p)), "同名沒有分開");
    ok((await side(p)) <= 0, "很長的英文會撐開畫面");
    for (let i = 0; i < 12; i++) { const b = p.getByRole("button", { name: "加一間" }); if (await b.count()) await b.click(); }
    eq(await p.locator("fieldset.ms-room").count(), 12, "最多 12 間");
    ok((await side(p)) <= 0, "12 間時左右會滑動");
    return "320 寬也不會左右滑動，同名標 (1)(2)";
  }, { size: { width: 320, height: 568 } }],
  ["全形數字、逗號、單位、很大的數字", async (p) => {
    await fill(p, { ...three, amount: "ＮＴ$１，０００元", kwh: "320 度", "r1.curr": "1,384" });
    eq(await pays(p), [584, 333, 83], "每人");
    await fill(p, { amount: "99999999", kwh: "99999999" });
    eq(total(await pays(p)), 99999999, "很大的帳單");
    ok((await side(p)) <= 0, "很大的數字撐開畫面");
    return "照樣算得出來";
  }, { size: { width: 320, height: 568 } }],
  ["網路很慢：畫面還沒接上就先打字", async (p, c) => {
    let open; const gate = new Promise((r) => { open = r; });
    await c.route(/\/_next\/static\/.*\.js/, async (r) => { await gate; await r.continue(); });
    await p.goto(URL_, { waitUntil: "commit" });
    await p.locator(id("amount")).fill("1000");
    await fill(p, { "r1.name": "阿明" });
    await p.locator(".ms-mode label").nth(1).click();
    open();
    await p.locator("#ms-text").waitFor();
    eq(await pays(p), [334, 333, 333], "先打的字、先選的都留著");
    eq(await p.locator(id("r1.name")).inputValue(), "阿明", "名字");
    return "先打的金額、名字、選項都有留住";
  }, { stay: true }],
  ["斷線後照樣能算、能複製", async (p, c) => {
    await c.setOffline(true);
    await fill(p, three);
    eq(await pays(p), [584, 333, 83], "斷線後");
    await copy(p);
    await c.setOffline(false);
    return "打開後斷線，計算和複製都不受影響";
  }],
  ["只用鍵盤", async (p) => {
    await p.locator(id("amount")).focus();
    for (const v of ["1000", "320", "", "", "阿明", "1204", "1384", "小美", "880", "980", "阿德", "50", "70"]) { if (v) await p.keyboard.type(v); await p.keyboard.press("Enter"); }
    eq(await pays(p), [584, 333, 83], "Enter 一路跳到底");
    ok(await p.evaluate(() => document.activeElement.textContent === "每人付多少"), "最後沒有停在結果");
    await p.locator(".ms-shares input:checked").focus();
    await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight");
    eq(await pays(p), [600, 333, 67], "方向鍵換分法");
    await p.locator(".ms-copy").focus();
    await p.keyboard.press("Enter");
    await p.getByText("複製好了").waitFor();
    return "Enter 跳格、方向鍵選、Enter 複製";
  }],
  ["輸入法選字按 Enter 不會跳格", async (p) => {
    await p.locator(id("r1.name")).focus();
    await p.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true })));
    eq(await active(p), "ms-r1-name", "選字中按 Enter");
    return "游標留在原地";
  }],
  ["瀏覽器不給存資料", async (p) => {
    await fill(p, three);
    eq(await pays(p), [584, 333, 83], "不能存也要能算");
    await copy(p);
    return "照樣能算能複製，只是下次不會記得";
  }, { init: () => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("no", "SecurityError"); } }); } }],
  ["存的資料壞掉", async (p) => {
    eq(await p.locator("fieldset.ms-room").count(), 3, "回到空白的三間");
    await fill(p, three);
    eq(await pays(p), [584, 333, 83], "壞掉後重填");
    return "變回空白，不會整頁掛掉";
  }, { init: () => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem("meter-split:v1", '{"form":{"rooms":[{"id":7}],"amount":[]'); } } }],
  ["不能複製時，改成幫忙選起來", async (p) => {
    await fill(p, three);
    await p.locator(".ms-copy").click();
    await p.getByText("這個瀏覽器不讓網頁直接複製").waitFor();
    const picked = await p.evaluate(() => getSelection().toString());
    ok(picked.includes("【電費分帳】") && picked.includes("自己算算看"), "沒有選起整段");
    eq((await saved(p)).last, null, "沒複製成功就不該記成上一版");
    return "整段選好，提示長按複製";
  }, { clip: "deny" }],
  ["複製一直沒回應，一秒後改走別條路", async (p) => {
    await fill(p, three);
    await p.locator(".ms-copy").click();
    await p.locator(".ms-receipt [role=status]", { hasText: /長按/ }).waitFor({ timeout: 2500 });
    return "不會卡住";
  }, { clip: "hang" }],
  ["分享到別的 App：成功、取消、失敗", async (p) => {
    await fill(p, three);
    const b = p.getByRole("button", { name: "分享" });
    await b.click();
    ok((await p.evaluate(() => window.__shared.at(-1).text)).startsWith("【電費分帳】"), "分享內容不對");
    ok((await saved(p)).last, "分享成功要記成上一版");
    await p.evaluate(() => { window.__shareMode = "cancel"; });
    await fill(p, { amount: "1200" }); await b.click();
    eq((await saved(p)).last.amount, 1000, "取消不算貼出去");
    await p.evaluate(() => { window.__shareMode = "fail"; });
    await b.click();
    await p.getByText("複製好了").waitFor();
    return "取消不算數，失敗改成複製";
  }, { share: "ok" }],
  ["沒填日期又換了金額，不會自作主張說是更正版", async (p) => {
    await fill(p, three); await copy(p);
    await fill(p, { amount: "1500" });
    ok((await text(p)).startsWith("【電費分帳】\n"), "可能是下個月的帳單，不該先標更正版");
    await p.locator(".ms-diff input").check();
    ok((await text(p)).startsWith("【電費分帳・更正版】"), "勾了要一起貼");
    await p.locator(".ms-diff input").uncheck();
    await fill(p, { amount: "1000", "r3.curr": "60" });
    ok(await p.locator(".ms-diff").count(), "同一張帳單改讀數，要看得到差多少");
    return "金額變了先不標，勾選才貼";
  }],
  ["LINE 內建瀏覽器：第一屏、按鈕大小、字級", async (p) => {
    const m = async () => p.evaluate(() => {
      const small = [...document.querySelectorAll(".ms button, .ms input:not([type=radio]):not([type=checkbox]), .ms select, .ms-mode label, .ms-shares label, .ms-opt")].filter((e) => e.offsetParent).map((e) => [e.className || e.tagName, e.textContent.slice(0, 8), Math.round(e.getBoundingClientRect().height), Math.round(e.getBoundingClientRect().width)]).filter((x) => x[2] < 40 || x[3] < 40);
      const tiny = [...document.querySelectorAll(".ms *, .ms-below *")].filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.textContent.slice(0, 12));
      return { small, tiny, bottom: document.querySelector("#ms-amount").getBoundingClientRect().bottom, h: innerHeight };
    });
    const first = await m();
    ok(first.bottom <= first.h, `第一屏看不到金額格（${Math.round(first.bottom)} > ${first.h}）`);
    await p.locator(".ms-link").click();
    await chip(p, 1, "沒抄到"); await chip(p, 3, "中途換人");
    await fill(p, { "r3.to": "2026-11-20" });
    const all = await m();
    eq([all.small, all.tiny], [[], []], "太小的按鈕和字");
    ok((await side(p)) <= 0, "左右會滑動");
    const dock = await p.locator(".ms-dock").boundingBox();
    ok(dock.height < 72, `底下那條太高 ${dock.height}`);
    return `金額格在 ${Math.round(first.bottom)}/${first.h}，按鈕都有 40 以上`;
  }, { size: { width: 390, height: 664 }, ua: "android" }],
  ["LINE 內建瀏覽器，最小的手機", async (p) => {
    ok(await p.evaluate(() => document.querySelector("#ms-amount").getBoundingClientRect().bottom <= innerHeight), "第一屏看不到金額格");
    await p.locator(".ms-link").click();
    ok((await side(p)) <= 0, "左右會滑動");
    reconcile(await copy(p), 3280);
    return "320×568 第一屏看得到金額格";
  }, { size: { width: 320, height: 568 }, ua: "ios" }],
  ["橫放", async (p) => {
    await fill(p, three);
    ok((await side(p)) <= 0, "左右會滑動");
    await p.locator(".ms-dock .ms-go").click();
    // 等捲動停下來再量，電腦忙的時候半秒還捲不完
    const at = () => p.evaluate(() => document.querySelector("#ms-result").getBoundingClientRect().top);
    let top = await at();
    for (let i = 0, was = NaN; i < 30 && was !== top; i++) { was = top; await p.waitForTimeout(200); top = await at(); }
    ok(top >= 0 && top < 200, `看結果沒有帶到結果（${top}）`);
    ok((await p.locator(".ms-dock").boundingBox()).height < 72, "底下那條太高");
    await p.setViewportSize({ width: 390, height: 844 });
    eq(await pays(p), [584, 333, 83], "轉回來數字還在");
    return "844×390 能填能看，轉回來不會不見";
  }, { size: { width: 844, height: 390 } }],
  ["零頭每期換人補：連續三期都有 2 元零頭", async (p) => {
    await mode(p, "even");
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await fill(p, { amount: "1001" });
      seen.push(await pays(p));
      await p.getByRole("button", { name: "換到下一期" }).click();
      await gone();
    }
    eq(seen, [[334, 334, 333], [334, 333, 334], [333, 334, 334]], "三期下來每個人都多付 2 次");
    return "三期下來，每個人都是多付 2 次";
  }],
  ["沒有分表的人按「看範例」", async (p) => {
    await mode(p, "even");
    await p.getByRole("button", { name: "看範例" }).click();
    ok(await p.locator("input[name=ms-mode][value=even]").isChecked(), "被切到「每間有分表」了");
    eq(await pays(p), [1308, 664, 1308], "範例金額");
    return "看到的是沒有分表的例子：1,308／664／1,308";
  }],
  ["按錯「照比例分」可以反悔", async (p) => {
    await fill(p, { ...three, kwh: "250" });
    ok((await p.locator(".ms-over").innerText()).includes("1204.3 抄成 12043"), "沒提醒紅字那格是小數");
    await p.getByRole("button", { name: "都沒抄錯，照比例分" }).click();
    eq((await pays(p)).length, 3, "照比例分的金額");
    await p.getByRole("button", { name: "先不要，回去核對" }).click();
    eq((await pays(p)).length, 0, "反悔後不該還有金額");
    ok((await todo(p))[0].includes("還多 50 度"), "沒有回到要核對的那一條");
    return "回到「還多 50 度」，重新核對";
  }],
  ["帳單和「沒住滿」的說明", async (p) => {
    ok((await p.locator(".ms-bill").innerText()).includes("計費度數"), "沒說度數是帳單上的哪一格");
    await fill(p, three);
    await chip(p, 2, "沒住滿");
    ok((await room(p, 2).innerText()).includes("也會算在小美頭上"), "沒說空房間的電算誰的");
    return "寫了帳單上的格名，也說空著那幾天的電算在小美頭上";
  }],
  ["名字沒寫，複製前會提醒", async (p) => {
    await fill(p, { ...three, "r2.name": "" });
    ok((await p.locator(".ms-receipt").innerText()).includes("有 1 個名字還沒寫"), "沒提醒");
    await p.getByRole("button", { name: "去寫名字" }).click();
    eq(await active(p), "ms-r2-name", "帶到沒寫的那一格");
    await p.keyboard.type("小美");
    eq(await p.getByRole("button", { name: "去寫名字" }).count(), 0, "寫好了還在提醒");
    return "帶到第 2 間的名字格，寫好提醒就不見";
  }],
  ["按鈕不能複製，自己長按複製整段，之後也比得出差多少", async (p) => {
    await fill(p, three);
    await p.locator(".ms-copy").click();
    await p.getByText("這個瀏覽器不讓網頁直接複製").waitFor();
    // 長按選單的「複製」會對選起來的文字送出 copy 事件
    const press = () => p.evaluate(() => document.getElementById("ms-text").dispatchEvent(new ClipboardEvent("copy", { bubbles: true, cancelable: true })));
    await p.evaluate(() => { const s = getSelection(); const n = document.getElementById("ms-text").firstChild; s.setBaseAndExtent(n, 0, n, 6); });
    await press();
    eq((await saved(p)).last, null, "只複製一小段不算貼過");
    await p.evaluate(() => getSelection().selectAllChildren(document.getElementById("ms-text")));
    await press();
    await p.getByText("複製好了").waitFor();
    await fill(p, { "r3.curr": "80" });
    ok((await p.locator(".ms-diff").innerText()).includes("阿德 83→"), "沒有跟上一版比");
    return "整段才算，改數字後列得出差多少";
  }, { clip: "deny" }],
  ["日期打民國年、只填一天", async (p) => {
    await p.locator(id("start")).focus();
    await p.keyboard.type("10150115"); // 月、日、年
    if ((await p.inputValue(id("start"))) !== "0115-10-15") await fill(p, { start: "0115-10-15" });
    await p.locator(id("amount")).focus();
    await p.getByText("民國 115 年是 2026 年").first().waitFor();
    await fill(p, { start: "2026-10-15" });
    await p.getByText("再填「到」").waitFor();
    await fill(p, { end: "2026-12-14" });
    eq(await p.getByText("再填「到」").count(), 0, "兩天都填了還在提醒");
    return "115 會說是 2026 年；只填一天會說少哪一天";
  }],
  ["手機字體調到兩倍", async (p) => {
    await p.addStyleTag({ content: "html{font-size:32px!important}" });
    await p.locator(".ms-link").click();
    const hidden = await p.locator(".ms-box input, .ms-dial, .ms-date").evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.clientWidth < 150).map((e) => `${e.id} ${e.clientWidth}px`));
    eq(hidden, [], "這幾格填了看不到完整數字");
    await chip(p, 1, "沒抄到"); await chip(p, 2, "沒住滿"); await chip(p, 2, "中途換人");
    ok((await side(p)) <= 0, `左右會滑動 ${await side(p)}px`);
    return "390 寬不會左右滑動，每一格的數字都看得到";
  }],
  ["減少動態效果", async (p) => {
    eq(await p.evaluate(() => [...document.querySelectorAll(".ms *")].filter((e) => getComputedStyle(e).animationName !== "none").length), 0, "還在動的東西");
    return "全部停下來";
  }, { reduce: true }],
  ["房東那段：分開說、有原文、有查證日", async (p) => {
    const law = p.locator(".ms-law");
    const t = await law.innerText();
    for (const s of ["這是另一件事", "不判斷誰對誰錯", "當期每度平均電價", "每期電費總額", "沒申辦的，不能另外收", "租不到 30 天", "2024/7/15 起簽的", "2024/11/21 起簽的", "查證日 2026/12/23"]) ok(t.includes(s), `少了「${s}」`);
    ok(!/違法|違規|黑心/.test(t), "不該說誰違法");
    const q = law.locator("details");
    for (let i = 0; i < await q.count(); i++) await q.nth(i).locator("summary").click();
    ok((await law.innerText()).includes("每度電費不得超過該租賃標的電費單「當期每度平均電價」"), "原文沒打開");
    const links = await law.locator("a").evaluateAll((l) => l.map((a) => [new URL(a.href).hostname, a.target, a.rel]));
    ok(links.length >= 5 && links.every(([h, w, r]) => /\.moi\.gov\.tw$|^law\.moj\.gov\.tw$/.test(h) && w === "_blank" && r.includes("noopener")), `連結不對：${JSON.stringify(links)}`);
    ok((await side(p)) <= 0, "左右會滑動");
    return `${await q.count()} 段原文打得開，${links.length} 個連結都是內政部和全國法規資料庫`;
  }, { size: { width: 320, height: 568 } }],
  ["分享縮圖和標題", async (p) => {
    const og = await p.locator('meta[property="og:image"]').getAttribute("content");
    eq(new URL(og).pathname, "/images/meter-split/share.png", "縮圖路徑");
    eq((await p.request.get(BASE + new URL(og).pathname)).status(), 200, "縮圖打得開");
    ok((await p.title()).startsWith("共用電表分電費"), "標題");
    return "縮圖 200，標題正確";
  }],
];

// ── 開始跑 ────────────────────────────────────────────

async function prepare(browser, engine, o) {
  const c = await browser.newContext({
    locale: "zh-TW", viewport: o.size ?? PHONE, reducedMotion: o.reduce ? "reduce" : "no-preference",
    ...(engine === "firefox" ? {} : { isMobile: !o.hover, hasTouch: !o.hover }), ...(o.ua ? { userAgent: LINE[o.ua] } : {}),
  });
  c.setDefaultTimeout(Number(process.env.WAIT ?? 15000));
  // 剪貼簿和分享用假的，才看得到貼出去的內容、也才模擬得出失敗
  await c.addInitScript(({ clip, share }) => {
    window.__copied = []; window.__shared = []; window.__shareMode = "ok";
    const writeText = clip === "deny" ? () => Promise.reject(new Error("no")) : clip === "hang" ? () => new Promise(() => {}) : async (t) => { window.__copied.push(t); };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    if (clip) document.execCommand = () => false;
    Object.defineProperty(navigator, "share", { configurable: true, value: share ? async (d) => { if (window.__shareMode !== "ok") throw new DOMException("x", window.__shareMode === "cancel" ? "AbortError" : "NotAllowedError"); window.__shared.push(d); } : undefined });
  }, { clip: o.clip ?? "", share: o.share ?? "" });
  if (o.init) await c.addInitScript(o.init);
  return c;
}

async function run(engine) {
  const browser = await pw[engine].launch({ args: engine === "chromium" ? ["--mute-audio"] : [], firefoxUserPrefs: { "media.volume_scale": "0.0" } });
  const todoList = CASES.filter(([n]) => n.includes(only));
  const out = [];
  const worker = async () => {
    for (let job; (job = todoList.shift());) {
      const [name, fn, o = {}] = job;
      const c = await prepare(browser, engine, o);
      const p = await c.newPage();
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => m.type() === "error" && !/Failed to load resource|net::ERR|NS_ERROR|access control checks|due to access/i.test(m.text()) && errors.push(m.text().slice(0, 200)));
      let res;
      try {
        if (!o.stay) { await p.goto(URL_, { waitUntil: "load" }); await p.waitForFunction(() => { const e = document.querySelector("#ms-amount"); return e && Object.keys(e).some((k) => k.startsWith("__reactProps")); }); await p.waitForTimeout(80); }
        res = { name, ok: true, note: await fn(p, c) };
        if (errors.length) res = { name, ok: false, note: `網頁錯誤：${errors[0]}` };
      } catch (e) {
        res = { name, ok: false, note: (e instanceof Miss ? e.message : e.message.split("\n").slice(0, 3).join(" ")).slice(0, 500) };
      }
      out.push(res);
      if (process.env.LIVE) console.error(engine, Math.round((Date.now() - t0) / 1000), res.ok ? "✓" : "✗", name, res.ok ? "" : res.note);
      await c.close();
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.TABS ?? 5) }, worker));
  await browser.close();
  return out;
}

const t0 = Date.now();
const engines = which === "all" ? ["chromium", "webkit", "firefox"] : [which];
const all = await Promise.all(engines.map(async (e) => [e, await run(e)]));
let bad = 0;
for (const [e, list] of all) {
  console.log(`\n${e}：${list.filter((r) => r.ok).length}/${list.length}`);
  for (const r of list.sort((a, b) => CASES.findIndex((c) => c[0] === a.name) - CASES.findIndex((c) => c[0] === b.name))) { if (!r.ok) bad++; console.log(`${r.ok ? "✓" : "✗"} ${r.name} — ${r.note}`); }
}
console.log(`\n${bad ? `${bad} 項沒過` : "全部通過"}，${Math.round((Date.now() - t0) / 1000)} 秒`);
process.exit(bad ? 1 : 0);
