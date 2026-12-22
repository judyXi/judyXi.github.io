// 桌面示意圖。手機、電腦、紙本都用這一張。
import type { CSSProperties } from "react";
import { Art, Burner, boxOf } from "./art";
import type { Table } from "./days";
import type { Row } from "./list";

/** 勾選框。空框和打勾的框，黑白印出來也分得出來 */
export function Tick({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="bb-tick" data-on={on || undefined} aria-hidden="true" focusable="false">
      <rect x="2" y="2" width="20" height="20" rx="4.5" />
      {on && <path d="M6.2 12.6l4.1 4.2 7.6-9.4" />}
    </svg>
  );
}

type Spot = { row: Row; side: "" | "左" | "右" };

/** 一排一排分好。成對的擺兩端，其他照順序放中間 */
export function linesOf(rows: Row[]): Spot[][] {
  const nums = [...new Set(rows.map((r) => r.row))].sort((a, b) => a - b);
  return nums.map((n) => {
    const line = rows.filter((r) => r.row === n).sort((a, b) => a.slot - b.slot);
    const pairs = line.filter((r) => r.pair);
    return [
      ...pairs.map((row): Spot => ({ row, side: "左" })),
      ...line.filter((r) => !r.pair).map((row): Spot => ({ row, side: "" })),
      ...[...pairs].reverse().map((row): Spot => ({ row, side: "右" })),
    ];
  });
}

export default function Board({ t, rows, onTap }: { t: Table; rows: Row[]; onTap?: (item: string) => void }) {
  return (
    <div className="bb-board" data-look={t.look} aria-hidden="true">
      <p className="bb-far">
        {t.look !== "wood" && !t.clear && <Burner />}
        <span>{t.far}這頭</span>
      </p>
      <div className="bb-cloth">
        {rows.length === 0 && <p className="bb-bare">這桌現在是空的</p>}
        {linesOf(rows).map((line, i) => (
          <div className="bb-line" key={i} data-pair={line.some((x) => x.side) || undefined}>
            {line.map(({ row, side }) => {
              const box = boxOf(row.art, row.qty);
              const inside = (
                <>
                  <span className="bb-pic"><Art kind={row.art} n={row.qty} /></span>
                  <span className="bb-tag">
                    <span className="bb-tag-name"><Tick on={row.done} /><b>{row.short ?? row.name}</b></span>
                    <span className="bb-tag-n">{side ? `${side}邊` : `${row.qty} ${row.unit}`}</span>
                  </span>
                </>
              );
              const props = { className: "bb-piece", "data-done": row.done || undefined, "data-mine": row.mine || undefined, style: { "--w": box.w } as CSSProperties };
              return onTap ? (
                <button key={row.key + side} type="button" tabIndex={-1} onClick={() => onTap(row.id)} {...props}>{inside}</button>
              ) : (
                <div key={row.key + side} {...props}>{inside}</div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="bb-near"><span>你站這邊</span></p>
    </div>
  );
}
