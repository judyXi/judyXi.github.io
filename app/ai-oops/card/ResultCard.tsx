// 結果卡（1080×1440）和分享縮圖（1200×630）的版面。
// 只給 scripts/ai-oops-cards.mjs 做圖用，網站頁面不會載入這個檔案。
import HandoverView, { Phrases, Tick } from "../Handover";
import { Mascot, MascotHead, POSE_FOR } from "../Mascot";
import { ALL_OPTIONS, QUIZ_TITLE, QUIZ_URL, type Outcome } from "../quiz";

const SHORT_URL = QUIZ_URL.replace("https://", "");

export function ResultCard({ outcome }: { outcome: Outcome }) {
  const { result, star, line } = outcome;
  const parts = result.name.split(/(?<=，)/);
  return (
    <div className="rc">
      <header className="rc-head">
        <div>
          <p className="rc-kind">我的 AI 員工翻車報告</p>
          <h1 className={parts.length > 1 ? "rc-name rc-name-2" : "rc-name"}>
            「{parts.map((p, i) => (
              <span key={p}>
                {i > 0 && (
                  <>
                    <br />
                    <i />
                  </>
                )}
                {p}
              </span>
            ))}」
            <small>型主管</small>
          </h1>
        </div>
        <Mascot pose={POSE_FOR[result.id]} className="rc-mascot" />
      </header>

      <p className="rc-tag">{result.tagline}</p>

      <section className="rc-story">
        <p className="rc-me">
          <small>我說</small>
          <span>{star.say}</span>
        </p>
        <p className="rc-it">
          <MascotHead mood="proud" className="rc-face" />
          <span>
            {star.reply} <Tick />
          </span>
          <small>打開一看</small>
        </p>
        <div className="rc-hand">
          <HandoverView data={star.handover} me="我" />
        </div>
        <p className="rc-punch">
          <Phrases text={star.punch} />
        </p>
      </section>

      <section className="rc-next">
        <small>下次多說一句</small>
        <p>
          <Phrases text={line} />
        </p>
      </section>

      <footer className="rc-foot">
        <span>{QUIZ_TITLE}</span>
        <b>{SHORT_URL}</b>
      </footer>
    </div>
  );
}

/** 貼網址到 LINE、Threads 時出現的縮圖 */
export function ShareCover() {
  const star = ALL_OPTIONS[0];
  return (
    <div className="og">
      <div className="og-left">
        <h1>
          你的 AI 員工
          <br />
          有多容易翻車？
        </h1>
        <p>交代 5 件辦公室小事，看它交回什麼</p>
        <Mascot pose="thumb" className="og-mascot" />
      </div>
      <div className="og-right">
        <p className="rc-it">
          <span>
            {star.reply} <Tick />
          </span>
        </p>
        <HandoverView data={star.handover} />
      </div>
    </div>
  );
}
