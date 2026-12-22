// 換行檢查：把題庫每一句塞進真的畫面，看有沒有標點掉到行首、一小句拆開後只剩一個字落單。
// Edge（relatives-e2e.mjs）和 iPhone 引擎（relatives-webkit.mjs）共用。
import "./relatives-ts.mjs";
const { QUESTIONS, CAT_LINES, PEOPLE } = await import("../app/relatives/questions.ts");
const { phrases } = await import("../app/relatives/Phrases.tsx");

const cut = (list) => list.map(phrases);
export const ASKING = [[".rl-q", cut(QUESTIONS.map((q) => q.ask))], [".rl-answer > span", cut(QUESTIONS.flatMap((q) => q.answers.map((a) => a.say)))]];
export const REACTING = [
  [".rl-after", cut([...QUESTIONS.flatMap((q) => [...q.answers.map((a) => a.after), q.silent]), ...CAT_LINES.map((c) => c.replaceAll("{who}", PEOPLE.wang.name))])],
  [".rl-say", cut(QUESTIONS.flatMap((q) => q.answers.map((a) => a.say)))],
];

/** 在網頁裡執行：借用畫面上那一格，一句一句換進去量，量完放回原樣 */
export function badLines([sel, list]) {
  const box = document.querySelector(sel);
  const old = [...box.childNodes];
  const bad = [];
  const words = (l) => l.replace(/[，。、！？；：…～「」『』（）]/g, "").length;
  for (const parts of list) {
    box.replaceChildren(...parts.map((t) => Object.assign(document.createElement("span"), { className: "rl-ph", textContent: t })));
    const lines = [""];
    let y = null;
    let lonely = false;
    for (const span of box.children) {
      const from = lines.length;
      [...span.textContent].reduce((at, ch) => {
        const r = document.createRange();
        r.setStart(span.firstChild, at);
        r.setEnd(span.firstChild, at + ch.length);
        const top = r.getBoundingClientRect().top;
        if (y !== null && top > y + 6) lines.push("");
        y = top;
        lines[lines.length - 1] += ch;
        return at + ch.length;
      }, 0);
      const own = lines.at(-1).slice(-span.textContent.length);
      if (lines.length > from && own.length < span.textContent.length && words(lines.at(-1)) <= 1) lonely = true;
    }
    if (lines.slice(1).some((l) => /^[，。、！？；：…～」』）]/.test(l)) || lonely) bad.push(lines.join("／"));
  }
  box.replaceChildren(...old);
  return bad;
}
