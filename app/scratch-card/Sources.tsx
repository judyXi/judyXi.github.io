import { money } from "./ledger";
import { CHECKED_ON, HELP, LAW, TICKETS, oddsOf } from "./tickets";

const pct = (n: number) => `${(n * 100).toFixed(2)}%`;
const slash = (d: string) => d.replaceAll("-", "/");

/** 數字哪裡來。官方的期數和連結只放這裡，票面上不出現 */
export default function Sources() {
  return (
    <section className="sc-info" aria-labelledby="sc-info-h">
      <h2 id="sc-info-h">這些數字哪裡來</h2>
      <p>
        每種面額的獎金、張數和一本幾張，都照台灣彩券的上市公告抄。用的是 2026 年過年那一批，已經下市了。查證日是 {slash(CHECKED_ON)}。
      </p>
      <div className="sc-wide">
        <table className="sc-official">
          <caption className="sr-only">五種面額的中獎率和平均拿回</caption>
          <thead>
            <tr>
              <th scope="col">面額</th>
              <th scope="col">一本</th>
              <th scope="col">中獎率</th>
              <th scope="col">真的有賺</th>
              <th scope="col">每 $100 拿回</th>
            </tr>
          </thead>
          <tbody>
            {TICKETS.map((t) => {
              const o = oddsOf(t);
              return (
                <tr key={t.id} className={`is-${t.id}`}>
                  <th scope="row">
                    <i className="sc-swatch" aria-hidden="true" />
                    {money(t.price)}
                  </th>
                  <td>{t.pack} 張</td>
                  <td>{pct(o.win)}</td>
                  <td>{pct(o.more)}</td>
                  <td>${(o.rate * 100).toFixed(2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>
        「中獎」是有領到錢就算，不管有沒有回本。中獎率是用公告的張數重算的，五種都跟公告寫的一樣。{money(500)} 那款張張都中獎，但有六成拿回來的比花掉的少。
      </p>

      <h3>怎麼抽的</h3>
      <p>
        把發行的每一張都當成一樣的機會，隨機抽一張，抽走的不放回。整本就是連抽一整本的張數。拿到票的那一刻結果就定了，怎麼刮都不會變，前面輸多少也不影響下一張。
      </p>
      <p>
        真的一整本裡面怎麼配獎，公告沒有寫。所以這裡刮出來的整本，可能比真的更慘，也可能更好。
      </p>

      <h3>每一種獎有幾張</h3>
      <div>
        {TICKETS.map((t) => (
          <details key={t.id}>
            <summary>
              {money(t.price)} 的獎項，台彩第 {t.issue} 期
            </summary>
            <div className="sc-wide">
              <table>
                <thead>
                  <tr>
                    <th scope="col">獎金</th>
                    <th scope="col">張數</th>
                    <th scope="col">機率</th>
                  </tr>
                </thead>
                <tbody>
                  {t.tiers.map(([prize, count]) => (
                    <tr key={prize}>
                      <td>{money(prize)}</td>
                      <td>{count.toLocaleString("en-US")}</td>
                      <td>{count / t.issued < 0.0001 ? `${Math.round(t.issued / count).toLocaleString("en-US")} 張裡 1 張` : pct(count / t.issued)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td>沒中</td>
                    <td>{Math.round(oddsOf(t).blank * t.issued).toLocaleString("en-US")}</td>
                    <td>{pct(oddsOf(t).blank)}</td>
                  </tr>
                  <tr className="is-total">
                    <td>全部發行</td>
                    <td>{t.issued.toLocaleString("en-US")}</td>
                    <td>100%</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>
              原文：
              <a href={t.notice.url} target="_blank" rel="noopener noreferrer">
                台灣彩券 {slash(t.notice.date)} 上市公告
                <span className="sr-only">（開新分頁）</span>
              </a>
              ，找「遊戲期數：{t.issue}」。平均一張拿回 ${oddsOf(t).back.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}。
            </p>
          </details>
        ))}
      </div>

      <h3>法律怎麼說</h3>
      <p>
        <a href={LAW.url} target="_blank" rel="noopener noreferrer">
          公益彩券發行條例第 5 條
          <span className="sr-only">（開新分頁）</span>
        </a>
        ：「{LAW.text}」
      </p>

      <h3>這是模擬，跟真的彩券無關</h3>
      <p>
        票的名字和圖都是自己畫的。刮出來的結果不能兌獎，這裡也不賣彩券。未滿 18 歲不能買，也不能兌領公益彩券。
      </p>
      <p>
        如果真的停不下來，可以打免付費的
        <a href={`tel:${HELP.phone.replaceAll("-", "")}`}>投注成癮防治專線 {HELP.phone}</a>，號碼寫在
        <a href={HELP.url} target="_blank" rel="noopener noreferrer">
          台灣彩券官網
          <span className="sr-only">（開新分頁）</span>
        </a>
        。
      </p>
    </section>
  );
}
