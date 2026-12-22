"use client";

import { ArrowRight, Check, Copy, RotateCcw, Share2, TriangleAlert } from "lucide-react";
import { Cat } from "./art";
import { Tag } from "./fields";
import { lineText, periodText, perHead, remainderLines, shareFraction, unitPrice, yuan, type Version } from "./message";
import { roomColor } from "./RoomCard";
import { ZERO, kwhText, type Form, type Issue, type Result } from "./split";

export type CopyState = "idle" | "done" | "fail";

/** 還沒填好、或對不起來時，一條一條帶去那一格 */
export function Todo({ issues, onJump, onOver, onSample, blank }: { issues: Issue[]; onJump: (f: string) => void; onOver: (more: string) => void; onSample: () => void; blank: boolean }) {
  const fix = issues.filter((i) => i.level === "fix");
  const need = issues.filter((i) => i.level === "need");
  const list = fix.length ? fix : need;
  return (
    <div className="ms-receipt">
      <h2 className="ms-h2">{fix.length ? `有 ${fix.length} 個地方對不起來` : blank ? "填好就會算在這裡" : `還差 ${need.length} 格`}</h2>
      {blank && !fix.length ? (
        <p className="mt-1.5 text-base leading-[1.8]">每個人付幾元、怎麼算的、零頭誰多付，整理成一段可以貼進 LINE 的話。</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {list.slice(0, 8).map((i) => (
            <li key={i.field + i.msg}>
              <button type="button" className={`ms-todo ${i.level === "fix" ? "ms-todo-fix" : ""}`} onClick={() => onJump(i.field)}>
                {i.level === "fix" && <TriangleAlert size={18} className="mt-1 shrink-0" aria-hidden="true" />}
                <span className="flex-1">{i.who && !i.msg.includes(i.who) && <b>{i.who}：</b>}{i.msg}</span>
                <ArrowRight size={17} className="mt-1 shrink-0" aria-hidden="true" />
              </button>
              {i.over && (
                <div className="ms-over">
                  <p>先看分表最右邊那一格：紅字或紅框多半是小數，1204.3 抄成 12043 就會多十倍。</p>
                  <p className="mt-1.5">抄表的日子跟台電差幾天，也會這樣。都核對過沒抄錯，可以大家說好這期不算公電，照各房度數的比例分整張帳單。</p>
                  <button type="button" className="ms-btn-light mt-2" onClick={() => onOver(i.over!)}>都沒抄錯，照比例分</button>
                </div>
              )}
            </li>
          ))}
          {list.length > 8 && <li className="text-[0.9375rem] text-[#51615F]">還有 {list.length - 8} 格，填完這些再看。</li>}
        </ul>
      )}
      {blank && (
        <button type="button" className="ms-btn-light mt-4" onClick={onSample}>先看一個填好的例子</button>
      )}
    </div>
  );
}

export function ResultView({ r, form, base, diff, withDiff, onWithDiff, onFirst, copy, onCopy, onManualCopy, blankName, onJump, onShare, onNext, headingRef }: {
  r: Result;
  form: Form;
  base: Version | null;
  diff: string[];
  withDiff: boolean;
  onWithDiff: (on: boolean) => void;
  onFirst: (id: string) => void;
  copy: CopyState;
  onCopy: () => void;
  onManualCopy: () => void;
  blankName: { field: string; count: number } | null;
  onJump: (f: string) => void;
  onShare: (() => void) | null;
  onNext: () => void;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const text = lineText(r, withDiff ? base : null);
  const roomOf = (i: number) => form.rooms[i];
  return (
    <>
      <div className="ms-receipt">
        <h2 ref={headingRef} tabIndex={-1} className="ms-h2 outline-none">每人付多少</h2>
        <p className="mt-0.5 text-[0.9375rem] leading-relaxed text-[#51615F]">
          {r.start && `${periodText(r.start, r.end)}，${r.days} 天・`}
          {r.mode === "meters" ? `平均每度約 ${unitPrice(r)} 元` : "整張帳單一起分"}
        </p>
        <ul className="mt-2">
          {r.payers.map((p) => {
            const each = perHead(p);
            return (
              <li key={p.id} className="ms-pay">
                <i style={{ background: roomColor(roomOf(p.room)) }} aria-hidden="true" />
                <span className="ms-pay-name">{p.name}</span>
                <b className="ms-pay-yuan">{yuan(p.pay)}<small> 元</small></b>
                <span className="ms-pay-why">
                  {r.mode === "meters" && (
                    <span>自己 {kwhText(p.own)} 度 <Tag kind={p.ownFrom === "est" ? "est" : "read"} /></span>
                  )}
                  {r.pub > ZERO && <span>公電的 {shareFraction(r, p)} <Tag kind="deal" /></span>}
                  {r.mode === "even" && <span>整張的 {shareFraction(r, p)} <Tag kind="deal" /></span>}
                  {p.extra && <span className="ms-plus">含零頭 1 元</span>}
                </span>
                {each && <span className="ms-pay-why">{each}</span>}
              </li>
            );
          })}
        </ul>
        <p className="ms-total">
          <span>合計</span>
          <span className="flex items-center gap-1.5 text-[0.9375rem] font-medium text-[#0F6E62]"><Check size={17} aria-hidden="true" />跟帳單一樣</span>
          <b>{yuan(r.amount)}<small> 元</small></b>
        </p>

        <div className="ms-odd">
          <h3 className="font-bold">零頭怎麼分</h3>
          {remainderLines(r).map((l) => <p key={l}>{l}</p>)}
          {(r.tie.length > 0 || form.first) && r.payers.length > 1 && (
            <label className="mt-1.5 flex flex-wrap items-center gap-2">
              <span>一樣大時，從誰開始補</span>
              <select value={r.first} onChange={(e) => onFirst(e.target.value)} className="ms-select">
                {r.payers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          )}
        </div>

        {diff.length > 0 && (
          <div className="ms-diff">
            <h3 className="font-bold">跟你上次複製的那一版比</h3>
            <ul>{diff.map((d) => <li key={d}>{d}</li>)}</ul>
            <label className="ms-opt mt-1">
              <input type="checkbox" checked={withDiff} onChange={(e) => onWithDiff(e.target.checked)} />
              <span>一起貼出去，讓先付的人多退少補</span>
            </label>
          </div>
        )}

        {blankName && (
          <p className="mt-3 text-base leading-relaxed">
            有 {blankName.count} 個名字還沒寫，別人看不出誰要付多少。
            <button type="button" className="ms-link" onClick={() => onJump(blankName.field)}>去寫名字</button>
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button type="button" onClick={onCopy} className="ms-copy">
            {copy === "done" ? <Check size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
            {copy === "done" ? "複製好了" : "複製，貼進 LINE"}
          </button>
          {onShare && (
            <button type="button" onClick={onShare} className="ms-btn-light !min-h-[3.25rem]">
              <Share2 size={18} aria-hidden="true" />
              分享
            </button>
          )}
        </div>
        <p role="status" className="mt-2 min-h-[1.6em] text-[0.9375rem] leading-relaxed text-[#51615F]">
          {copy === "done" && "打開 LINE 群組，長按輸入框貼上就好。"}
          {copy === "fail" && "這個瀏覽器不讓網頁直接複製。長按下面那段話，全選後複製。"}
        </p>
      </div>

      <div className="mt-5">
        <p className="mb-2 flex items-end gap-2 text-base font-bold text-[#FFF3D6]">
          <Cat className="-mb-2 h-16 w-16 shrink-0" />
          <span className="pb-1">會貼出去的是這段</span>
        </p>
        <pre id="ms-text" className="ms-bubble" onCopy={onManualCopy} tabIndex={0} aria-label="會貼進 LINE 的文字">{text}</pre>
      </div>

      <div className="mt-6 rounded-2xl border-2 border-[#4E7278] p-4 text-[#FFF3D6]">
        <p className="font-bold">下一期接著用</p>
        <p className="mt-0.5 text-[0.9375rem] leading-relaxed text-[#CFDEDC]">
          {r.mode === "meters" ? "本期讀數會搬到上期，名字留著，下次只要抄一次表。" : "名字和分法留著，下次只要填金額。"}
          {r.tie.length > 0 && "零頭也會換下一位先補。"}
        </p>
        <button type="button" onClick={onNext} className="ms-btn-night mt-3">
          <RotateCcw size={17} aria-hidden="true" />
          換到下一期
        </button>
      </div>
    </>
  );
}

/** 帳單那幾度是怎麼來的：各房一段一段，剩下的是公電 */
export function UsageBar({ parts, total }: { parts: { id: string; name: string; v: bigint; color: string; est: boolean; pub?: boolean }[]; total: bigint }) {
  const pct = (v: bigint) => (total === ZERO ? 0 : Number((v * BigInt(10000)) / total) / 100);
  return (
    <figure>
      <div className="ms-bar" role="img" aria-label={`共 ${kwhText(total)} 度：${parts.map((p) => `${p.name} ${kwhText(p.v)} 度`).join("、")}`}>
        {parts.filter((p) => p.v > ZERO).map((p) => (
          <span key={p.id} className={p.est ? "ms-guess" : ""} style={{ flexGrow: pct(p.v), background: p.color }} title={`${p.name} ${kwhText(p.v)} 度，佔 ${pct(p.v).toFixed(0)}%`} />
        ))}
      </div>
      <figcaption className="ms-legend">
        {parts.map((p) => (
          <span key={p.id}>
            <i className={p.est ? "ms-guess" : ""} style={{ background: p.color }} aria-hidden="true" />
            {p.name} <b>{kwhText(p.v)} 度</b>
            {!p.pub && <Tag kind={p.est ? "est" : "read"} />}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
