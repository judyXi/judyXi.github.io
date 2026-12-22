// AI 交回來的東西。頁面和結果卡共用，尺寸全部用 em（見 oops.css），放大縮小看起來都一樣。
import { Fragment } from "react";
import type { Handover } from "./quiz";

export function Tick() {
  return (
    <svg className="oo-tick" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#3FA63A" />
      <path d="M6.8 12.4l3.6 3.7 7-7.6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 只在標點後面換行，不把一個詞切成兩半 */
export function Phrases({ text }: { text: string }) {
  return text.split(/(?<=[，。、：！？])(?!」)/).map((part, i) => (
    <span key={i} className="oo-phrase">
      {part}
    </span>
  ));
}

function Icon({ kind }: { kind: "file" | "folder" }) {
  return (
    <svg className="oo-icon" viewBox="0 0 24 24" aria-hidden="true" strokeLinejoin="round" stroke="#1B1B19" strokeWidth="1.8">
      {kind === "folder" ? (
        <path d="M2.5 5.5h7l2 2.5h10v11.5h-19z" fill="#F2C75C" />
      ) : (
        <path d="M5 2.5h9l5 5v14H5zM14 2.5v5h5" fill="#fff" />
      )}
    </svg>
  );
}

function Ping({ who, text }: { who: string; text: string }) {
  return (
    <p className="oo-ping">
      <b>{who}</b>
      <span>{text}</span>
    </p>
  );
}

// 【這裡填折數】標成沒填的樣子
function Blanks({ text }: { text: string }) {
  return text.split(/(【[^】]*】)/).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

// 檔案路徑只在 \\ 和 _ 後面換行，不把檔名切一半
function FilePath({ text }: { text: string }) {
  return text.split(/(?<=[\\_])/).map((part, i) => (
    <Fragment key={i}>
      {part}
      <wbr />
    </Fragment>
  ));
}

/** me：頁面上叫「你」，卡片是玩的人自己拿出去的，叫「我」 */
export default function HandoverView({ data, me = "你" }: { data: Handover; me?: "你" | "我" }) {
  switch (data.kind) {
    case "post":
      return (
        <div className="oo-sheet">
          <p className="oo-bar">
            <span className="oo-logo">粉</span>
            <b>公司粉專</b>
            <small>{data.stats}</small>
          </p>
          <p className={`oo-post oo-post-${data.look}`}>
            {data.look === "path" ? <FilePath text={data.text} /> : <Blanks text={data.text} />}
          </p>
          <Ping who={data.comment[0]} text={data.comment[1]} />
        </div>
      );
    case "quote":
      return (
        <div className="oo-sheet">
          <p className="oo-title">報價單</p>
          <dl className="oo-rows">
            {data.rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {data.stamp && <span className="oo-stamp">{data.stamp}</span>}
        </div>
      );
    case "mail":
      return (
        <div className="oo-sheet">
          <p className="oo-bar">
            <b>寄給：{data.to}</b>
            <small>已寄出</small>
          </p>
          <p className="oo-body">{data.text}</p>
          <Ping who={data.ping[0]} text={data.ping[1]} />
        </div>
      );
    case "card":
      return (
        <div className="oo-sheet oo-greet">
          <p className="oo-to">給 {data.to}：</p>
          <p className="oo-hand">
            <Phrases text={data.text} />
          </p>
          {data.ping && <Ping who={data.ping[0]} text={data.ping[1]} />}
        </div>
      );
    case "wall":
      return (
        <div className="oo-sheet oo-greet">
          <p className="oo-to">給 阿豪：</p>
          <ul className="oo-wall">
            {data.notes.map(([who, t]) => (
              <li key={who}>
                <span>{t}</span>
                <small>{who}</small>
              </li>
            ))}
            <li className="oo-mine">
              <span>
                {data.mine} <Tick />
              </span>
              <small>{me}</small>
            </li>
          </ul>
        </div>
      );
    case "chat":
      return (
        <div className="oo-sheet">
          <p className="oo-bar">
            <b>{data.room}</b>
          </p>
          <div className="oo-lines">
            {data.lines.map(([who, t]) => (
              <Ping key={t} who={who} text={t} />
            ))}
          </div>
        </div>
      );
    case "orders":
      return (
        <div className="oo-sheet">
          <p className="oo-bar">
            <b>明天 12:00 送達</b>
          </p>
          <dl className="oo-rows">
            {data.rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>
                  {v} <Tick />
                </dd>
              </div>
            ))}
            <div className="oo-sum">
              <dt>{data.total[0]}</dt>
              <dd>{data.total[1]}</dd>
            </div>
          </dl>
        </div>
      );
    case "cart":
      return (
        <div className="oo-sheet">
          <p className="oo-bar">
            <b>購物車（15）</b>
            <small>現在 {data.clock}</small>
          </p>
          <dl className="oo-rows">
            <div>
              <dt>{data.item}</dt>
              <dd className="oo-red">{data.status}</dd>
            </div>
          </dl>
          <p className="oo-pay">去結帳</p>
        </div>
      );
    case "wait":
      return (
        <div className="oo-sheet">
          <div className="oo-lines">
            {data.lines.map(([when, t]) => (
              <p key={when} className="oo-when">
                <small>{when}</small>
                <span>{t}</span>
              </p>
            ))}
          </div>
          <p className="oo-progress">{data.progress}</p>
        </div>
      );
    case "files":
      return (
        <div className="oo-sheet">
          <p className="oo-bar">
            <b>{data.notice}</b>
          </p>
          <ul className="oo-files">
            {data.names.map((n) => (
              <li key={n}>
                <Icon kind={data.icon} />
                <span>{n}</span>
              </li>
            ))}
          </ul>
        </div>
      );
  }
}
