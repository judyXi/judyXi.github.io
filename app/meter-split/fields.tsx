"use client";

import { createContext, useContext } from "react";
import { X } from "lucide-react";
import type { Issue } from "./split";

type Ctx = {
  set: (field: string, value: string) => void;
  /** 正在打字的那一格，先不急著說它錯 */
  focus: string;
  issues: Issue[];
};
export const FormCtx = createContext<Ctx>({ set: () => {}, focus: "", issues: [] });

export const fieldId = (f: string) => `ms-${f.replaceAll(".", "-")}`;

function useField(f: string) {
  const { set, focus, issues } = useContext(FormCtx);
  const mine = focus === f ? undefined : issues.find((i) => i.field === f && i.level !== "need");
  const flagged = mine?.level === "fix" || (focus !== f && issues.some((i) => i.level === "fix" && i.also?.includes(f) && i.field !== focus));
  return { set, issue: mine, flagged };
}

export function Say({ f, className = "" }: { f: string; className?: string }) {
  const { issue } = useField(f);
  if (!issue) return null;
  return (
    <p id={`${fieldId(f)}-say`} className={`ms-say ms-say-${issue.level} ${className}`}>
      {issue.msg}
    </p>
  );
}

type Base = { f: string; label: string; value: string; className?: string };

/** 電表小窗：黑底白字的讀數 */
export function Reading({ f, label, value, say = true, className = "" }: Base & { say?: boolean }) {
  const { set, issue, flagged } = useField(f);
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={fieldId(f)} className="ms-dial-label">{label}</label>
      <input
        id={fieldId(f)} data-f={f} type="text" inputMode="decimal" autoComplete="off" enterKeyHint="next" maxLength={14} placeholder="–"
        className={`ms-dial ${flagged ? "ms-bad" : ""}`} value={value} onChange={(e) => set(f, e.target.value)}
        aria-invalid={flagged || undefined} aria-describedby={issue ? `${fieldId(f)}-say` : undefined}
      />
      {say && <Say f={f} />}
    </div>
  );
}

export function NumberBox({ f, label, value, unit, whole, hint, className = "" }: Base & { unit: string; whole?: boolean; hint?: string }) {
  const { set, issue, flagged } = useField(f);
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={fieldId(f)} className="ms-label">{label}</label>
      <span className={`ms-box ${flagged ? "ms-bad" : ""}`}>
        <input
          id={fieldId(f)} data-f={f} type="text" inputMode={whole ? "numeric" : "decimal"} autoComplete="off" enterKeyHint="next" maxLength={16}
          value={value} onChange={(e) => set(f, e.target.value)} placeholder="–"
          aria-invalid={flagged || undefined} aria-describedby={issue ? `${fieldId(f)}-say` : undefined}
        />
        <span aria-hidden="true">{unit}</span>
      </span>
      {hint && !issue && <p className="ms-hint">{hint}</p>}
      <Say f={f} />
    </div>
  );
}

export function DateBox({ f, label, value, min, max, className = "" }: Base & { min?: string; max?: string }) {
  const { set, issue, flagged } = useField(f);
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={fieldId(f)} className="ms-label">{label}</label>
      <input
        id={fieldId(f)} data-f={f} type="date" value={value} min={min || undefined} max={max || undefined} onChange={(e) => set(f, e.target.value)}
        className={`ms-date ${flagged ? "ms-bad" : ""}`} aria-invalid={flagged || undefined} aria-describedby={issue ? `${fieldId(f)}-say` : undefined}
      />
      <Say f={f} />
    </div>
  );
}

export function NameBox({ f, label, value, placeholder, className = "min-w-0" }: Base & { placeholder: string }) {
  const { set } = useContext(FormCtx);
  return (
    <div className={`flex-1 ${className}`}>
      <label htmlFor={fieldId(f)} className="sr-only">{label}</label>
      <input id={fieldId(f)} data-f={f} type="text" autoComplete="off" enterKeyHint="next" maxLength={20} placeholder={placeholder} value={value} onChange={(e) => set(f, e.target.value)} className="ms-name" />
      <Say f={f} />
    </div>
  );
}

export function Heads({ value, max, who, onChange }: { value: number; max: number; who: string; onChange: (n: number) => void }) {
  return (
    <span className="ms-step" role="group" aria-label={`${who}住幾個人`}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label="少一個人">−</button>
      <output aria-live="polite">{value} 人</output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="多一個人">＋</button>
    </span>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="ms-chip" aria-pressed={on} onClick={onClick}>
      {children}
      {on && <X size={14} aria-hidden="true" />}
    </button>
  );
}

const TAGS = { read: "實抄", est: "估算", deal: "議定" } as const;
/** 這個數字怎麼來的：抄的、估的、大家談好的 */
export const Tag = ({ kind }: { kind: keyof typeof TAGS }) => <span className={`ms-tag ms-tag-${kind}`}>{TAGS[kind]}</span>;
