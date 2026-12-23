// 換店檢查：改好一家店的 FormKit 設定檔後，在電腦上先跑一次，不用 Google 帳號。
// 用法（在部落格專案資料夾）：
//   node scripts/form-kit-check.mjs public/demos/form-kit/configs/booking.js
//   node scripts/form-kit-check.mjs C:\某個資料夾\新店.js
// 會做的事：
//   1. 檢查設定檔寫法（題目代號重複、品項重複、不認得的規則、取消後沒釋出名額……）
//   2. 用一筆假資料跑一次，印出「給客人的信」「給店家的信」「提醒信」「報表」讓你看
//   3. 信件或報表裡有沒換掉的 {大括號}（通常是打錯字）就列出來
// 有錯會以代碼 1 結束；只有提醒（例如還在測試模式）不算錯。
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const file = process.argv[2];
if (!file) {
  console.log("用法：node scripts/form-kit-check.mjs <設定檔路徑>");
  process.exit(1);
}

const CORE = path.join(process.cwd(), "public", "demos", "form-kit", "formkit-core.js");
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(CORE, "utf8"), ctx, { filename: "formkit-core.js" });
vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: path.basename(file) });

const FK = ctx.FormKit;
const ids = Object.keys(ctx.FORMKIT_CONFIGS || {});
const errors = [];
const warns = [];
if (ids.length !== 1) {
  console.log(`✗ 這個檔案要剛好定義一家店，現在是 ${ids.length} 家：${ids.join("、") || "（沒有）"}`);
  process.exit(1);
}
const cfg = FK.cleanConfig(ctx.FORMKIT_CONFIGS[ids[0]]);

// ---------- 0. 有沒有填完（和 Apps Script 裡擋的是同一套檢查）----------
const unfilled = FK.configProblems(cfg);
if (unfilled.length) {
  console.log(`這份設定還沒填好，貼進 Apps Script 也不會啟動：`);
  unfilled.forEach((x) => console.log("✗ 要填：" + x));
  process.exit(1);
}

// ---------- 1. 寫法檢查 ----------
const BUILTIN = ["shop", "shopEmail", "shopPhone", "payInfo", "time", "lines", "linesShort", "total", "qty", "minutes", "category", "status", "pay", "pickupDate", "cutoff", "flagLabels", "flagTail", "flagPrefix", "customerNotes", "shopNotes"];
if (!cfg.shop || !cfg.shop.name) errors.push("shop.name（店名）沒填");
if (!cfg.shop || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.shop.email || "")) errors.push("shop.email（店家收通知的信箱）格式不對");
if (!cfg.sheet || !cfg.sheet.name) errors.push("sheet.name（表單回覆分頁名稱）沒填");
if (!Array.isArray(cfg.fields) || !cfg.fields.length) errors.push("fields（表單題目）是空的");
const keys = (cfg.fields || []).map((f) => f.key);
const dupKeys = keys.filter((k, i) => keys.indexOf(k) !== i);
if (dupKeys.length) errors.push(`題目代號 key 重複：${[...new Set(dupKeys)].join("、")}`);
const labels = (cfg.fields || []).map((f) => f.label);
const dupLabels = labels.filter((k, i) => labels.indexOf(k) !== i);
if (dupLabels.length) errors.push(`題目名稱 label 重複（Google 表單會對不上）：${[...new Set(dupLabels)].join("、")}`);
const clash = keys.filter((k) => BUILTIN.includes(k));
if (clash.length) errors.push(`題目代號和內建變數同名，信裡會被蓋掉：${clash.join("、")}（換個 key，例如 pay → paycode）`);
const names = (cfg.items || []).map((i) => i.name);
const dupNames = names.filter((k, i) => names.indexOf(k) !== i);
if (dupNames.length) errors.push(`品項名稱重複：${[...new Set(dupNames)].join("、")}`);
if ((cfg.fields || []).some((f) => f.type === "items" || f.type === "item") && !names.length) errors.push("有選品項的題目，但 items（品項）是空的");
(cfg.items || []).forEach((i) => { if (i.price != null && typeof i.price !== "number") errors.push(`品項「${i.name}」的價格要寫數字，不要加引號或「元」`); });
if (!cfg.status || !cfg.status.initial) errors.push("status.initial（新單的處理狀態）沒填");
else {
  const opts = cfg.status.options || [];
  if (opts.length && !opts.includes(cfg.status.initial)) errors.push(`status.initial「${cfg.status.initial}」不在 status.options 裡`);
  if (!(cfg.status.released || []).some((s) => /取消/.test(s))) warns.push("status.released 裡沒有「取消」類的狀態：客人取消後名額或限量不會釋出");
}
const fieldKeys = new Set(keys);
for (const r of cfg.rules || []) {
  for (const k of ["field", "dateField", "slotField"]) if (r[k] && !fieldKeys.has(r[k])) errors.push(`規則「${r.label || r.type}」的 ${k}: '${r[k]}' 找不到這個題目代號`);
  for (const k of r.fields || []) if (!fieldKeys.has(k)) errors.push(`規則「${r.label || r.type}」的 fields 裡 '${k}' 找不到這個題目代號`);
}
if (cfg.mail && cfg.mail.customerTo && !fieldKeys.has(cfg.mail.customerTo)) errors.push(`mail.customerTo: '${cfg.mail.customerTo}' 找不到這個題目代號（要指到填 email 的那一題）`);
if (cfg.run && cfg.run.testMode === false) warns.push("run.testMode 是 false：貼進 Apps Script 會真的寄信。還在測試就改回 true");
if (/@example\.com$/.test((cfg.shop && cfg.shop.email) || "")) warns.push("shop.email 還是 example.com 示範信箱：正式上線前要換成店家的信箱");
if (/虛構|示範|假帳號/.test(JSON.stringify(cfg))) warns.push("設定裡還有「虛構／示範／假帳號」字樣：正式版要換掉");

// ---------- 2. 用一筆假資料跑一次 ----------
const now = new Date();
now.setHours(10, 0, 0, 0);
const closed = ((cfg.rules || []).find((r) => r.type === "closedDay") || {}).weekdays || [];
let day = FK.addDays(now, 2);
for (let i = 0; i < 7 && closed.includes(day.getDay()); i++) day = FK.addDays(day, 1);
const values = {};
for (const f of cfg.fields || []) {
  if (f.type === "items") values[f.key] = names.length ? { [names[0]]: 1 } : {};
  else if (f.type === "item") values[f.key] = names[0] || "";
  else if (f.type === "date") values[f.key] = FK.dayKey(day);
  else if (f.type === "email") values[f.key] = "test.customer@example.com";
  else if (f.type === "tel") values[f.key] = "0911-000-000";
  else if (f.options && f.options.length) values[f.key] = f.options[0];
  else if (f.type === "textarea") values[f.key] = "";
  else if (f.digits) values[f.key] = "12345678".slice(0, f.digits);
  else values[f.key] = "測試";
}
const entry = { time: now, values };
let res = null;
try {
  res = FK.evaluate(cfg, entry, []);
} catch (e) {
  errors.push(String(e.message || e));
}

const leftovers = (label, text) => {
  const m = String(text).match(/\{\w+\}/g);
  if (m) errors.push(`${label} 有沒換掉的變數：${[...new Set(m)].join(" ")}（拼錯了，或題目代號不存在）`);
  if (/undefined|NaN/.test(String(text))) errors.push(`${label} 出現 undefined／NaN，某個欄位或數字沒算到`);
};
const out = [];
if (res) {
  entry.res = res;
  entry.status = res.status;
  out.push(`假資料判斷結果：處理狀態「${res.status}」・金額 ${res.total ?? "（沒有價格）"}・自動標記：${res.flags.map((f) => f.label).join("、") || "（無）"}`);
  const mails = FK.buildMails(cfg, entry, res);
  for (const [who, m] of [["給客人的信", mails.customer], ["給店家的信", mails.shop]]) {
    if (!m) { warns.push(`沒有設定${who}`); continue; }
    leftovers(who, m.subject + "\n" + m.body);
    out.push(`\n──── ${who}（寄到 ${m.to || "（沒有收件人）"}）────\n主旨：${m.subject}\n\n${m.body}`);
  }
  if (cfg.reminder) {
    const r = FK.buildReminder(cfg, entry, res);
    leftovers("提醒信", r.subject + "\n" + r.body);
    out.push(`\n──── 提醒信 ────\n主旨：${r.subject}\n\n${r.body}`);
  }
  if (cfg.report) {
    try {
      const rep = FK.buildReport(cfg, [entry], now);
      const text = FK.reportToText(rep);
      leftovers("報表", text);
      out.push(`\n──── 報表（只有這一筆假資料）────\n${text}`);
    } catch (e) {
      errors.push("報表產生失敗：" + String(e.message || e));
    }
  }
}

// ---------- 3. 結果 ----------
console.log(`店家設定：${cfg.shop && cfg.shop.name}（${ids[0]}）・${(cfg.fields || []).length} 題・${names.length} 個品項・${(cfg.rules || []).length} 條規則`);
console.log(out.join("\n"));
console.log("\n════════ 檢查結果 ════════");
warns.forEach((w) => console.log("△ 提醒：" + w));
errors.forEach((e) => console.log("✗ 要修：" + e));
if (!errors.length) console.log("✓ 設定檔寫法沒問題。下一步：照 README 貼進 Apps Script，用 3 筆測試資料跑一次。");
process.exit(errors.length ? 1 : 0);
