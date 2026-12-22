// 規定怎麼寫的：生效的、元旦生效的、還是草案的分開，每一條都連回官方原文
import { ChevronDown } from "lucide-react";
import { AIRLINES, CHECKED, DESTS, MYTHS, SOURCES, TIMELINE, type Over100, type SourceId } from "./rules";

const date = CHECKED.replaceAll("-", "/");

function Links({ ids }: { ids: readonly SourceId[] }) {
  return (
    <>
      {ids.map((id) => (
        <a key={id} href={SOURCES[id].url} target="_blank" rel="noopener noreferrer" className="mr-4 inline-flex min-h-8 items-center text-[0.9375rem] text-link underline underline-offset-4">
          {SOURCES[id].name}
          {"via" in SOURCES[id] && "＊"}
          <span className="sr-only">（開新分頁）</span>
        </a>
      ))}
    </>
  );
}

const OVER: Record<Over100, string> = { no: "不收", apply: "要先申請", unclear: "官網沒寫清楚，先問" };

/** 元旦後還沒寫清楚的，跟查詢結果一樣先當作不能帶 */
const LATER: Record<Over100, string> = { no: "不收", apply: "官網還沒寫；IATA 規則禁止，問到同意前別帶", unclear: "官網沒寫清楚；IATA 規則禁止，問到同意前別帶" };

export default function RuleBook() {
  return (
    <section className="pb-rules px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
      <div className="mx-auto max-w-[35rem] lg:max-w-[66rem]">
        <h2>元旦到底改了什麼</h2>
        <p className="mt-1 text-base leading-[1.8] text-text">{date} 對過官方公告，每一條都附原文，可以自己點進去看。有＊的沒直接讀到原文。</p>
        <ul className="mt-5 grid gap-7 lg:grid-cols-3 lg:gap-9">
          {TIMELINE.map((t) => (
            <li key={t.title}>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="pb-state" data-state={t.state}>{t.state}</span>
                <span className="text-[0.9375rem] font-medium text-muted">{t.when}</span>
              </p>
              <h3 className="mt-2">{t.title}</h3>
              <p className="mt-1 text-base leading-[1.8] text-pretty text-text">{t.body}</p>
              <p><Links ids={t.src} /></p>
            </li>
          ))}
        </ul>

        <h2 className="mt-12">網路上傳的，跟官方差在哪</h2>
        <ul className="mt-4 grid gap-6 lg:grid-cols-3 lg:gap-9">
          {MYTHS.map((m) => (
            <li key={m.said}>
              <h3 className="-indent-[0.5em]">{m.said}</h3>
              <p className="mt-1 text-base leading-[1.8] text-pretty text-text">{m.fact}</p>
              <p><Links ids={m.src} /></p>
            </li>
          ))}
        </ul>

        <div className="mt-10 border-b border-[#D5DAD2]">
          <details className="pb-fold border-t border-[#D5DAD2]">
            <summary>
              各地怎麼規定
              <ChevronDown size={20} aria-hidden="true" />
            </summary>
            <table className="pb-table mb-5">
              <thead>
                <tr>
                  <th scope="col">地方</th>
                  <th scope="col">現行規定</th>
                  <th scope="col">超過 100 Wh</th>
                  <th scope="col">生效日</th>
                  <th scope="col">原文</th>
                </tr>
              </thead>
              <tbody>
                {DESTS.map((d) => (
                  <tr key={d.id}>
                    <th scope="row">{d.name}</th>
                    <td>{d.rule.slice(d.rule.indexOf("：") + 1)}</td>
                    <td><span className="text-muted sm:sr-only">超過 100 Wh：</span>{d.over100}</td>
                    <td><span className="text-muted sm:sr-only">生效日：</span>{d.since}</td>
                    <td><Links ids={d.src} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          <details className="pb-fold border-t border-[#D5DAD2]">
            <summary>
              航空公司收不收超過 100 Wh
              <ChevronDown size={20} aria-hidden="true" />
            </summary>
            <table className="pb-table mb-3">
              <thead>
                <tr>
                  <th scope="col">航空公司</th>
                  <th scope="col">今年登機（到 12/31）</th>
                  <th scope="col">2027/1/1 起登機</th>
                  <th scope="col">原文</th>
                </tr>
              </thead>
              <tbody>
                {AIRLINES.map((x) => (
                  <tr key={x.id}>
                    <th scope="row">{x.name}</th>
                    <td><span className="text-muted sm:sr-only">今年（到 12/31）：</span>{OVER[x.now]}</td>
                    <td>
                      <span className="text-muted sm:sr-only">2027/1/1 起：</span>
                      {LATER[x.later]}
                    </td>
                    <td><Links ids={x.noWh && x.noWh.src !== x.src ? [x.src, x.noWh.src] : [x.src]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mb-5 text-[0.9375rem] leading-relaxed text-muted">
              這些航空公司都是每人最多 2 個，100 Wh 以內可以帶。有＊的，出發前再問一次；沒列到的是還沒查到官方規定，請直接問航空公司。
            </p>
          </details>
        </div>
        <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted">
          ＊ 這幾個網站擋掉自動讀取，沒直接讀到官方原文，內容只對照過搜尋引擎收錄的文字。用到這幾條時，結果都會請你再問一次航空公司。
        </p>
      </div>
    </section>
  );
}
