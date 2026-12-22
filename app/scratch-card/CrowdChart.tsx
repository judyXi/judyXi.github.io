"use client";

import { useMemo, useState } from "react";
import { binsOf, rangeText, type Bin, type Crowd } from "./crowd";
import { money, signed, sumUp, type Game } from "./ledger";
import { LAW } from "./tickets";

const share = (b: Bin, all: number) => {
  const p = (b.people / all) * 100;
  return p === 0 ? "0" : p < 1 ? "不到 1" : String(Math.round(p));
};

/** 如果 100 個人都刮一樣多：你這一次，跟長期平均差多少 */
export default function CrowdChart({ game, crowd }: { game: Game; crowd: Crowd }) {
  const sum = sumUp(game);
  const bins = useMemo(() => binsOf(crowd.nets, sum.net), [crowd, sum.net]);
  const people = crowd.nets.length;
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(...bins.map((b) => b.people));
  const zero = bins.findIndex((b) => b.from === 0 && b.to === 0);
  const lo = bins[0].from, hi = bins[bins.length - 1].from;
  const indexOf = (net: number) => {
    if (Math.round(net) === 0) return zero;
    const i = bins.findIndex((b) => b.from !== b.to && net >= b.from && (net < b.to || (net <= b.to && b.from >= 0)));
    return i < 0 ? (net < 0 ? 0 : bins.length - 1) : net > 0 && i < zero ? zero + 1 : i;
  };
  const mine = indexOf(sum.net), mean = indexOf(crowd.mean);
  const place = (i: number) => `${((i + 0.5) / bins.length) * 100}%`;
  const edge = (i: number) => (i < 2 ? "is-left" : i > bins.length - 3 ? "is-right" : "");
  // 兩個記號靠太近，字就往兩邊讓開
  const near = Math.abs(mean - mine) < 4 && mean !== mine;
  const side = (i: number, other: number) => edge(i) || (near ? (i < other ? "is-right" : "is-left") : "");
  const show = at ?? mine;

  return (
    <section className="sc-card sc-crowd" aria-labelledby="sc-crowd-h">
      <h2 id="sc-crowd-h">如果 100 個人都刮一樣多</h2>
      <p>
        大約 <b>{crowd.lose} 個輸錢</b>、{crowd.win || (crowd.nets[people - 1] > 0 || sum.net > 0 ? "不到 1" : 0)} 個賺錢{crowd.even > 0 && `、${crowd.even} 個打平`}。平均每人{crowd.mean < 0 ? "輸" : "賺"} {money(Math.round(crowd.mean))}，你這次{sum.net < 0 ? `輸 ${money(sum.net)}` : sum.net > 0 ? `賺 ${money(sum.net)}` : "打平"}。
      </p>
      <div className="sc-chart" aria-hidden="true">
        <div className="sc-marks">
          {mean !== mine && (
            <span className={`is-mean ${side(mean, mine)}`} style={{ left: place(mean) }}>
              平均
            </span>
          )}
          <span className={`is-me ${side(mine, mean)}`} style={{ left: place(mine) }}>
            你{mean === mine && "，跟平均差不多"}
          </span>
        </div>
        <div className="sc-bars" onPointerLeave={() => setAt(null)}>
          {bins.map((b, i) => (
            <span
              key={`${b.from}:${b.to}`}
              className={`${b.to <= 0 && b.from < 0 ? "is-lose" : b.from === b.to ? "is-even" : "is-win"}${show === i ? " is-on" : ""}`}
              onPointerEnter={() => setAt(i)}
              onPointerDown={() => setAt(i)}
            >
              <i style={{ height: b.people ? `max(3px, ${(b.people / top) * 100}%)` : 0 }} />
            </span>
          ))}
        </div>
        <div className="sc-axis">
          <span>{signed(lo)}</span>
          <span style={{ left: place(zero) }} className={`is-zero ${edge(zero)}`}>
            $0
          </span>
          {/* 右邊太擠，數字會跟 $0 疊在一起，就只寫方向 */}
          <span>{bins.length - 1 - zero < 5 ? "賺 →" : `${signed(hi)} 以上`}</span>
        </div>
        <p className="sc-tip">
          {rangeText(bins[show], show === bins.length - 1)}：每 100 人約 {share(bins[show], people)} 個
        </p>
        <ul className="sc-kinds">
          <li>
            <i className="is-less" /> 輸錢
          </li>
          <li>
            <i className="is-even" /> 打平
          </li>
          <li>
            <i className="is-more" /> 賺錢
          </li>
        </ul>
      </div>
      <p>
        長期來看，每刮 $100，平均拿回 <b>${Math.round(crowd.rate * 100)}</b>。
        {sum.net > 0 ? "這次賺到是運氣，上面的平均不會因此改變。" : "這次輸多輸少是運氣，上面的平均不會因此改變。"}
        <a href={LAW.url} target="_blank" rel="noopener noreferrer">
          法律
          <span className="sr-only">（開新分頁）</span>
        </a>
        就規定，獎金原則上最多發回票面的 75%。
      </p>
      <details className="sc-more">
        <summary>看每一條有幾個人</summary>
        <div className="sc-wide">
          <table>
            <thead>
              <tr>
                <th scope="col">輸贏</th>
                <th scope="col">每 100 人約</th>
              </tr>
            </thead>
            <tbody>
              {bins.map((b, i) => (
                <tr key={`${b.from}:${b.to}`}>
                  <td>{rangeText(b, i === bins.length - 1)}</td>
                  <td>{share(b, people)} 個</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>用同一份獎項表，模擬 {people.toLocaleString("en-US")} 個人，每個人都跟你刮一樣多。平均那個數字是直接算的，沒有抽樣。</p>
      </details>
    </section>
  );
}
