"use client";

// 每一關的對話框和按鈕。這裡只管長相，按下去之後發生什麼事都在 game.ts。
import { useState } from "react";
import { C, CatOnKeypad, Goods, Legs, Plug, PointSticker } from "./Art";
import {
  ADDONS, APP_OPEN, DISCOUNT, DISCOUNT_AT, DODGES, POINTS_GOAL, PROGRESS, PUT_BACK, QUICK, STICKERS, WANDERED,
  askOf, bottlesLeft, comma, itemInfo, offered, offersFor, pointsOf, subtotal, yearsToGoal, type State,
} from "./game";

export type Act = (choice: string, value?: number) => void;
type P = { s: State; act: Act };

export type Line = { from: "machine" | "clerk"; lead?: string; say: string; aside?: string };

/** 現在是誰在講話、講什麼 */
export function lineOf(s: State): Line {
  const m = (say: string, aside?: string, lead?: string): Line => ({ from: "machine", say, aside, lead });
  const c = (say: string, aside?: string, lead?: string): Line => ({ from: "clerk", say, aside, lead });
  switch (s.step) {
    case "member":
      return s.n ? m("沒關係，現在辦一個！", "免費，只要填 18 欄。") : m("您好！有會員嗎？");
    case "phone":
      return s.n ? m("辦好了！您是紙箱會員。", undefined, "號碼「喵喵喵喵喵喵喵喵」沒問題。") : m("請輸入手機號碼。", "鍵盤上睡了一隻貓。");
    case "proof":
      return m("先確認您是真人。請點出真的有省到錢的優惠。");
    case "points":
      return m(
        `要集點嗎？集滿 ${comma(POINTS_GOAL)} 點送環保袋！`,
        `這瓶 ${pointsOf(s.drink)} 點，再買 ${comma(bottlesLeft(s.drink))} 瓶就好。`,
        s.believed ? `您相信了 ${s.believed} 個優惠，確定是真人。` : "一個都不信，確定是真人。",
      );
    case "addon":
      return offered(s)[0] === "souvenir"
        ? m("那這張呢？買了就能證明您沒加購。")
        : m("這幾樣也幫您拿好了！", undefined, s.n ? undefined : s.perks.includes("card") ? `集點卡給您。一天一瓶，約 ${yearsToGoal(s.drink)} 年集滿。` : "好，點數幫您倒掉。");
    case "almost": {
      const now = subtotal(s);
      const left = DISCOUNT_AT - now;
      return s.n === WANDERED
        ? m(`再買 ${left} 元，就折 ${DISCOUNT} 元！`, undefined, "您逛了一圈，拿了一包面紙。")
        : m(`再買 ${left} 元，就折 ${DISCOUNT} 元！`, undefined, `目前 ${now} 元。`);
    }
    case "app":
      if (s.n === APP_OPEN) return m("下載好了！請打開 App。");
      return s.n === 0 ? m("下載 App，下次結帳只要 1 分鐘喔！") : s.n === 1 ? m("真的不用嗎？", "App 會難過。") : m("確定要取消「不下載」嗎？");
    case "quick":
      if (s.n === PUT_BACK) return c("好，飲料幫你放回去。");
      return c(QUICK[s.n].ask, QUICK[s.n].aside, s.n === 0 ? "不好意思，換我問，很快。" : undefined);
    case "last":
      return m(["最後一題！您對今天的問題滿意嗎？", "那您對「滿意嗎」這一題，滿意嗎？", "還有一題！", "給五顆星！謝謝光——"][s.n]);
    case "pay":
      return c(`好安靜。一共 ${subtotal(s)} 元。`);
    default:
      return m("");
  }
}

/** 只在標點後面換行，不把一個詞切成兩半。不用「往回看」的寫法，舊 iPhone 看不懂會整頁打不開 */
const phrases = (text: string) => text.match(/[^，。！？]+[，。！？]*/g) ?? [text];

function Yes({ children, onClick, size = 1 }: { children: React.ReactNode; onClick: () => void; size?: 1 | 2 | 3 }) {
  return (
    <button type="button" className={`jd-btn jd-yes jd-yes-${size}`} onClick={onClick}>
      {children}
    </button>
  );
}

function No({ onClick, small = false, ...rest }: { onClick: () => void; small?: boolean } & React.ComponentProps<"button">) {
  return (
    <button type="button" {...rest} className={`jd-btn ${small ? "jd-tiny" : "jd-no"}`} onClick={onClick}>
      <span>不用謝謝</span>
    </button>
  );
}

function Member({ s, act }: P) {
  return s.n === 0 ? (
    <div className="jd-two">
      <button type="button" className="jd-btn jd-plain" onClick={() => act("yes")}>有</button>
      <button type="button" className="jd-btn jd-plain" onClick={() => act("none")}>沒有</button>
    </div>
  ) : (
    <div className="jd-stack">
      <Yes onClick={() => act("yes")}>好，辦一個</Yes>
      <No onClick={() => act("no")} />
    </div>
  );
}

/** 這裡沒有輸入框。號碼是畫出來的字，鍵盤是一張圖 */
function Phone({ s, act }: P) {
  const [a, b] = s.n ? ["喵喵", "喵喵喵"] : ["＿＿", "＿＿＿"];
  return (
    <div className="jd-stack">
      <div className="jd-phone" aria-hidden="true">
        09{a}-{b}-{b}
      </div>
      <CatOnKeypad awake={s.n > 0} />
      {s.n ? (
        <button type="button" className="jd-btn jd-plain" onClick={() => act("ok")}>喔，好</button>
      ) : (
        <div className="jd-two">
          <button type="button" className="jd-btn jd-yes" onClick={() => act("cat")}>摸摸貓</button>
          <No onClick={() => act("no")} />
        </div>
      )}
    </div>
  );
}

const POSTER = [C.coralSoft, C.mustard, C.sky, C.pink, C.greenLight, "#EBD3A6"];

function Proof({ s, act }: P) {
  const [on, setOn] = useState<number[]>([]);
  return (
    <div className="jd-stack">
      <div className="jd-posters" role="group" aria-label="優惠海報，可以選好幾張">
        {offersFor(s.drink).map((o, i) => (
          <button
            key={o.big}
            type="button"
            aria-pressed={on.includes(i)}
            className="jd-poster"
            style={{ background: POSTER[i] }}
            onClick={() => setOn(on.includes(i) ? on.filter((x) => x !== i) : [...on, i])}
          >
            <b>{o.big}</b>
            <span>{o.small}</span>
          </button>
        ))}
      </div>
      <button type="button" className="jd-btn jd-dark" onClick={() => act("done", on.length)}>
        {on.length ? `選好了，有 ${on.length} 個` : "一個都沒有"}
      </button>
    </div>
  );
}

function Points({ s, act }: P) {
  const left = STICKERS - s.peeled.length;
  const top = [2, 1, 0].find((i) => !s.peeled.includes(i));
  return (
    <div className="jd-stack">
      <Yes onClick={() => act("yes")}>好，我要集</Yes>
      <div className="jd-stuck">
        <No onClick={() => act("no")} disabled={left > 0} data-next={left ? undefined : ""} />
        {Array.from({ length: STICKERS }, (_, i) => {
          const gone = s.peeled.includes(i);
          return (
            <button
              key={i}
              type="button"
              className={`jd-sticker jd-sticker-${i} ${gone ? "is-off" : ""}`}
              disabled={gone}
              data-next={i === top ? "" : undefined}
              aria-label={`撕掉蓋在「不用謝謝」上面的貼紙，還有 ${left} 張`}
              onClick={() => act("peel", i)}
            >
              <PointSticker tone={i} />
            </button>
          );
        })}
      </div>
      <p className="jd-hint" aria-live="polite">
        {left === STICKERS ? "「不用謝謝」在貼紙下面。" : left ? `還有 ${left} 張。` : "撕乾淨了。"}
      </p>
    </div>
  );
}

function Addon({ s, act }: P) {
  const now = offered(s);
  // 退掉的留在原位，下面的不會跳上來，才可以一樣接一樣連著退
  const rows = s.n < ADDONS.length ? ADDONS : now;
  const sum = now.reduce((t, i) => t + itemInfo(i, s.drink).price, 0);
  return (
    <div className="jd-stack">
      <ul className="jd-rows">
        {rows.map((id) => {
          const it = itemInfo(id, s.drink);
          const gone = !now.includes(id);
          return (
            <li key={id} className={gone ? "is-gone" : ""}>
              <svg viewBox="-32 -64 64 74" aria-hidden="true">
                <Goods id={id} drink={s.drink} />
              </svg>
              <span>
                <b>{it.name}</b>
                <small>{id === "second" ? `（限明天來領）${it.price} 元` : id === "umbrella" ? `${it.price} 元，今天沒雨` : `${it.price} 元`}</small>
              </span>
              <No small aria-label={`${it.name}，不用謝謝`} data-next={id === now[0] ? "" : undefined} disabled={gone} onClick={() => act(id)} />
              {gone && <span className="jd-stamp">退回</span>}
            </li>
          );
        })}
      </ul>
      <Yes onClick={() => act("yes")}>{now.length > 1 ? `好，全都要（+${sum} 元）` : `好，也要（+${sum} 元）`}</Yes>
    </div>
  );
}

// 位置用百分比，而且按鈕自己也往回移同樣的百分比，所以不管畫面多寬、轉不轉向都會留在跑道裡
const TRACK: [number, number][] = [[50, 50], [2, 6], [98, 92], [14, 60]];

function Almost({ s, act }: P) {
  const tired = s.n >= DODGES;
  const wandered = s.n === WANDERED;
  const [x, y] = wandered ? TRACK[0] : TRACK[Math.min(s.n, DODGES)];
  return (
    <div className="jd-stack">
      {wandered ? (
        <p className="jd-hint">店裡已經逛完了。</p>
      ) : (
        <Yes onClick={() => act("yes")}>好，再逛一下</Yes>
      )}
      <div className="jd-track">
        <div className={`jd-runner ${tired ? "is-tired" : ""}`} style={{ left: `${x}%`, top: `${y}%`, transform: `translate(${-x}%, ${-y}%)` }}>
          <button
            type="button"
            className="jd-btn jd-no"
            data-run=""
            data-next=""
            // 滑鼠一靠近就跑；手指和鍵盤是按下去才跑
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse" && !tired) act("dodge");
            }}
            onClick={() => act(tired ? "no" : "dodge")}
          >
            <span>不用謝謝</span>
          </button>
          <Legs />
        </div>
      </div>
      <p className="jd-hint" aria-live="polite">
        {wandered ? "" : ["", "咦，按鈕跑掉了。", "又跑了。", "它跑累了，現在按得到。"][s.n]}
      </p>
    </div>
  );
}

function App({ s, act }: P) {
  if (s.n === APP_OPEN) {
    return (
      <div className="jd-stack">
        <div className="jd-app">
          <p className="jd-app-load" aria-hidden="true">
            <span>打開中</span>
            <i />
          </p>
          <p className="jd-app-open">
            <small>歡迎使用 App！</small>
            <b>結帳請洽櫃檯</b>
          </p>
        </div>
        <button type="button" className="jd-btn jd-dark jd-app-ok" onClick={() => act("ok")}>我就在櫃檯</button>
      </div>
    );
  }
  if (s.n === 2) {
    return (
      <div className="jd-two">
        <button type="button" className="jd-btn jd-plain" onClick={() => act("sure")}>確定</button>
        <button type="button" className="jd-btn jd-plain" onClick={() => act("cancel")}>取消</button>
      </div>
    );
  }
  return (
    <div className="jd-stack">
      <Yes size={s.n ? 3 : 2} onClick={() => act("yes")}>{s.n ? "下載！！！" : "下載"}</Yes>
      {s.n ? <No small onClick={() => act("no")} /> : <No onClick={() => act("no")} />}
    </div>
  );
}

function Quick({ s, act }: P) {
  if (s.n === PUT_BACK) {
    return (
      <div className="jd-stack">
        <button type="button" className="jd-btn jd-yes jd-yes-2" onClick={() => act("ok")}>等一下，飲料要！</button>
      </div>
    );
  }
  return (
    <div className="jd-two">
      <button type="button" className="jd-btn jd-plain" onClick={() => act("yes")}>要</button>
      <button type="button" className="jd-btn jd-plain" data-next="" onClick={() => act("no")}>不用謝謝</button>
    </div>
  );
}

function Last({ s, act }: P) {
  return s.n ? (
    <div className="jd-stack">
      <p className="jd-whisper">
        {s.n === 1 ? "店員小聲說：" : "全部的人："}
        <b>{["插頭在你手邊。", "拔！", "再一下！"][s.n - 1]}</b>
      </p>
      <button type="button" className={`jd-pull jd-pull-${s.n}`} onClick={() => act("unplug")}>
        <Plug />
        <span>{["拔掉插頭", "用力拔", "最後一下"][s.n - 1]}</span>
      </button>
    </div>
  ) : (
    <div className="jd-stack">
      <Yes size={2} onClick={() => act("yes")}>滿意</Yes>
      <No onClick={() => act("no")} />
    </div>
  );
}

function coins(total: number): number[] {
  const out: number[] = [];
  for (const c of [50, 10, 5, 1]) for (; total >= c; total -= c) out.push(c);
  return out;
}

function Pay({ s, act }: P) {
  const total = subtotal(s);
  return (
    <div className="jd-stack">
      <p className="jd-coins" aria-hidden="true">
        {coins(total).map((c, i) => (
          <span key={i} className={`jd-coin jd-coin-${c}`}>{c}</span>
        ))}
      </p>
      <button type="button" className="jd-btn jd-dark" onClick={() => act("pay")}>給 {total} 元，走人</button>
    </div>
  );
}

const GATES: Partial<Record<State["step"], (p: P) => React.ReactNode>> = {
  member: Member, phone: Phone, proof: Proof, points: Points, addon: Addon, almost: Almost, app: App, quick: Quick, last: Last, pay: Pay,
};

export default function Gate({ s, act }: P) {
  const View = GATES[s.step];
  const { from, lead, say, aside } = lineOf(s);
  const progress = PROGRESS[s.step] ?? "100";
  // 同一關裡只換按鈕、不換問題時，對話框不用重新跳一次
  const beat = s.step === "quick" && s.n < PUT_BACK ? "quick" : askOf(s);
  // 問得越來越快、機器越來越急，只有那句話自己重新跳一次
  const hurry = s.step === "quick" && s.n < PUT_BACK ? `jd-rush jd-rush-${s.n}` : s.step === "last" && s.n > 1 ? `jd-beg jd-beg-${s.n}` : "";
  if (!View) return null;
  return (
    <div className={`jd-bubble jd-from-${from}`}>
      <p className="jd-progress">
        <span>結帳進度</span>
        <i aria-hidden="true">
          <b style={{ width: `${progress}%` }} />
        </i>
        <span className="tabular-nums">{progress}%</span>
      </p>
      <div key={beat} className="jd-gate">
        <div className="jd-line" aria-live={s.step === "quick" || beat === "last:plug" ? "polite" : undefined}>
          {lead && <p className="jd-lead">{lead}</p>}
          <h2 data-say="" tabIndex={-1}>
            <span className="sr-only">{from === "clerk" ? "店員：" : "結帳機："}</span>
            <span key={say} className={hurry}>
              {phrases(say).map((part) => (
                <span key={part} className="jd-phrase">{part}</span>
              ))}
            </span>
          </h2>
          {aside && <p className="jd-aside">{aside}</p>}
        </div>
        <View s={s} act={act} />
      </div>
    </div>
  );
}
