import { ExternalLink } from "lucide-react";
import { CHECKED, QUOTES, SOURCES, type Quote } from "./rules";

const day = (iso: string) => `${+iso.slice(0, 4)}/${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;

function Out({ to, children }: { to: keyof typeof SOURCES; children?: React.ReactNode }) {
  return (
    <a href={SOURCES[to].url} target="_blank" rel="noopener noreferrer" className="ms-out">
      {children ?? SOURCES[to].name}
      <ExternalLink size={14} aria-hidden="true" />
      <span className="sr-only">（開新分頁）</span>
    </a>
  );
}

function Original({ q }: { q: Quote }) {
  return (
    <details className="ms-quote">
      <summary>看官方原文</summary>
      <blockquote>{q.text}</blockquote>
      <p>{q.where}，<Out to={q.from} /></p>
    </details>
  );
}

const faqs = [
  {
    q: "用太兇害大家跳級距，怎麼不算在他頭上？",
    a: "一張帳單只有一組累進級距，哪一度落在哪一級，沒有人說得準。這裡用帳單金額除以總度數，每一度都一樣貴，誰來按計算機都會得到同一個數字。用得多的人，付的本來就比較多。",
  },
  {
    q: "分表跟台電抄表不是同一天，會怎樣？",
    a: "差那幾天的用電，會多算或少算到公電裡。台電帳單上有「下次抄表日」，跟著那天一起抄最準。真的對不起來，畫面會告訴你差幾度、先看哪幾格。",
  },
  {
    q: "公共區域也有裝分表，要填嗎？",
    a: "不用。帳單度數扣掉各房，剩下的就是公電。拿公共那顆表的度數來對一下，差不多就放心了。",
  },
  {
    q: "我填的東西會傳出去嗎？",
    a: "不會。名字、讀數、金額都只存在這台裝置的瀏覽器，下一期打開還在。按「清空」就會刪掉。",
  },
];

export default function LandlordRules() {
  return (
    <div className="ms-below">
      <section className="ms-law" aria-labelledby="ms-law-title">
        <p className="ms-law-kicker">這是另一件事</p>
        <h2 id="ms-law-title">房東跟房客收電費，有上限</h2>
        <p className="ms-lead">
          上面算的是室友、家人自己拆帳，怎麼分，大家說好就好。房東跟房客收電費，要看內政部的規定。這裡只整理條文，不判斷誰對誰錯。
        </p>

        <h3>哪些租約適用</h3>
        <ul className="ms-when">
          <li><b>2024/7/15 起簽的</b>跟房東簽的住宅租約</li>
          <li><b>2024/11/21 起簽的</b>跟包租公司簽的轉租約<Original q={QUOTES.sublease} /></li>
          <li><b>更早簽的舊約</b>照原本寫的，雙方同意才改用新規定<Original q={QUOTES.start} /></li>
        </ul>
        <p className="ms-note">店面、工廠不適用。房客自己拿台電帳單去繳的，也不適用這個上限。</p>
        <div className="ms-note">租不到 30 天、給人度假住，或是政府、合作社管理的房子，不歸租賃條例管，要另外問清楚。<Original q={QUOTES.scope} /></div>

        <h3>收費上限看帳單上的哪一格</h3>
        <dl className="ms-caps">
          <div>
            <dt>照度數收</dt>
            <dd>每度不能超過帳單上的<b>「當期每度平均電價」</b><Original q={QUOTES.perKwh} /></dd>
          </div>
          <div>
            <dt>不照度數收</dt>
            <dd>每一期收的總金額，不能超過帳單的<b>「每期電費總額」</b><Original q={QUOTES.flat} /></dd>
          </div>
          <div>
            <dt>屋外公設的電</dt>
            <dd>電梯、樓梯間這些，房東要先向台電申辦分攤，算進這張帳單才能收。沒申辦的，<b>不能另外收</b><Original q={QUOTES.perKwh} /></dd>
          </div>
          <div>
            <dt>屋內公用的電</dt>
            <dd>客廳、廚房用的已經算在帳單裡，可以另外約定怎麼分，但一樣不能超過上面的上限<Original q={QUOTES.indoor} /></dd>
          </div>
          <div>
            <dt>想看帳單</dt>
            <dd>電費由房客付的話，房東要提供這戶的電費資訊，房客也可以自己向台電申請查詢<Original q={QUOTES.info} /></dd>
          </div>
        </dl>

        <div className="ms-check">
          <p>
            <b>查證日 {day(CHECKED)}</b>　條文最近一次修正是 2025/4/18，改的是提前終止租約（第 18 點），電費這幾段沒動。
          </p>
          <Original q={QUOTES.latest} />
          <ul>
            {(Object.keys(SOURCES) as (keyof typeof SOURCES)[]).map((k) => <li key={k}><Out to={k} /></li>)}
          </ul>
          <p>有疑問可以打 1996 內政服務熱線，或問縣市政府。</p>
        </div>
      </section>

      <section className="ms-faq" aria-labelledby="ms-faq-title">
        <h2 id="ms-faq-title">常被問到的</h2>
        {faqs.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
