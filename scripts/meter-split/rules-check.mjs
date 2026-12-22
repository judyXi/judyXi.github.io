// 房東收電費的條文有沒有變：node scripts/meter-split/rules-check.mjs
// 打開每一個官方來源，確認 rules.ts 引用的原文一字不差還在。有變就以代碼 1 結束，重讀官方頁面後再改文字和查證日。
// 網頁直接比對文字；PDF 比對檔案指紋（跟查證日讀過的是不是同一份）。
import crypto from "node:crypto";
import https from "node:https";
import { load } from "./load.mjs";

const { QUOTES, SOURCES, CHECKED } = await load("rules.ts");

/** 查證日下載、逐字讀過的那一份 PDF */
const PDF = { qa: "d6334c54dc6de99800aeff8649997e767fca7967541e313e7c057d0a24056cd4" };
/** 最近一次修正的公告字號。首頁的沿革出現更新的一筆，就代表條文又改了 */
const LATEST = "第 1140113583 號";

const squash = (s) => s.normalize("NFKC").replace(/\s+/g, "");
const plain = (html) => squash(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, "").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&"));

const HEADERS = { "user-agent": "Mozilla/5.0", "accept-language": "zh-TW" };
/** 地政司的回應標頭多了空白，fetch 會拒收，要用寬鬆一點的讀法（憑證照樣檢查） */
const get = (url) => new Promise((ok, no) => {
  const req = https.get(url, { headers: HEADERS, insecureHTTPParser: true, timeout: 20_000 }, (res) => {
    const parts = [];
    res.on("data", (d) => parts.push(d)).on("end", () => ok({ status: res.statusCode, buf: Buffer.concat(parts) })).on("error", no);
  });
  req.on("timeout", () => req.destroy(new Error("等太久沒回應"))).on("error", no);
});

const pages = Object.fromEntries(await Promise.all(Object.entries(SOURCES).map(async ([key, { url }]) => {
  for (let i = 0; i < 2; i++) {
    try {
      const { status, buf } = await get(url);
      return [key, { status, sha: crypto.createHash("sha256").update(buf).digest("hex"), text: buf.subarray(0, 4).toString() === "%PDF" ? null : plain(buf.toString("utf8")) }];
    } catch (e) {
      if (i) return [key, { status: 0, error: e.message }];
    }
  }
})));

let bad = 0;
const say = (ok, what, why = "") => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${what}${ok ? "" : `：${why}`}`); };
for (const [key, { name }] of Object.entries(SOURCES)) {
  const p = pages[key];
  say(p.status === 200, `打得開：${name}`, p.error ?? `回應 ${p.status}`);
  if (p.status === 200 && key in PDF) say(p.sha === PDF[key], `跟查證時同一份 PDF：${name}`, `檔案換過了，要重讀（${p.sha}）`);
}
for (const [key, q] of Object.entries(QUOTES)) {
  if (q.from in PDF) continue;
  say(!!pages[q.from].text?.includes(squash(q.text)), `原文還在：${key}（${q.where}）`, "官方頁面找不到這段字");
}
const hist = pages.history.text ?? "";
const all = [...hist.matchAll(/中華民國(\d+)年(\d+)月(\d+)日內政部/g)].map((m) => +m[1] * 10000 + +m[2] * 100 + +m[3]);
const mine = /中華民國(\d+)年(\d+)月(\d+)日/.exec(squash(QUOTES.latest.text));
say(all.length > 0 && Math.max(...all) === +mine[1] * 10000 + +mine[2] * 100 + +mine[3] && hist.includes(squash(LATEST)), "官方沿革裡最新一次修正還是同一次", `現在最新的是 ${Math.max(0, ...all)}`);
console.log(bad ? `\n${bad} 項要重新核對。` : `\n都一樣。頁面上寫的查證日是 ${CHECKED}。`);
process.exit(bad ? 1 : 0);
