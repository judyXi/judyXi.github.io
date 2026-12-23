"use client";

import { CopyPlus, X } from "lucide-react";
import { Envelope, NoteTag } from "./art";
import { MONEY_LEN, NAME_MAX, NOTES, NOTE_SHORT, habit, packName, sheets, worth, yuan, type Line } from "./money";

/** 常見的幾種，點一下就填好。也可以自己打 */
const PICKS = [600, 1000, 1200, 2000, 3600, 6000];

export default function PackRow({ line, focus, fresh, onName, onAmount, onTidy, onPick, onThick, onAgain, onRemove, canAdd }: {
  line: Line;
  /** 游標在哪一格，正在打字就先不急著說它錯 */
  focus: string;
  /** 剛加進來的，滑進來一下 */
  fresh: boolean;
  onName: (v: string) => void;
  onAmount: (v: string) => void;
  onTidy: () => void;
  onPick: (v: number) => void;
  onThick: () => void;
  onAgain: () => void;
  onRemove: (keyboard: boolean) => void;
  canAdd: boolean;
}) {
  const { pack: p, at, money, counts, short } = line;
  const name = packName(p, at);
  const typing = focus === `${p.id}-amount`;
  const ok = money.state === "ok";
  const bad = money.state === "bad" && !typing ? money.why : "";
  const lack = ok && short > 0 && !typing;
  const say = `${p.id}-say`;
  // 不到 500 元本來就都是百元鈔，沒有差別就不放按鈕
  const canThick = ok && money.value >= 500;
  // 只是提醒的，用平常的字色，不用紅字
  const hint = !ok || typing ? "" : canThick && p.thick && counts[100] > 100 ? `百元鈔 ${yuan(counts[100])} 張，比一整疊還厚，先看袋子塞不塞得下。` : habit(money.value);
  const note = bad || (lack ? `鈔票只湊得到 ${yuan(worth(counts))} 元，還差 ${short} 元。改成整百，或自己補零錢。` : hint);

  return (
    <li className="re-pack" data-fresh={fresh || undefined} id={`re-${p.id}`}>
      <fieldset>
        <legend className="sr-only">{name}</legend>
        <Envelope counts={counts} className="re-env" />
        <div className="re-row">
          <label className="sr-only" htmlFor={`${p.id}-name`}>第 {at + 1} 包給誰</label>
          <input id={`${p.id}-name`} className="re-name" type="text" autoComplete="off" enterKeyHint="next" maxLength={NAME_MAX} placeholder={`第 ${at + 1} 包給誰`} value={p.name} onChange={(e) => onName(e.target.value)} />
          <label className="sr-only" htmlFor={`${p.id}-amount`}>{name}包多少</label>
          <span className="re-money" data-bad={!!bad || lack || undefined}>
            <input id={`${p.id}-amount`} type="text" inputMode="numeric" autoComplete="off" enterKeyHint="next" maxLength={MONEY_LEN} placeholder="金額" value={p.amount} onChange={(e) => onAmount(e.target.value)} onBlur={onTidy} aria-invalid={!!bad || lack || undefined} aria-describedby={note ? say : undefined} />
            <i aria-hidden="true">元</i>
          </span>
          <button type="button" className="re-x" onClick={(e) => onRemove(e.detail === 0)} aria-label={`刪掉${name}`}><X size={18} aria-hidden="true" /></button>
        </div>

        {ok ? (
          <>
            <p className="re-tags">
              {sheets(counts) ? NOTES.filter((n) => counts[n]).map((n) => (
                <span key={n}><NoteTag note={n} /><span className="sr-only">{NOTE_SHORT[n]}鈔</span> {yuan(counts[n])} 張</span>
              )) : <span>一張鈔票都拆不出來</span>}
            </p>
            <div className="re-acts">
              {canThick && <button type="button" className="re-chip" aria-pressed={p.thick} onClick={onThick}>百元鈔包厚一點</button>}
              {canAdd && <button type="button" className="re-chip" onClick={onAgain} aria-label={`再加一包，跟${name}一樣`}><CopyPlus size={16} aria-hidden="true" />再一包</button>}
            </div>
          </>
        ) : (
          <div className="re-picks" role="group" aria-label={`${name}包多少`}>
            {PICKS.map((v) => <button key={v} type="button" className="re-chip" onClick={() => onPick(v)}>{yuan(v)}</button>)}
          </div>
        )}
        {note && (
          <p id={say} className="re-say" data-soft={!bad && !lack || undefined}>
            {note}
          </p>
        )}
      </fieldset>
    </li>
  );
}
