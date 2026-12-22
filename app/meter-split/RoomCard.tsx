"use client";

import { useContext } from "react";
import { ArrowRight, X } from "lucide-react";
import { RoomWindow } from "./art";
import { Chip, DateBox, FormCtx, Heads, NameBox, NumberBox, Reading, Say, Tag, fieldId } from "./fields";
import { emptyNext } from "./store";
import { MAX_HEADS, carryOf, dayNumber, isoDay, kwhText, plain, type Form, type Room, type RoomUse } from "./split";

/** 每間固定一個顏色，長條和結果都用同一個。第 9 間起用灰色 */
const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const roomColor = (r: Pick<Room, "hue">) => COLORS[r.hue] ?? "#7C8A8C";

const dayAfter = (iso: string) => {
  const n = dayNumber(iso);
  return n === null ? "" : isoDay(n + 1);
};

export default function RoomCard({ room: r, at, form, use, names, edit, remove }: {
  room: Room;
  at: number;
  form: Form;
  use: RoomUse | undefined;
  names: { id: string; name: string }[];
  edit: (patch: Partial<Room>, undo?: string) => void;
  remove: (() => void) | null;
}) {
  const { issues } = useContext(FormCtx);
  const meters = form.mode === "meters";
  const f = (k: string) => `${r.id}.${k}`;
  const name = names.find((n) => n.id === r.id)!.name;
  const later = names.find((n) => n.id === `${r.id}:next`)?.name ?? "";
  const lit = !issues.some((i) => i.level !== "note" && (i.field.startsWith(`${r.id}.`) || i.also?.some((a) => a.startsWith(`${r.id}.`))));
  const old = carryOf(r);
  const sum = use && <b className="ms-sum">{kwhText(use.total)} 度</b>;

  return (
    <li className="min-w-0">
      <fieldset className="ms-room">
        <legend className="sr-only">{name}</legend>
        <div className="flex items-start gap-2">
          <RoomWindow lit={lit} color={roomColor(r)} className="mt-0.5 h-10 w-10 shrink-0" />
          <NameBox f={f("name")} label={meters ? `第 ${at + 1} 間叫什麼` : `第 ${at + 1} 位叫什麼`} value={r.name} placeholder={meters ? `第 ${at + 1} 間（名字或樓層）` : `第 ${at + 1} 位（寫名字）`} />
          {remove && (
            <button type="button" onClick={remove} className="ms-x" aria-label={`刪掉${name}`}>
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        {meters && !r.missing && (
          <div className="ms-meter">
            {r.swapped ? (
              <>
                <p className="ms-meter-name">舊表</p>
                <div className="ms-pair">
                  <Reading f={f("prev")} label="上期讀數" value={r.prev} />
                  <ArrowRight size={18} aria-hidden="true" />
                  <Reading f={f("oldEnd")} label="拆下來時" value={r.oldEnd} />
                </div>
                <p className="ms-meter-name">新表</p>
                <div className="ms-pair">
                  <Reading f={f("newStart")} label="裝上時" value={r.newStart} />
                  <ArrowRight size={18} aria-hidden="true" />
                  <Reading f={f("curr")} label="本期讀數" value={r.curr} />
                </div>
                <p className="ms-meter-hint">跳滿歸零也填這裡：舊表拆下填滿格的數字（像 10000），新表裝上填 0。</p>
              </>
            ) : (
              <div className="ms-pair">
                <Reading f={f("prev")} label="上期讀數" value={r.prev} />
                <ArrowRight size={18} aria-hidden="true" />
                <Reading f={f("curr")} label="本期讀數" value={r.curr} />
              </div>
            )}
            {old && (
              <p className="ms-meter-hint">
                {old.added
                  ? `上期讀數 ${r.prev}＝最後抄到的 ${plain(old.base!)}＋之前估過的 ${plain(old.est)}。估過的已經收過錢，不會再收一次。`
                  : `之前沒抄到，先估過 ${plain(old.est)} 度。上期讀數要填「最後抄到的數字＋${plain(old.est)}」，才不會再收一次。`}
              </p>
            )}
            {sum && (
              <p className="ms-meter-sum">
                {use.segs.length > 1 ? `${kwhText(use.segs[0].to - use.segs[0].from)}＋${kwhText(use.segs[1].to - use.segs[1].from)}＝` : "用了 "}
                {sum} <Tag kind="read" />
              </p>
            )}
          </div>
        )}

        {meters && r.missing && (
          <div className="ms-panel">
            <p className="font-bold">沒抄到，或這間沒裝分表。先算幾度？</p>
            <div className="mt-1.5 grid gap-1.5" role="radiogroup" aria-label={`${name}沒抄到，怎麼估`}>
              <label className="ms-opt">
                <input type="radio" name={`ms-${r.id}-est`} checked={r.estBy === "avg"} onChange={() => edit({ estBy: "avg" })} id={r.estBy === "avg" ? fieldId(f("est")) : undefined} />
                <span>照其他房的平均（每人每天用一樣多）</span>
              </label>
              <label className="ms-opt">
                <input type="radio" name={`ms-${r.id}-est`} checked={r.estBy === "own"} onChange={() => edit({ estBy: "own" })} />
                <span>大家談好一個度數，像照上一期</span>
              </label>
            </div>
            {r.estBy === "own" ? <NumberBox f={f("est")} label="談好算幾度" unit="度" value={r.est} className="mt-2 max-w-[12rem]" /> : <Say f={f("est")} />}
            {use && (
              <p className="mt-2">
                先算 {sum} <Tag kind="est" />
                {use.avg && <span className="ms-fine">其他房 {kwhText(use.avg.use)} 度 ÷ {use.avg.base} × {use.avg.mine}（{form.start && form.end ? "人數×天數" : "人數"}）</span>}
              </p>
            )}
            <p className="ms-fine">估的會先從帳單扣掉，剩下才是公電。抄到了就關掉「沒抄到」，補讀數重算。</p>
          </div>
        )}

        {r.partial && (
          <div className="ms-panel">
            <p className="font-bold">住哪幾天？頭尾那天都算</p>
            <div className="ms-dates mt-1.5">
              <DateBox f={f("from")} label="從（空著＝期初）" value={r.from} min={form.start} max={form.end} />
              <DateBox f={f("to")} label="到（空著＝期末）" value={r.to} min={form.start} max={form.end} />
            </div>
            {meters && !r.missing && <p className="ms-fine">填住進來、搬走那天抄的讀數最準。那天沒抄，就填這期開頭和結尾抄的，但空著那幾天用的電，也會算在{r.name.trim() ? name : "這個人"}頭上。</p>}
          </div>
        )}

        {r.next && (
          <div className="ms-panel">
            <p className="font-bold">這間中途換人住</p>
            <div className="ms-dates mt-1.5">
              <DateBox f={f("to")} label={`${name}住到（含當天）`} value={r.to} min={form.start} max={form.end} className="ms-wide" />
            </div>
            <div className="mt-2.5 flex flex-wrap items-start gap-2">
              <NameBox f={f("next.name")} label="後來的人叫什麼" value={r.next.name} placeholder="後來的人（寫名字）" className="min-w-[6rem]" />
              <Heads value={r.next.heads} max={MAX_HEADS} who={later} onChange={(heads) => edit({ next: { ...r.next!, heads } })} />
            </div>
            <div className="ms-dates mt-2">
              <DateBox f={f("next.from")} label="從哪天住進來" value={r.next.from} min={form.start} max={form.end} />
              {meters && !r.missing && <NumberBox f={f("next.hand")} label="那天分表讀數" unit="" value={r.next.hand} hint="沒抄可以空著" />}
            </div>
            {meters && !r.missing && r.swapped && r.next.hand && (
              <div className="mt-2 flex flex-wrap gap-x-5" role="radiogroup" aria-label="交接那天看的是哪一顆表">
                {(["old", "new"] as const).map((on) => (
                  <label key={on} className="ms-opt">
                    <input type="radio" name={`ms-${r.id}-hand`} checked={r.next!.handOn === on} onChange={() => edit({ next: { ...r.next!, handOn: on } })} />
                    <span>{on === "old" ? "看的是舊表" : "看的是新表"}</span>
                  </label>
                ))}
              </div>
            )}
            {meters && use?.splitByDays && <p className="mt-1.5"><Tag kind="est" /> <span className="ms-fine !inline">沒有交接讀數，先照兩個人住的天數拆這間的度數。</span></p>}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Heads value={r.heads} max={MAX_HEADS} who={name} onChange={(heads) => edit({ heads })} />
          {meters && <Chip on={r.missing} onClick={() => edit({ missing: !r.missing })}>沒抄到</Chip>}
          {meters && !r.missing && <Chip on={r.swapped} onClick={() => edit({ swapped: !r.swapped })}>換過表</Chip>}
          {!r.next && <Chip on={r.partial} onClick={() => edit({ partial: !r.partial })}>沒住滿</Chip>}
          {!r.partial && (
            <Chip on={!!r.next} onClick={() => (r.next ? edit({ next: null }, `拿掉「${later}」了`) : edit({ next: { ...emptyNext(), from: dayAfter(r.to) } }))}>
              中途換人
            </Chip>
          )}
        </div>
      </fieldset>
    </li>
  );
}
