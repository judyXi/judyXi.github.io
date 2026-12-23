import ShareButton from "@/components/ShareButton";
import { TOOL_TITLE, TOOL_URL } from "./money";
import { CHECKED, NEW_YEAR, NOTICE, slashDate } from "./newyear";

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

/** 央行公告、過年日期、怎麼算的 */
export default function Notice() {
  const { out } = NOTICE;
  return (
    <section className="re-notes" aria-label="換新鈔公告和算法">
      <div>
        <h2>過年新鈔哪天開始換？</h2>
        {out ? (
          <>
            <p><b>{out.days}</b></p>
            <p>地點：{out.places}</p>
            <p>每人最多換：{out.limit}</p>
            <p className="re-fine">{slashDate(out.published)} 公告，{slashDate(CHECKED)} 查的。<Out href={out.url}>看中央銀行公告：{out.title}</Out></p>
          </>
        ) : (
          <>
            <p className="re-yet">還沒公告</p>
            <p>2027 年春節哪幾天換、哪些分行可以換、每人最多換幾張，中央銀行都還沒說。出門前先看一下。</p>
            <p><Out href={NOTICE.list}>看中央銀行最新的新聞稿</Out></p>
            <p className="re-fine">{slashDate(CHECKED)} 查的，那天最新的新聞稿是 {slashDate(NOTICE.newest)}。</p>
          </>
        )}
      </div>
      <div>
        <h2>過年是哪一天？</h2>
        <p>除夕 <b>{NEW_YEAR.eve.text}</b>，農曆{NEW_YEAR.eve.lunar}。<br />初一 <b>{NEW_YEAR.first.text}</b>，農曆{NEW_YEAR.first.lunar}。</p>
        <p className="re-fine">照官方曆表：{NEW_YEAR.sources.map((s, i) => <span key={s.url}>{i > 0 && "、"}<Out href={s.url}>{s.name}</Out></span>)}</p>
      </div>
      <div>
        <h2>怎麼算的？</h2>
        <p>每一包先拿千元，再拿五百，最後拿百元。每包都拆好，再把張數加起來。選「百元鈔包厚一點」的那包，整包都用百元鈔。</p>
        <p className="re-fine">兩百元、兩千元鈔沒有算進來。</p>
        <p className="re-share"><ShareButton title={TOOL_TITLE} url={TOOL_URL} /></p>
        <p className="re-fine">傳出去的只有這個工具，你的名單不會跟著走。</p>
      </div>
    </section>
  );
}
