// 印在紙上的樣子。平常藏起來，列印時只印這一份。
import Board, { Tick } from "./Board";
import { BASIS_LABEL, CHECKED_ON, DATE_SOURCES, FACT_LABEL, FIRE_SHORT, longDate, monthOf, titleOf, type Day } from "./days";
import { daySum, headline, rowsOf, sumFor, toBuy, usedTables, uses, type State } from "./list";

const HOST = (url: string) => new URL(url).hostname.replace(/^www\./, "");

function PaperDay({ s, d }: { s: State; d: Day }) {
  const used = usedTables(s, d);
  const set = used.filter((t) => !t.clear);
  const sum = daySum(s, d);
  const left = toBuy(s, d).filter((r) => !r.done).length;
  const skip = d.tables.filter((t) => !uses(s, t));
  const hko = monthOf(d.date) === 1 ? DATE_SOURCES.hko1 : DATE_SOURCES.hko2;
  return (
    <section className="bb-sheet" data-n={Math.min(used.length, 4)}>
      <header>
        <div><b>{d.name}</b><span>{longDate(d.date)}<br />農曆{d.lunar}</span></div>
        <p><b>{headline(s, d)}</b>{set.length > 0 && `：${set.map((t) => t.who).join("、")}`}{left > 0 && `　還差 ${left} 樣沒買`}<br />{d.note}{skip.length > 0 && ` 這份沒印：${skip.map((t) => t.who).join("、")}。`}</p>
      </header>
      {used.map((t) => {
        const rows = rowsOf(s, t);
        const alts = [
          { of: "幾點", alts: t.when.alts },
          { of: "在哪", alts: t.where.alts },
          ...rows.map((r) => ({ of: r.short ?? r.name, alts: r.alts })),
        ].filter((x) => x.alts?.length).map((x) => `${x.of}：${x.alts!.map((a) => a.text).join("或 ").replace(/。或 /g, "；")}`);
        return (
          <article key={t.id} className="bb-ptable">
            <Board t={t} rows={rows} />
            <div className="bb-pside">
              <h3>{titleOf(t)}</h3>
              <p><b>幾點</b>{t.when.text}（{FACT_LABEL[t.when.basis]}）</p>
              <p><b>在哪</b>{t.where.text}（{FACT_LABEL[t.where.basis]}）</p>
              <ul>
                {rows.map((r) => {
                  const all = t.clear ? undefined : sumFor(sum, r);
                  return (
                    <li key={r.key}>
                      <Tick on={r.done} />
                      <span>{r.name}<small>{[r.keep ? `不用買${r.from && r.tip ? `，${r.tip}` : ""}` : r.need < r.qty && r.tip, !r.mine && !r.changed && r.basis === "split" && BASIS_LABEL.split, all].filter(Boolean).join("・")}</small></span>
                      <b>{r.qty} {r.unit}</b>
                    </li>
                  );
                })}
              </ul>
            </div>
            {alts.length > 0 && <p className="bb-palts"><b>也有人這樣</b>{alts.join(" ")}</p>}
          </article>
        );
      })}
      <footer>
        <p><b>家裡長輩說的優先。</b>擺法和份數每家不同，出處都在 judyxi.github.io/baibai{set.length > 0 && <span>用火：{FIRE_SHORT.text}</span>}</p>
        <p>國曆、農曆對照：{[DATE_SOURCES.cwa, DATE_SOURCES.dgpa, hko].map((x) => `${x.by}〈${x.name}〉${HOST(x.url)}`).join("；")}。{CHECKED_ON} 查。</p>
      </footer>
    </section>
  );
}

export default function Paper({ s, days }: { s: State; days: Day[] }) {
  return <div className="bb-paper" aria-hidden="true">{days.map((d) => <PaperDay key={d.id} s={s} d={d} />)}</div>;
}
