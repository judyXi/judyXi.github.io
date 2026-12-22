// 把題庫印成好讀的清單，方便逐題校稿：node scripts/relatives-list.mjs > 題庫.md
import "./relatives-ts.mjs";
const { QUESTIONS, PEOPLE, CAT_LINES } = await import("../app/relatives/questions.ts");
const { ENDINGS } = await import("../app/relatives/game.ts");

const STYLE = { nod: "敷衍", flip: "丟回去", dodge: "岔開", flood: "老實說" };
const out = [`# 過年親戚連環問：${QUESTIONS.length} 題\n`];
for (const [who, p] of Object.entries(PEOPLE)) {
  out.push(`## ${p.name}（${p.note}）\n`);
  for (const q of QUESTIONS.filter((x) => x.who === who)) {
    out.push(`**${q.id}${q.follow ? "（追問）" : ""}　${q.ask}**`);
    for (const a of q.answers) out.push(`- 〔${STYLE[a.style]}〕${a.say} → ${a.after}${a.next ? `（接著追問 ${a.next}）` : ""}`);
    out.push(`- 〔沒回答〕→ ${q.silent}\n`);
  }
}
out.push("## 放貓\n", ...CAT_LINES.map((c) => `- ${c}`), "\n## 十種下場\n");
for (const e of Object.values(ENDINGS)) out.push(`- **${e.title}**：${e.how}${e.more}`);
console.log(out.join("\n"));
