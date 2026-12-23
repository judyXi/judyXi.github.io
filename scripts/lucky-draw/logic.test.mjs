// 轉桌抽獎的規則檢查，不用開瀏覽器：node --test scripts/lucky-draw/logic.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import "./load-ts.mjs";

const { parseRoster, parsePrizes, splitPrize, splitCopies, setLineTag, dropRows, flipLines, sameKey } = await import("../../app/lucky-draw/roster.ts");
const P = await import("../../app/lucky-draw/party.ts");
const G = await import("../../app/lucky-draw/games/rules.ts");
const { ALL_WORDS, DECKS, PHRASES, PUZZLES } = await import("../../app/lucky-draw/games/bank.ts");

const names = (text, choice) => parseRoster(text, choice).people.map(P.nameTag);
/** 可以重播的亂數 */
const seeded = (s) => (n) => {
  s = (s * 1103515245 + 12345) % 2147483648;
  return Math.floor((s / 2147483648) * n);
};
const party = (people, prizes) => P.createParty("測試", parseRoster(people).people, parsePrizes(prizes));
const people = (n) => Array.from({ length: n }, (_, i) => `同事${i + 1}`).join("\n");
const clean = (p) => assert.deepEqual(P.audit(p), []);

// ── 名單 ───────────────────────────────────────────────
test("空行、重複列、同名不同人：空行略過，整列一樣算同一個人，同名的分得出來", () => {
  const r = parseRoster("王小明\t業務部\n\n陳怡君\t業務部\n陳怡君\t會計部\n   \n王小明\t業務部\n林志豪\t倉管\n\n");
  assert.deepEqual(r.people.map(P.nameTag), ["王小明", "陳怡君（業務部）", "陳怡君（會計部）", "林志豪"]);
  assert.equal(r.blank, 2);
  assert.deepEqual(r.merged, [{ name: "王小明", rows: [{ line: 1, at: 0, tag: "" }, { line: 6, at: 3, tag: "" }] }]);
  assert.equal(r.sameName.length, 1);
});
test("只有名字、寫了兩次：先當同一個人；主持人說不是，就變成兩位，還能改成桌次", () => {
  const text = "陳怡君\n王小明\n陳怡君";
  const r = parseRoster(text);
  assert.equal(r.people.length, 2);
  const two = splitCopies(text, r.merged[0].rows.map((x) => x.at));
  assert.deepEqual(names(two), ["陳怡君（第 1 位）", "王小明", "陳怡君（第 2 位）"]);
  const one = setLineTag(two, 2, "第 8 桌", "第 2 位");
  assert.deepEqual(names(one), ["陳怡君（第 1 位）", "王小明", "陳怡君（第 8 桌）"]);
  // 改完一位，另一位也還能改
  assert.deepEqual(names(setLineTag(one, 0, "第 3 桌", "第 1 位")), ["陳怡君（第 3 桌）", "王小明", "陳怡君（第 8 桌）"]);
  assert.deepEqual(names(dropRows(two, [2])), ["陳怡君", "王小明"]);
});
/** 照著頁面上的按鈕走：重複的那幾筆按「不是，他們同名不同人」 */
const apart = (text) => splitCopies(text, parseRoster(text).merged[0].rows.map((x) => x.at));
test("一行寫完整份名單、逗號表格也能說「同名不同人」，其他人不會跟著壞掉", () => {
  const line = apart("王小明、陳怡君、陳怡君、林志豪");
  assert.deepEqual(names(line), ["王小明", "陳怡君（第 1 位）", "陳怡君（第 2 位）", "林志豪"]);
  assert.deepEqual(names(setLineTag(line, 1, "業務部", "第 1 位")), ["王小明", "陳怡君（業務部）", "陳怡君（第 2 位）", "林志豪"]);
  const csv = apart("王小明,業務部\n陳怡君,會計部\n陳怡君,會計部\n林志豪,倉管");
  assert.deepEqual(names(csv), ["王小明", "陳怡君（第 1 位）", "陳怡君（第 2 位）", "林志豪"]);
  assert.deepEqual(names(apart("1. 王小明\n2. 陳怡君\n3. 陳怡君")), ["王小明", "陳怡君（第 1 位）", "陳怡君（第 2 位）"]);
  // 只拿掉不像名字的那一筆，同一行的人都還在
  const mixed = "王小明、陳怡君、合計 2 人";
  assert.deepEqual(names(dropRows(mixed, parseRoster(mixed).odd.map((o) => o.at))), ["王小明", "陳怡君"]);
});
test("改分辨文字不會蓋掉名字和電話", () => {
  // 名字在最後一欄
  const back = "業務部\t陳怡君\n\t陳怡君\n倉管\t林志豪";
  const at = parseRoster(back).sameName[0].rows;
  assert.deepEqual(at.map((x) => x.tag), ["業務部", "名單第 2 列"]);
  assert.deepEqual(names(setLineTag(back, at[1].at, "會計部", at[1].tag)).slice(0, 2), ["陳怡君（業務部）", "陳怡君（會計部）"]);
  // 兩支電話末三碼一樣，只能自己寫
  const tel = "王小明\t0911111111\n陳怡君\t0922345678\n陳怡君\t0933345678";
  const one = setLineTag(tel, 1, "會計部", "名單第 2 列");
  assert.deepEqual(names(one), ["王小明", "陳怡君（會計部）", "陳怡君（名單第 3 列）"]);
  assert.deepEqual(names(setLineTag(one, 2, "業務部", "名單第 3 列")), ["王小明", "陳怡君（會計部）", "陳怡君（業務部）"]);
  assert.ok(one.includes("0922345678"));
});
test("標題列不會變成參加者：Google 表單的「您的姓名」、必填記號、上面多一列大標題", () => {
  const two = ["王小明", "陳怡君"];
  assert.deepEqual(names("時間戳記\t您的姓名\t部門\n2026/12/1 下午 3:20\t王小明\t業務部\n2026/12/1 下午 3:25\t陳怡君\t會計部"), two);
  assert.deepEqual(names("姓名（必填）\t部門\n王小明\t業務部\n陳怡君\t會計部"), two);
  assert.deepEqual(names("姓名*\n王小明\n陳怡君"), two);
  const big = parseRoster("2026 尾牙名單\n編號\t姓名\t部門\n1\t王小明\t業務部\n2\t陳怡君\t會計部");
  assert.deepEqual([big.people.map((x) => x.name), big.headRows], [two, 2]);
  // 上面那一列是人名，就不能跟著標題一起不見
  const kept = parseRoster("王小明\n姓名\t部門\n陳怡君\t會計部");
  assert.ok(kept.people.some((x) => x.name === "王小明"));
  assert.deepEqual(kept.odd.map((o) => o.line), [2]);
});
test("接龍最後空著的號碼、全形號碼、只隔空白的流水號、引號，都不會變成人或留在名字上", () => {
  const two = ["王小明", "陳怡君", "林志豪"];
  assert.deepEqual(names("1. 王小明\n2. 陳怡君\n3. 林志豪\n4.\n5."), two);
  assert.equal(parseRoster("1.\n2.\n3.").people.length, 0);
  assert.deepEqual(names("１．王小明\n２．陳怡君\n３．林志豪"), two);
  assert.deepEqual(names("01 王小明\n02 陳怡君\n03 林志豪"), two);
  assert.deepEqual(names("3 王小明\n3 陳怡君\n5 林志豪"), ["3 王小明", "3 陳怡君", "5 林志豪"]);
  assert.deepEqual(names('"王小明"\n"陳怡君"\n"林志豪"'), two);
  assert.deepEqual(names("王小明 陳怡君 林志豪"), two);
  assert.deepEqual(names("王小明 業務部 組長\n陳怡君 會計部 專員"), ["王小明 業務部 組長", "陳怡君 會計部 專員"]);
  // 摸彩券號碼要原封不動
  assert.deepEqual(names("001\n002\n003"), ["001", "002", "003"]);
});
test("全形空白、看不見的字、全形英數、大小寫，不會讓同一個人變兩個", () => {
  assert.equal(names("王　明\n王明\n 王明\u200B\nＡｍｙ\namy\nAMY ").length, 2);
  assert.equal(sameKey("王 小 明"), sameKey("王小明"));
});
test("LINE 接龍的編號、項目符號會拿掉；不是編號的數字留著", () => {
  assert.deepEqual(names("1. 王小明\n2. 李小美\n3、陳大文\n4) 林志豪"), ["王小明", "李小美", "陳大文", "林志豪"]);
  assert.deepEqual(names("• 王小明\n- 李小美"), ["王小明", "李小美"]);
  assert.deepEqual(names("A001 王小明\n7號 李小美"), ["A001 王小明", "7號 李小美"]);
});
test("一行用頓號、逗號隔開也行；好幾列都有逗號就當表格", () => {
  assert.deepEqual(names("王小明、李小美，陳大文"), ["王小明", "李小美", "陳大文"]);
  const r = parseRoster("王小明,業務部\n李小美,會計部\n陳大文,業務部");
  assert.deepEqual(r.people.map((x) => x.name), ["王小明", "李小美", "陳大文"]);
  assert.equal(r.columns.length, 2);
});
test("Excel 貼上：有標題列就照標題找名字；沒有標題也猜得到；猜錯可以自己選", () => {
  const head = parseRoster("工號\t姓名\t部門\nA01\t王小明\t業務\nA02\t李小美\t會計");
  assert.ok(head.header);
  assert.deepEqual(head.people.map((x) => x.name), ["王小明", "李小美"]);
  const bare = "業務\t王小明\n業務\t李小美\n會計\t陳大文\n會計\t林志豪";
  assert.deepEqual(parseRoster(bare).people.map((x) => x.name), ["王小明", "李小美", "陳大文", "林志豪"]);
  assert.deepEqual(parseRoster(bare, { nameCol: 0 }).people.length, 4);
  assert.deepEqual(names(bare, { tagCol: 0 })[0], "王小明（業務）");
});
test("電話、身分證字號、信箱不會出現在台上的名字裡；只有電話能分辨同名時，只露末三碼", () => {
  const r = parseRoster("王小明 0912-345-678\n李小美 A123456789\n陳大文 dawen@example.com");
  assert.deepEqual(r.people.map(P.nameTag), ["王小明", "李小美", "陳大文"]);
  assert.ok(r.hidden);
  for (const tel of ["0912345678", "0912 345 678", "+886 912 345 678", "886912345678", "(02)2345-6789", "02-23456789", "04 2345 6789"]) assert.deepEqual(names(`王小明 ${tel}\n李小美`), ["王小明", "李小美"], tel);
  for (const ok of ["王小明 1024", "工號 20260101", "第 12 桌 王小明"]) assert.deepEqual(names(ok), [ok]);
  const same = parseRoster("陳怡君\t0912345678\n陳怡君\t0987654321\n王小明\t0911111111");
  assert.deepEqual(same.people.map(P.nameTag), ["陳怡君（末三碼 678）", "陳怡君（末三碼 321）", "王小明"]);
  assert.ok(same.columns.find((c) => c.index === 1).hidden);
  // 選了也不給上台
  assert.equal(names("姓名\t手機\n王小明\t0912345678", { tagCol: 1 })[0], "王小明");
});
test("同名又同部門，就往下找分得開的那一欄；都分不開就用第幾列", () => {
  assert.deepEqual(names("陳怡君\t業務\t3桌\n陳怡君\t業務\t5桌"), ["陳怡君（3桌）", "陳怡君（5桌）"]);
  assert.deepEqual(names("陳怡君\t業務\t3桌\n陳怡君\t業務\t5桌", { tagCol: 1 }), ["陳怡君（業務・3桌）", "陳怡君（業務・5桌）"]);
  assert.deepEqual(names("陳怡君\n陳怡君\t業務"), ["陳怡君（名單第 1 列）", "陳怡君（業務）"]);
});
test("表情符號、超長字、空名單、只有空白都不會壞", () => {
  assert.deepEqual(names("👨‍👩‍👧‍👦 一家人\n🐱"), ["👨‍👩‍👧‍👦 一家人", "🐱"]);
  assert.equal(parseRoster("啊".repeat(5000)).people.length, 1);
  assert.equal(parseRoster("啊".repeat(5000)).odd.length, 1);
  for (const s of ["", "\n\n\n", "   ", "\t\t\n\t", "，，，", "\u200B"]) assert.equal(parseRoster(s).people.length, 0, JSON.stringify(s));
  assert.equal(parseRoster(people(3500)).people.length, 3000);
  assert.equal(parseRoster(people(3500)).tooMany, 500);
});
test("不像名字的列會挑出來問", () => {
  assert.deepEqual(parseRoster("2026 尾牙報名名單\n王小明\n合計 2 人").odd.map((o) => o.line), [1, 3]);
  const gap = parseRoster("姓名\t部門\n王小明\t業務\n\t會計");
  assert.deepEqual([gap.people.length, gap.odd[0].line], [1, 3]);
});

// ── 獎項 ───────────────────────────────────────────────
test("獎項的名額：×3、x3、3 名、三位都懂；獎品內容裡的數字不會被當成名額", () => {
  const read = (s) => parsePrizes(s).map((x) => [x.name, x.seats]);
  assert.deepEqual(read("頭獎 雙人機票"), [["頭獎 雙人機票", 1]]);
  assert.deepEqual(read("五獎 禮券 500 元 ×10"), [["五獎 禮券 500 元", 10]]);
  assert.deepEqual(read("五獎 禮券500元x10"), [["五獎 禮券500元", 10]]);
  assert.deepEqual(read("現金 2000 元 5 名"), [["現金 2000 元", 5]]);
  assert.deepEqual(read("現金 2000（3名）"), [["現金 2000", 3]]);
  assert.deepEqual(read("吹風機 三位"), [["吹風機", 3]]);
  assert.deepEqual(read("電影票 2 張"), [["電影票 2 張", 1]]);
  assert.deepEqual(read("現金 3,600 元"), [["現金 3,600 元", 1]]);
  assert.deepEqual(read("iPhone 17"), [["iPhone 17", 1]]);
  assert.deepEqual(read("禮券 300"), [["禮券 300", 1]]);
  assert.deepEqual(read("掃地機器人,2"), [["掃地機器人", 2]]);
  assert.deepEqual(read("×3"), [["×3", 1]]);
  assert.deepEqual(read("吹風機 ×0"), [["吹風機", 1]]);
});
test("獎項的名額：二十名、三十位、寫在中間、x 前後有空白", () => {
  const read = (s) => parsePrizes(s).map((x) => [x.name, x.seats]);
  for (const [word, n] of [["十名", 10], ["十二名", 12], ["二十名", 20], ["三十五位", 35], ["一百名", 100], ["一百二十位", 120]]) assert.deepEqual(read(`普獎 禮券 100 元 ${word}`), [["普獎 禮券 100 元", n]], word);
  assert.deepEqual(read("三獎 5名 禮券 1000 元"), [["三獎 禮券 1000 元", 5]]);
  assert.deepEqual(read("普獎20名 紅包600元"), [["普獎 紅包600元", 20]]);
  assert.deepEqual(read("三獎*5 禮券"), [["三獎 禮券", 5]]);
  assert.deepEqual(read("禮券 1000元 x 5"), [["禮券 1000元", 5]]);
  assert.deepEqual(read("禮券 1000*5"), [["禮券 1000", 5]]);
  // 這些不是名額
  assert.deepEqual(read("趣味競賽第三名"), [["趣味競賽第三名", 1]]);
  assert.deepEqual(read("投影機 1920x1080"), [["投影機 1920x1080", 1]]);
  assert.deepEqual(read("iPhone X 2"), [["iPhone X 2", 1]]);
  // 分不出來的先算一位，頁面會請主持人看一眼
  assert.deepEqual(parsePrizes("二獎 氣炸鍋 2台").map((x) => [x.seats, x.maybe]), [[1, 2]]);
  assert.equal(parsePrizes("頭獎 機票")[0].maybe, undefined);
});
test("獎項從 Excel 貼上：有沒有標題列都行", () => {
  const read = (s) => parsePrizes(s).map((x) => [x.name, x.seats]);
  assert.deepEqual(read("獎項\t獎品\t數量\n頭獎\t機票\t1\n二獎\t吹風機\t3"), [["頭獎 機票", 1], ["二獎 吹風機", 3]]);
  assert.deepEqual(read("機票\t1\n吹風機\t3"), [["機票", 1], ["吹風機", 3]]);
  assert.deepEqual(read("1. 頭獎 機票\n2. 二獎 吹風機 x2"), [["頭獎 機票", 1], ["二獎 吹風機", 2]]);
});
test("獎名拆兩行；順序可以倒過來", () => {
  assert.deepEqual(splitPrize("頭獎 雙人機票"), { rank: "頭獎", item: "雙人機票" });
  assert.deepEqual(splitPrize("老闆加碼：現金 2000"), { rank: "老闆加碼", item: "現金 2000" });
  assert.deepEqual(splitPrize("掃地機器人"), { rank: "", item: "掃地機器人" });
  assert.deepEqual(splitPrize("頭獎"), { rank: "", item: "頭獎" });
  assert.equal(flipLines("頭獎\n\n二獎\n三獎"), "三獎\n二獎\n頭獎");
});

// ── 抽獎 ───────────────────────────────────────────────
test("跑完整場：名單有空行、重複、同名，沒有人拿兩個獎，名額剛好發完", () => {
  const roster = "王小明\t業務\n\n陳怡君\t業務\n陳怡君\t會計\n王小明\t業務\n林志豪\t倉管\n李小美\t會計\n張家豪\t業務\n\n黃淑芬\t倉管\n吳建宏\t業務";
  for (let s = 1; s <= 200; s++) {
    let p = party(roster, "三獎 禮券 ×3\n二獎 吹風機 ×2\n頭獎 機票");
    const pick = seeded(s);
    while (P.nextPrize(p)) {
      const before = P.activeWins(p).length;
      p = P.draw(p, 1 + pick(3), pick);
      clean(p);
      assert.ok(P.activeWins(p).length > before);
      p = P.clearStage(P.reveal(p, p.batch.id));
      clean(p);
    }
    assert.equal(P.activeWins(p).length, 6);
    assert.equal(new Set(P.activeWins(p).map((w) => w.personId)).size, 6);
    assert.equal(P.pool(p).length, 2);
  }
});
test("按下去就決定了：還沒揭曉時再按、換獎、清台、取消都動不了結果", () => {
  const p = P.draw(party(people(20), "頭獎"), 1);
  assert.equal(p.batch.shown, false);
  assert.equal(P.draw(p, 1), p);
  assert.equal(P.clearStage(p), p);
  assert.equal(P.selectPrize(p, "z1"), p);
  assert.equal(P.cancelWin(p, p.wins[0].id, "back"), p);
  assert.ok(P.isSecret(p, p.wins[0].id));
  assert.ok(!P.winnersText(p, "x").includes("同事"));
  assert.ok(!P.winnersCsv(p).includes("同事"));
  // 重新整理：從存檔讀回來還是同一個人
  const back = P.readParty(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(back, p);
  assert.ok(P.winnersText(P.reveal(back, back.batch.id), "x").includes("同事"));
});
test("人數不足：剩幾個人就抽幾個，抽到沒人也不會出錯", () => {
  let p = party(people(3), "普獎 ×10\n頭獎");
  p = P.draw(p, 10);
  assert.equal(p.batch.winIds.length, 3);
  p = P.clearStage(P.reveal(p, p.batch.id));
  assert.equal(P.pool(p).length, 0);
  assert.equal(P.draw(p, 1), p);
  assert.equal(P.openSeats(p, "z1"), 7);
  clean(p);
});
test("取消並放回：人回到抽獎池，名額空出來；取消不再抽：人不回去，名額一樣空出來", () => {
  let p = P.draw(party(people(5), "頭獎"), 1);
  p = P.reveal(p, p.batch.id);
  const { id, personId } = p.wins[0];
  const back = P.cancelWin(p, id, "back");
  assert.equal(P.pool(back).length, 5);
  assert.equal(P.openSeats(back, "z1"), 1);
  assert.equal(back.batch, null);
  const gone = P.cancelWin(p, id, "gone");
  assert.equal(P.pool(gone).length, 4);
  assert.ok(!P.pool(gone).some((x) => x.id === personId));
  assert.equal(P.openSeats(gone, "z1"), 1);
  for (let s = 1; s < 60; s++) assert.notEqual(P.draw(gone, 1, seeded(s)).wins.at(-1).personId, personId);
  // 取消過的不能再取消一次
  assert.equal(P.cancelWin(gone, id, "back"), gone);
  clean(back);
  clean(gone);
});
test("人回來了：名額還在就還給他；補抽走了、或他已經有別的獎，就不行", () => {
  let p = P.draw(party(people(5), "頭獎\n二獎"), 1);
  p = P.reveal(p, p.batch.id);
  const gone = P.cancelWin(p, p.wins[0].id, "gone");
  const again = P.restoreWin(gone, p.wins[0].id);
  assert.equal(P.activeWins(again).length, 1);
  assert.equal(P.personOf(again, p.wins[0].personId).out, false);
  clean(again);
  let filled = P.draw(gone, 1);
  filled = P.reveal(filled, filled.batch.id);
  assert.equal(P.canRestore(filled, p.wins[0].id), "full");
  assert.equal(P.restoreWin(filled, p.wins[0].id), filled);
  // 放回池子後抽到二獎，頭獎就不能再還他
  let b = P.cancelWin(p, p.wins[0].id, "back");
  b = P.selectPrize(b, "z2");
  b = P.draw(b, 1, () => b.people.findIndex((x) => x.id === p.wins[0].personId));
  b = P.reveal(b, b.batch.id);
  assert.equal(P.canRestore(b, p.wins[0].id), "has");
  clean(b);
});
test("一次抽好幾位，只取消其中一位：其他人不動，補抽只補一位", () => {
  let p = P.draw(party(people(20), "三獎 ×5"), 5);
  p = P.reveal(p, p.batch.id);
  p = P.cancelWin(p, p.batch.winIds[2], "gone");
  assert.ok(p.batch);
  assert.equal(P.openSeats(p, "z1"), 1);
  p = P.clearStage(p);
  p = P.draw(p, 5);
  assert.equal(p.batch.winIds.length, 1);
  clean(p);
});
test("臨時加碼：加名額、加新獎都接在現在這個獎後面；已經發出去的名額減不掉", () => {
  let p = P.draw(party(people(10), "二獎\n頭獎"), 1);
  p = P.clearStage(P.reveal(p, p.batch.id));
  p = P.selectPrize(p, "z1");
  assert.equal(P.changeSeats(p, "z1", -1), p);
  p = P.changeSeats(p, "z1", 2);
  assert.equal(P.openSeats(p, "z1"), 2);
  p = P.addPrizes(p, parsePrizes("老闆加碼 現金 2000 ×3"), true);
  assert.deepEqual(p.prizes.map((z) => z.name), ["二獎", "老闆加碼 現金 2000", "頭獎"]);
  assert.equal(P.prizeOf(p, p.prizeId).name, "老闆加碼 現金 2000");
  assert.ok(P.prizeOf(p, p.prizeId).bonus);
  p = P.draw(p, 3);
  assert.equal(p.batch.winIds.length, 3);
  clean(p);
});
test("加碼的時候正在抽：先不跳過去，抽到一半的那個獎不會被換掉", () => {
  let p = P.draw(party(people(10), "二獎\n頭獎"), 1);
  p = P.addPrizes(p, [{ name: "加碼", seats: 1 }], true);
  assert.equal(p.prizeId, "z1");
  assert.ok(p.batch);
  clean(p);
});
test("補名單：已經在的不重複加，同名但資料不同的加得進來", () => {
  const p = party("王小明\t業務\n陳怡君\t會計", "頭獎");
  const more = P.addPeople(p, parseRoster("王小明\t業務\n林志豪\n陳怡君\t倉管").people);
  assert.deepEqual(more.already, ["王小明"]);
  assert.deepEqual(more.added.map((x) => x.name), ["林志豪", "陳怡君"]);
  assert.ok(more.added[1].tag);
  const only = P.addPeople(p, parseRoster("王小明").people);
  assert.deepEqual(only.already, ["王小明"]);
  assert.equal(only.party, p);
  clean(more.party);
});
test("改名字不會讓得過獎的人又回到池子；抽過的獎不能刪", () => {
  let p = P.draw(party(people(3), "頭獎\n二獎"), 1);
  p = P.clearStage(P.reveal(p, p.batch.id));
  const id = p.wins[0].personId;
  const q = P.renamePerson(p, id, "王小明", "");
  assert.equal(P.pool(q).length, 2);
  assert.equal(P.setOut(q, id, true), q);
  assert.equal(P.removePrize(q, "z1"), q);
  assert.equal(P.removePrize(q, "z2").prizes.length, 1);
  clean(q);
});
test("亂做一千步：每一步的帳都對得起來，存檔讀得回來", () => {
  for (let s = 1; s <= 40; s++) {
    const r = seeded(s * 7919);
    let p = party(people(3 + r(30)), "五獎 ×8\n三獎 ×3\n頭獎");
    for (let i = 0; i < 1000; i++) {
      const w = p.wins.length ? p.wins[r(p.wins.length)].id : "";
      const z = p.prizes[r(p.prizes.length)].id;
      const x = p.people[r(p.people.length)].id;
      const before = p;
      const won = P.activeWins(p).map((v) => v.id);
      p = [
        () => P.draw(p, 1 + r(25), r), () => P.reveal(p, p.batch?.id ?? ""), () => P.reveal(p, p.batch?.id ?? ""), () => P.clearStage(p), () => P.selectPrize(p, z),
        () => P.cancelWin(p, w, "back"), () => P.cancelWin(p, w, "gone"), () => P.restoreWin(p, w), () => P.setOut(p, x, !!r(2)),
        () => (p.prizes.length < 12 ? P.addPrizes(p, [{ name: `加碼 ${i}`, seats: 1 + r(3) }], !!r(2)) : p), () => P.changeSeats(p, z, r(5) - 2), () => P.removePrize(p, z), () => P.movePrize(p, z, r(2) ? 1 : -1),
        () => (p.people.length < 60 ? P.addPeople(p, parseRoster(`遲到${i}`).people).party : p),
      ][r(14)]();
      clean(p);
      // 沒有動作會偷偷拿掉別人的獎：一步最多少一個
      assert.ok(won.filter((id) => !P.activeWins(p).some((v) => v.id === id)).length <= 1);
      if (p !== before) assert.equal(p.rev, before.rev + 1);
    }
    assert.deepEqual(P.readParty(JSON.parse(JSON.stringify(p))), p);
  }
});
test("存檔壞掉、被改過、帳對不起來，就不會拿來用", () => {
  const p = P.draw(party(people(5), "頭獎\n二獎"), 1);
  for (const bad of [null, 1, "x", [], {}, { ...p, v: 2 }, { ...p, people: "x" }, { ...p, prizes: [] }, { ...p, batch: { id: 1 } }, { ...p, prizeId: "nope" }]) assert.equal(P.readParty(bad), null);
  assert.equal(P.readParty({ ...p, wins: [...p.wins, { ...p.wins[0], id: "w999", prizeId: "z2" }] }), null);
});
test("隨機是公平的：一萬兩千次裡每個人被抽到的次數差不多，除不盡的尾數會重抽", () => {
  const n = 12;
  const hits = Array(n).fill(0);
  const p = party(people(n), "頭獎");
  for (let i = 0; i < 12000; i++) hits[Number(P.draw(p, 1).wins[0].personId.slice(1)) - 1]++;
  const chi = hits.reduce((s, h) => s + (h - 1000) ** 2 / 1000, 0);
  // 自由度 11，超過 40 的機率不到十萬分之四
  assert.ok(chi < 40, `卡方 ${chi.toFixed(1)}：${hits}`);
  // 三百多人、名單有空行和全形空白、一次抽 20 位：排前面、排後面，機會也一樣
  const many = 350;
  const big = party(Array.from({ length: many }, (_, i) => `${i % 7 ? "" : "\u3000\n"}\u3000同事${i + 1}　`).join("\n"), "普獎 ×20");
  assert.equal(big.people.length, many);
  const got = Array(many).fill(0);
  const rounds = 3500;
  for (let i = 0; i < rounds; i++) {
    const wins = P.draw(big, 20).wins;
    assert.equal(new Set(wins.map((w) => w.personId)).size, 20);
    for (const w of wins) got[Number(w.personId.slice(1)) - 1]++;
  }
  const each = (rounds * 20) / many;
  const x2 = got.reduce((s, h) => s + (h - each) ** 2 / each, 0);
  // 自由度 349，超過 490 的機率不到百萬分之一
  assert.ok(x2 < 490, `350 人的卡方 ${x2.toFixed(0)}`);
  const front = got.slice(0, many / 2).reduce((s, h) => s + h, 0) / (rounds * 20);
  assert.ok(Math.abs(front - 0.5) < 0.01, `名單前半段的人拿走 ${(front * 100).toFixed(1)}%`);
  let calls = 0;
  assert.equal(P.fairInt(3, (a) => (a[0] = calls++ ? 7 : 0xffffffff)), 1);
  assert.equal(calls, 2);
});
test("得獎名單：複製的文字和 Excel 檔，取消的不會混進得主；公式開頭的字不會被執行", () => {
  let p = P.draw(party("=1+1\n王小明", "頭獎 ×2"), 2);
  p = P.reveal(p, p.batch.id);
  const id = p.wins.find((w) => P.personOf(p, w.personId).name === "王小明").id;
  p = P.cancelWin(p, id, "gone");
  assert.ok(!P.winnersText(p, "網址").includes("王小明"));
  const csv = P.winnersCsv(p);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"王小明","","取消，沒有放回抽獎池"') && csv.includes('"\'=1+1"'));
  // 後來又把他放回去，畫面和檔案要講同一件事
  const back = P.setOut(p, p.wins.find((w) => w.id === id).personId, false);
  assert.ok(P.winnersCsv(back).includes("取消，後來又放回抽獎池"));
});

// ── 遊戲 ───────────────────────────────────────────────
test("終極密碼：範圍只會越縮越小，畫面上的數字都喊得，密碼一定在範圍裡", () => {
  for (let s = 1; s <= 300; s++) {
    const r = seeded(s);
    let g = G.newPassword(G.TOPS[r(4)], false, r);
    for (let i = 0; !g.done && i < 2000; i++) {
      const n = g.low + r(g.high - g.low + 1);
      const out = G.call(g, n);
      assert.notEqual(out.result, "out");
      assert.ok(out.game.low <= g.secret && g.secret <= out.game.high);
      assert.ok(out.game.high - out.game.low < g.high - g.low || out.result === "hit");
      g = out.game;
    }
    assert.ok(g.done);
    assert.equal(g.calls.at(-1), g.secret);
    assert.equal(G.call(g, g.secret).result, "over");
  }
  const g = { ...G.newPassword(100), secret: 42 };
  for (const n of [0, 101, -1, 1.5, NaN]) assert.equal(G.call(g, n).result, "out");
  assert.equal(G.call(G.call(g, 50).game, 50).result, "out");
});
test("比手畫腳：一場裡不重複出題，全部出完才從頭來", () => {
  let c = G.startRound(G.freshCharades());
  const seen = [c.round.word];
  for (let i = 1; i < ALL_WORDS.length; i++) {
    c = G.answer(c, i % 2 === 0, 30000);
    seen.push(c.round.word);
  }
  assert.equal(new Set(seen).size, ALL_WORDS.length);
  const last = c.round.word;
  c = G.answer(c, true, 20000);
  assert.notEqual(c.round.word, last);
  c = G.endRound(c);
  assert.equal(G.answer(c, true, 1), c);
  assert.equal(c.round.right.length + c.round.skipped.length, ALL_WORDS.length);
});
test("搶答：先搶到的才算，答錯這題不能再搶，答對加一分，按錯可以復原", () => {
  let g = G.freshGames();
  g = G.buzz(g, 2);
  assert.equal(G.buzz(g, 4), g);
  g = G.judge(g, false);
  assert.equal(G.buzz(g, 2), g);
  g = G.judge(G.buzz(g, 4), true);
  assert.equal(g.tables[4].score, 1);
  assert.ok(g.quiz.open);
  assert.equal(G.judge(g, true), g);
  assert.deepEqual(G.leaders(g), [4]);
  g = G.undoScore(g);
  assert.equal(g.tables[4].score, 0);
  assert.deepEqual(G.leaders(g), []);
  assert.equal(G.addScore(g, 0, -1), g);
  g = G.setTableCount(g, 2);
  assert.equal(g.tables.length, 2);
  assert.equal(G.setTableCount(g, 999).tables.length, 40);
});
test("猜詞題庫輪完一圈才會重複", () => {
  let g = G.freshGames();
  const seen = [g.quiz.puzzleId];
  for (let i = 1; i < PUZZLES.length; i++) seen.push((g = G.nextPuzzle(g)).quiz.puzzleId);
  assert.equal(new Set(seen).size, PUZZLES.length);
  assert.notEqual(G.nextPuzzle(g).quiz.puzzleId, g.quiz.puzzleId);
});
test("致詞賓果：每張 16 格不重複，十條線都連得起來，按錯可以收回", () => {
  const cards = Array.from({ length: 50 }, () => G.newBingo());
  for (const b of cards) assert.equal(new Set(b.cells).size, 16);
  assert.ok(new Set(cards.map((b) => b.cells.join())).size === 50);
  assert.equal(G.BINGO_LINES.length, 10);
  for (const line of G.BINGO_LINES) {
    let b = cards[0];
    for (const i of line) b = G.tapBingo(b, i);
    assert.equal(G.bingoLines(b).length, 1);
    assert.equal(G.bingoLines(G.tapBingo(b, line[0])).length, 0);
  }
  assert.equal(G.tapBingo(cards[0], 16), cards[0]);
  assert.equal(new Set(PHRASES).size, PHRASES.length);
  for (const x of PHRASES) assert.ok([...x].length <= 7, x);
});
test("遊戲存檔壞掉就補新的，不會整頁壞掉", () => {
  for (const bad of [null, 3, {}, { v: 1 }, { v: 1, tables: [{ name: 1 }], quiz: { puzzleId: "沒有這題" }, password: { top: 100, secret: 200, low: 1, high: 100, calls: [] }, charades: { decks: ["x"], used: [1], round: { word: "沒有", left: 1 } } }]) {
    const g = G.readGames(bad);
    assert.ok(g.tables.length && g.charades.decks.length && PUZZLES.some((x) => x.id === g.quiz.puzzleId));
    assert.equal(g.password, null);
    assert.equal(g.charades.round, null);
  }
  const g = G.freshGames();
  assert.deepEqual(G.readGames(JSON.parse(JSON.stringify(g))), g);
});
test("彩排完從頭抽：抽到不在的人放回來，主持人自己設成不抽的還是不抽", () => {
  let p = P.setOut(party("老闆\n王小明\n陳怡君", "頭獎 ×2"), "p1", true);
  p = P.draw(p, 1, () => 0);
  p = P.reveal(p, p.batch.id);
  p = P.cancelWin(p, p.wins[0].id, "gone");
  assert.deepEqual(P.heldOut(p).map((x) => x.name), ["老闆"]);
  const again = P.restart(p);
  assert.deepEqual(P.pool(again).map((x) => x.name), ["王小明", "陳怡君"]);
  assert.deepEqual(P.activeWins(again), []);
  clean(again);
});
test("題庫不碰體重、感情、薪水、喝酒、身體接觸、裁員、忌諱，也沒有對著主管會尷尬的字", () => {
  const all = [...ALL_WORDS.map((w) => w.word), ...PUZZLES.flatMap((x) => [x.answer, x.why]), ...PHRASES].join("、");
  assert.doesNotMatch(all, /體重|減肥|變胖|身材|單身|結婚|催婚|相親|月老|情人|男友|女友|告白|薪|年終|獎金|加薪|乾杯|敬酒|喝酒|啤酒|灌|擁抱|親吻|抱抱|牽手|魷魚|裁員|離職|資遣|棺材|死|喪|馬屁|屁股/);
  assert.doesNotMatch(PUZZLES.map((x) => x.emoji).join(""), /[⚰🍺🍻🥂🍷💋💍]/u);
});
test("題庫：詞卡至少 120 張、不重複、大字放得下；猜詞的字數和解釋都有", () => {
  assert.ok(ALL_WORDS.length >= 120, String(ALL_WORDS.length));
  assert.equal(new Set(ALL_WORDS.map((w) => w.word)).size, ALL_WORDS.length);
  for (const { word } of ALL_WORDS) assert.ok([...word].length >= 2 && [...word].length <= 7, word);
  for (const d of DECKS) assert.equal(d.words.length, 30, d.name);
  assert.equal(new Set(PUZZLES.map((x) => x.answer)).size, PUZZLES.length);
  assert.equal(new Set(PUZZLES.map((x) => x.emoji)).size, PUZZLES.length);
  for (const x of PUZZLES) assert.ok(x.why && /^[\u4E00-\u9FFF]{2,4}$/.test(x.answer), x.answer);
});

test("電話、信箱不會跟著進抽獎紀錄，但還是分得出同一個人", () => {
  const text = "王小明\t0912-345-678\ta@example.com\n王小明\t0912-345-678\ta@example.com\n王小明\t0933-222-111\tb@example.com";
  const p = party(text, "頭獎");
  assert.equal(p.people.length, 2);
  assert.doesNotMatch(JSON.stringify(p), /0912|345678|222111|example/);
  assert.deepEqual(P.addPeople(p, parseRoster("王小明\t0912-345-678\ta@example.com").people).already, ["王小明"]);
});
test("晚到的人和名單上的人同名，名字旁邊會有東西分辨", () => {
  const p = party("陳怡君\n林志豪\t倉管\n林志豪\t設計", "頭獎");
  const r = P.addPeople(p, parseRoster("陳怡君\t會計部\n林志豪\t倉管").people);
  assert.deepEqual(r.added.map(P.nameTag), ["陳怡君（會計部）"]);
  assert.deepEqual(r.already, ["林志豪"]);
});
