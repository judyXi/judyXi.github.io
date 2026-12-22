"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Copy, RotateCcw, Send, X } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { Cat, Mark, RuleIcon } from "./art";
import { EMPTY, capacity, check, formatWh, needsWhen, numberGap, readMah, readVolt, readWh, shareText, unread, type Answers, type Field, type Reason, type Result, type Step } from "./check";
import { AIRLINES, CHECKED, DESTS, NEW_YEAR, SOURCES, STALE_AFTER, TOOL_TITLE, TOOL_URL, type SourceId } from "./rules";

// 切去看外殼、按上一頁再回來，填過的還在；關掉分頁就清掉
const STORAGE_KEY = "power-bank:v1";
const MAX_PEOPLE = 20;
const MAX_UNITS = 40;

const ASK_FOR: Record<Exclude<Step, "number">, string> = {
  shell: "外殼狀況",
  dest: "飛去哪",
  ccc: "有沒有 3C 標誌",
  inland: "會不會搭大陸境內航班",
  airline: "搭哪家",
  when: "哪天飛",
};

const askFor = (s: Step, a: Answers) => (s === "number" ? numberGap(a).name : ASK_FOR[s]);

const taipeiToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());

const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | null => (list.includes(v as T) ? (v as T) : null);
const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : "");
const count = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max ? (v as number) : 1);

function readSaved(): Answers | null {
  try {
    const d = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null");
    if (!d || typeof d !== "object") return null;
    return {
      mode: d.mode === "mah" ? "mah" : "wh",
      wh: text(d.wh),
      mah: text(d.mah),
      volt: text(d.volt),
      noVolt: d.noVolt === true,
      shell: oneOf(d.shell, ["good", "worn", "bad"] as const),
      dest: oneOf(d.dest, ["other", ...DESTS.map((x) => x.id)]),
      airline: oneOf(d.airline, ["other", ...AIRLINES.map((x) => x.id)]),
      when: oneOf(d.when, ["before", "after", "both"] as const),
      ccc: oneOf(d.ccc, ["yes", "no"] as const),
      inland: oneOf(d.inland, ["yes", "no"] as const),
      people: count(d.people, MAX_PEOPLE),
      units: count(d.units, MAX_UNITS),
    };
  } catch {
    return null;
  }
}

/** 網路慢時，畫面還沒接上就先打的字、先點的選項，接上後要留著 */
function readEarly(root: HTMLElement | null): Partial<Answers> {
  const early: Record<string, string> = {};
  root?.querySelectorAll<HTMLInputElement>("input[type=radio]:checked").forEach((r) => {
    early[r.name.replace("pb-", "")] = r.value;
  });
  const wh = root?.querySelector<HTMLInputElement>(".pb-input")?.value;
  if (wh) early.wh = wh;
  // 沒動過的話，分頁本來就停在 Wh，不能拿來蓋掉上次選的
  else if (early.mode === "wh") delete early.mode;
  return early as Partial<Answers>;
}

async function copyText(value: string): Promise<boolean> {
  try {
    // 有些 App 內建瀏覽器會一直不回應，等一秒就當作不行
    await Promise.race([navigator.clipboard.writeText(value), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 1000))]);
    return true;
  } catch {
    // 有些 App 內建瀏覽器不給用，改走舊方法
  }
  const ta = document.createElement("textarea");
  ta.value = value;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, value.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    // 真的不行就請使用者長按複製
  }
  ta.remove();
  return ok;
}

export default function PowerBankCheck() {
  const [a, setA] = useState<Answers>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState(CHECKED);
  const [allAir, setAllAir] = useState(false);
  const [seen, setSeen] = useState(true);
  const root = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = readSaved();
    const early = readEarly(root.current);
    setA((now) => ({ ...(saved ?? now), ...early }));
    setToday(taipeiToday());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(a));
    } catch {
      // 無痕模式等情況存不了，不影響使用
    }
  }, [a, loaded]);

  // 結論板有露出來、或已經滑過去看規定了，底下那條就收起來
  useEffect(() => {
    const el = panel.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting || e.boundingClientRect.top < 0), { rootMargin: "-64px 0px -72px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const set = (patch: Partial<Answers>) => setA((old) => ({ ...old, ...patch }));

  // 過了元旦，就只剩「2027 年以後」這一種
  const newYear = today >= NEW_YEAR;
  const answers = useMemo<Answers>(() => (newYear ? { ...a, when: "after" } : a), [a, newYear]);
  const result = check(answers);
  const u = capacity(answers);

  const started = u !== null || !!(a.wh || a.mah || a.volt || a.noVolt || a.shell || a.dest || a.airline);
  const steps: Step[] = ["number", "shell", "dest"];
  if (a.dest === "cn") steps.push("ccc");
  if (a.dest === "cn" && a.ccc === "no") steps.push("inland");
  steps.push("airline");
  if (needsWhen(answers) && !newYear) steps.push("when");

  const dest = DESTS.find((d) => d.id === a.dest);
  const nearby = dest?.airlines ?? ["ci", "br", "jx", "it"];
  const airlines = allAir || !a.dest || a.dest === "other" ? AIRLINES : AIRLINES.filter((x) => nearby.includes(x.id) || x.id === a.airline).sort((x, y) => nearby.indexOf(x.id) - nearby.indexOf(y.id));

  // 同一趟的事不用重填；數量是全部加起來算的，也要留著
  function again() {
    setA((old) => ({ ...EMPTY, mode: old.mode, dest: old.dest, airline: old.airline, when: old.when, inland: old.inland, people: old.people, units: old.units }));
    first.current?.querySelector<HTMLInputElement>(".pb-input")?.focus({ preventScroll: true });
    first.current?.scrollIntoView({ block: "center" });
  }

  // 底下那條：還沒答完就帶去下一題，答完了就帶去看結論
  function jump() {
    const next = result.level === "wait" ? result.missing[0] : null;
    const el = next && document.querySelector<HTMLElement>(`[data-step="${next}"]`);
    if (!el) return panel.current?.scrollIntoView({ block: "start" });
    el.scrollIntoView({ block: "center" });
    el.querySelectorAll<HTMLInputElement>(".pb-input:not(:disabled), .pb-chip input")[next === "number" ? numberGap(answers).at : 0]?.focus({ preventScroll: true });
  }

  return (
    <section ref={root} className="pb px-4 pb-10 pt-3 sm:px-8 sm:pb-16 sm:pt-8">
      <div className="mx-auto max-w-[35rem] lg:max-w-[66rem]">
        <AllToolsLink className="py-1" />
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:gap-10">
          <div className="min-w-0">
            <h1 className="mt-1 max-w-[11.5em] text-[1.625rem] font-bold leading-[1.3] sm:max-w-none sm:text-[2.5rem]">{TOOL_TITLE}</h1>
            <p className="pb-sub mb-4 mt-1 max-w-[13.5em] text-base leading-relaxed sm:mb-11 sm:mt-2 sm:max-w-none sm:text-lg">
              拿起來翻到背面，照外殼上印的填。
            </p>

            <div ref={first} className="pb-bank scroll-mt-20">
              <Cat mood={result.level} className="pb-cat" />
              <div className="pb-top" aria-hidden="true">
                <span className="pb-leds">
                  {steps.map((s) => (
                    <i key={s} data-on={!result.missing.includes(s)} />
                  ))}
                </span>
                <span className="pb-ports">
                  <i />
                  <i />
                </span>
              </div>
              <div className="pb-plate" data-step="number">
                <fieldset>
                  <legend className="sr-only">外殼上找得到哪一種數字？</legend>
                  <div className="pb-tabs">
                    <Radio group="mode" value="wh" now={a.mode} onPick={() => set({ mode: "wh" })} className="pb-tab">
                      找得到 Wh
                    </Radio>
                    <Radio group="mode" value="mah" now={a.mode} onPick={() => set({ mode: "mah" })} className="pb-tab">
                      只有 mAh
                    </Radio>
                  </div>
                </fieldset>
                {a.mode === "wh" ? <WhPlate a={a} set={set} /> : <MahPlate a={a} set={set} u={u} />}
              </div>
              <Gauge u={u} />
            </div>

            <div className="mt-6 grid gap-6 sm:mt-8">
              <Choices
                title="外殼現在怎樣？"
                name="shell"
                now={a.shell}
                onPick={(shell) => set({ shell })}
                rows
                options={[
                  ["good", "字看得清楚，沒外傷"],
                  ["worn", "字磨到看不清，或整顆都沒印字"],
                  ["bad", "鼓起、破損、漏液，或被召回過"],
                ]}
              />
              <Choices
                title="從台灣飛去哪？"
                name="dest"
                now={a.dest}
                onPick={(d) => {
                  setAllAir(false);
                  set({ dest: d });
                }}
                options={[...DESTS.map((d) => [d.id, d.name] as const), ["other", "其他國家"] as const]}
              />
              {a.dest === "cn" && (
                <Choices
                  title="外殼有清楚的 3C（CCC）標誌嗎？"
                  name="ccc"
                  now={a.ccc}
                  onPick={(ccc) => set({ ccc })}
                  options={[
                    ["yes", "有，看得清楚"],
                    ["no", "沒有，或很模糊"],
                  ]}
                />
              )}
              {a.dest === "cn" && a.ccc === "no" && (
                <Choices
                  title="到了大陸，還會搭境內航班嗎？"
                  name="inland"
                  now={a.inland}
                  onPick={(inland) => set({ inland })}
                  options={[
                    ["no", "不會，只飛台灣來回"],
                    ["yes", "會"],
                  ]}
                />
              )}
              <Choices
                title="搭哪家？"
                hint="機票上寫「由某某航空飛」的，選實際飛的那家。"
                name="airline"
                now={a.airline}
                onPick={(airline) => set({ airline })}
                options={[...airlines.map((x) => [x.id, x.name] as const), ["other", "不在這裡／還沒訂"] as const]}
                after={
                  airlines.length < AIRLINES.length && (
                    <button type="button" className="pb-more" onClick={() => setAllAir(true)}>
                      看全部 {AIRLINES.length} 家
                    </button>
                  )
                }
              />
              {needsWhen(answers) && !newYear && (
                <Choices
                  title="哪天飛？元旦前後答案不一樣"
                  name="when"
                  now={a.when}
                  onPick={(when) => set({ when })}
                  options={[
                    ["before", "來回都在今年"],
                    ["after", "2027/1/1 起"],
                    ["both", "去程今年、回程明年"],
                  ]}
                />
              )}
              <div className="flex flex-wrap items-center gap-x-7 gap-y-3" role="group" aria-label="人數和數量">
                <Stepper label="幾個人飛" value={a.people} max={MAX_PEOPLE} onChange={(people) => set({ people })} />
                <Stepper label="總共帶幾個" value={a.units} max={MAX_UNITS} onChange={(units) => set({ units })} />
              </div>
            </div>
          </div>

          <div ref={panel} className="mt-8 min-w-0 scroll-mt-20 lg:sticky lg:top-24 lg:mt-1 lg:self-start">
            <Panel a={answers} result={result} started={started} stale={today > STALE_AFTER} onAgain={again} />
          </div>
        </div>
      </div>

      {started && !seen && (
        <button type="button" className="pb-mini" data-level={result.level} onClick={jump}>
          {result.level !== "wait" && <Mark level={result.level} />}
          <span className="min-w-0 flex-1">{result.level === "wait" ? `接著填：${askFor(result.missing[0], answers)}` : result.title}</span>
          <span className="shrink-0 text-[0.9375rem] font-medium underline underline-offset-4">{result.level === "wait" ? `還差 ${result.missing.length} 題` : "看原因"}</span>
        </button>
      )}
    </section>
  );
}

// ── 外殼 ──────────────────────────────────────────────

type PlateProps = { a: Answers; set: (patch: Partial<Answers>) => void };

function NumberField({
  label, unit, value, field, hint, placeholder, disabled, onChange, set,
}: {
  label: string;
  unit: string;
  value: string;
  field: Field;
  hint?: string;
  placeholder: string;
  disabled?: boolean;
  onChange: (v: string) => void;
  set: PlateProps["set"];
}) {
  const id = useId();
  const bad = field.state === "bad" && !disabled;
  const note = field.state === "ok" && !disabled ? field.note : undefined;
  return (
    <div>
      <div className="pb-field">
        <label htmlFor={id}>{label}</label>
        <span className="pb-entry">
          <input
            id={id}
            className="pb-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            maxLength={40}
            placeholder={placeholder}
            value={value}
            disabled={disabled}
            aria-invalid={bad}
            aria-describedby={`${id}-note`}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
            }}
          />
          <span className="pb-unit" aria-hidden="true">{unit}</span>
        </span>
      </div>
      <div id={`${id}-note`} aria-live="polite">
        {bad ? (
          <p className="pb-err mt-1.5">
            {field.msg}
            {field.fix && (
              <button type="button" className="ml-1 min-h-8 font-bold underline underline-offset-4" onClick={() => set(field.fix!.patch)}>
                {field.fix.label}
              </button>
            )}
          </p>
        ) : note ? (
          <p className="mt-1.5 text-[0.9375rem] font-bold leading-relaxed">{note}</p>
        ) : (
          hint && <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-[color:var(--pb-muted)]">{hint}</p>
        )}
      </div>
    </div>
  );
}

function WhPlate({ a, set }: PlateProps) {
  return (
    <div className="mt-3">
      <NumberField label="額定能量" unit="Wh" placeholder="例 74" value={a.wh} field={readWh(a.wh)} onChange={(wh) => set({ wh })} set={set} hint="常印在背面最小的字裡，像「20000mAh 3.7V（74Wh）」。65W、100W 那種是充電速度，不是 Wh。" />
    </div>
  );
}

function MahPlate({ a, set, u }: PlateProps & { u: number | null }) {
  return (
    <div className="mt-3 grid gap-3">
      <NumberField label="電池容量" unit="mAh" placeholder="例 20000" value={a.mah} field={readMah(a.mah)} onChange={(mah) => set({ mah })} set={set} hint="印了兩個容量的話，填大的那個。" />
      <NumberField
        label="電池電壓"
        unit="V"
        placeholder="3.⋯"
        value={a.noVolt ? "" : a.volt}
        field={readVolt(a.volt)}
        disabled={a.noVolt}
        onChange={(volt) => set({ volt })}
        set={set}
        hint={a.noVolt ? undefined : "跟電池容量印在一起，多半是 3 點多。"}
      />
      <Specimen />
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base leading-snug">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#1E2B3A]" checked={a.noVolt} onChange={(e) => set({ noVolt: e.target.checked })} />
        找不到，外殼只印 5V、9V 這種
      </label>
      {u !== null && (
        <p className="text-[1.125rem] font-bold leading-snug" aria-live="polite">
          ＝ {formatWh(u)} Wh
        </p>
      )}
    </div>
  );
}

/** 外殼常同時印兩種電壓，直接指給他看該抄哪一行 */
function Specimen() {
  return (
    <figure className="pb-spec">
      <figcaption>外殼常印兩種電壓，抄打勾這行</figcaption>
      <ul>
        <li data-pick="true">
          <Check aria-hidden="true" />
          <span className="sr-only">要抄：</span>
          <span>電池容量 20000mAh <b>3.7V</b></span>
        </li>
        <li>
          <X aria-hidden="true" />
          <span className="sr-only">不要抄：</span>
          <span>額定容量 12000mAh（5V⎓3A）</span>
        </li>
        <li>
          <X aria-hidden="true" />
          <span className="sr-only">不要抄：</span>
          <span>輸出 5V⎓3A、9V⎓2A</span>
        </li>
      </ul>
    </figure>
  );
}

function Gauge({ u }: { u: number | null }) {
  const wh = u === null ? 0 : u / 1e6;
  // 0–100 佔一半，剛好踩在線上的還在綠色這邊
  const left = wh <= 100 ? wh * 0.485 : Math.min(98.5, wh <= 160 ? 51.5 + (wh - 100) * 0.45 : 81.5 + (wh - 160) * 0.2);
  return (
    <div className="pb-gauge" aria-hidden="true">
      <div className="pb-bar">{u !== null && <i style={{ left: `${left}%` }} />}</div>
      <div className="pb-ticks">
        <span style={{ left: "25%" }}>可以</span>
        <span style={{ left: "50%" }}>100</span>
        <span style={{ left: "65%" }}>看哪家</span>
        <span style={{ left: "80%" }}>160</span>
        <span style={{ left: "91%" }}>不行</span>
      </div>
    </div>
  );
}

// ── 選項 ──────────────────────────────────────────────

function Radio({
  group, value, now, onPick, className, children,
}: {
  group: string;
  value: string;
  now: string | null;
  onPick: () => void;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <label className={className}>
      <input type="radio" name={`pb-${group}`} value={value} checked={now === value} onChange={onPick} />
      <span>{children}</span>
    </label>
  );
}

function Choices<T extends string>({
  title, hint, name, now, options, onPick, rows, after,
}: {
  title: string;
  hint?: string;
  name: string;
  now: string | null;
  options: readonly (readonly [T, string])[];
  onPick: (v: T) => void;
  rows?: boolean;
  after?: React.ReactNode;
}) {
  return (
    <fieldset className="min-w-0" data-step={name}>
      <legend className="pb-q">
        {title}
        {hint && <span className="mt-0.5 block text-[0.9375rem] font-normal">{hint}</span>}
      </legend>
      <div className={`pb-chips ${rows ? "pb-rows" : ""}`}>
        {options.map(([id, label]) => (
          <Radio key={id} group={name} value={id} now={now} onPick={() => onPick(id)} className="pb-chip">
            {label}
          </Radio>
        ))}
        {after}
      </div>
    </fieldset>
  );
}

function Stepper({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-bold">{label}</span>
      <span className="pb-step">
        <button type="button" aria-label={`${label}，少 1`} disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))}>
          −
        </button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={`${label}，多 1`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
          ＋
        </button>
      </span>
    </div>
  );
}

// ── 結論 ──────────────────────────────────────────────

function Sources({ ids }: { ids: readonly SourceId[] }) {
  if (!ids.length) return null;
  return (
    <span className="block">
      {ids.map((id) => (
        <a key={id} href={SOURCES[id].url} target="_blank" rel="noopener noreferrer" className="pb-src">
          {SOURCES[id].name}
          {unread(id) && "（沒直接讀到）"}
          <span className="sr-only">（開新分頁）</span>
        </a>
      ))}
    </span>
  );
}

const MARK = { ok: "can", warn: "ask", stop: "no" } as const;

function ReasonList({ items }: { items: Reason[] }) {
  return (
    <ul className="pb-reasons">
      {items.map((r) => (
        <li key={r.text} data-tone={r.tone}>
          <i>
            <Mark level={MARK[r.tone]} />
          </i>
          <span>
            {r.text}
            <Sources ids={r.src} />
          </span>
        </li>
      ))}
    </ul>
  );
}

const FOUR = [
  ["carry", "放隨身行李"],
  ["check", "不能託運"],
  ["plug", "機上不充電"],
  ["two", "一人最多 2 個"],
] as const;

function Panel({ a, result, started, stale, onAgain }: { a: Answers; result: Result; started: boolean; stale: boolean; onAgain: () => void }) {
  const { level, title, lead, reasons, missing, question } = result;
  // 複製後又改了答案，就要能再按一次
  const [copied, setCopied] = useState("");
  const [note, setNote] = useState({ of: "", text: "" });
  const share = shareText(a, result);

  async function send() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: share });
        return;
      } catch (err) {
        // 使用者關掉選單，或連點兩下時選單還開著
        if (["AbortError", "InvalidStateError"].includes((err as Error).name)) return;
      }
    }
    setNote({ of: share, text: (await copyText(share)) ? "複製好了，貼到群組就行。" : `複製不了，請手動複製網址：${TOOL_URL}` });
  }

  async function copyQuestion() {
    if (question) setCopied((await copyText(question)) ? question : "fail");
  }

  return (
    <div className="pb-result">
      <div className="pb-verdict" data-level={level} aria-live="polite" aria-atomic="true">
        <h2 key={title} className="pb-pop">
          {level !== "wait" && <Mark level={level} />}
          {level === "wait" ? (started ? "還差一點" : "還沒開始查") : title}
        </h2>
        <p className="mt-1 text-[1.0625rem] font-medium leading-relaxed text-pretty">
          {level === "wait" ? `${lead}${started ? `再告訴我：${missing.map((s) => askFor(s, a) + (s === "number" ? numberGap(a).more : "")).join("、")}。` : "填外殼上的數字，再選外殼狀況、目的地和航空公司。"}` : lead}
        </p>
      </div>

      <div className="grid gap-5 p-5 sm:p-7">
        {level !== "wait" && (
          <>
            {/* 第一條已經寫在上面那塊，這裡只補它的原文連結 */}
            {reasons[0].text === lead ? (
              <>
                {reasons[0].src.length > 0 && (
                  <div>
                    <p className="font-bold leading-snug">官方原文</p>
                    <Sources ids={reasons[0].src} />
                  </div>
                )}
                {reasons.length > 1 && <ReasonList items={reasons.slice(1)} />}
              </>
            ) : (
              <ReasonList items={reasons} />
            )}

            {question && (
              <div className="rounded-2xl bg-[#FFF3CF] p-4">
                <p className="font-bold leading-snug">直接貼給客服問</p>
                <p className="mt-1.5 text-base leading-[1.75] [overflow-wrap:anywhere]">{question}</p>
                <button type="button" onClick={copyQuestion} className="pb-btn pb-btn-dark mt-3 w-full sm:w-auto">
                  {copied === question ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                  <span aria-live="polite">{copied === question ? "複製好了" : copied === "fail" ? "複製不了，請長按上面的字" : "複製這段話"}</span>
                </button>
              </div>
            )}

            {level !== "no" && <FourRules />}

            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={send} className={`pb-btn ${question ? "pb-btn-line" : "pb-btn-dark"}`}>
                <Send size={17} aria-hidden="true" />
                傳給旅伴
              </button>
              <button type="button" onClick={onAgain} className="pb-btn pb-btn-line">
                <RotateCcw size={17} aria-hidden="true" />
                再查一個
              </button>
            </div>
            <p className={note.of === share ? "text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere]" : "sr-only"} aria-live="polite">
              {note.of === share ? note.text : ""}
            </p>
          </>
        )}
        {level === "wait" && <FourRules />}
        <p className="border-t border-[color:var(--pb-line)] pt-3 text-[0.9375rem] leading-relaxed text-[color:var(--pb-muted)]">
          {stale ? "這頁的規定只查到" : "規定查到"} {CHECKED.replaceAll("-", "/")}。
          {stale ? "已經過了一陣子，出發前請先看官方連結。" : "安檢和航空公司現場說了算，出發前再看一次航空公司公告。"}
        </p>
      </div>
    </div>
  );
}

function FourRules() {
  return (
    <ul className="pb-four">
      {FOUR.map(([kind, label]) => (
        <li key={kind}>
          <RuleIcon kind={kind} />
          {label}
        </li>
      ))}
    </ul>
  );
}
