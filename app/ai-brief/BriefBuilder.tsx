"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, Check, Copy, PencilLine, Plus, RotateCcw, X } from "lucide-react";
import {
  CRITERIA_CHIPS,
  EXAMPLES,
  FOLLOW_UP,
  RED_FLOOR,
  RED_PRESETS,
  REPORT_FOOTER,
  REPORT_LINES,
  STORAGE_KEY,
  VAGUE_TO_CHECKABLE,
  buildBrief,
  emptyForm,
  findBlanks,
  findVague,
  goalHint,
  isBlank,
  parseSaved,
  type BriefForm,
  type Example,
} from "./brief";
import { TEMPLATE_LINK } from "./template-link";

type Props = { story: { href: string; title: string } | null };
type CopyState = "idle" | "done" | "fail";

const inputCls =
  "w-full min-w-0 rounded-xl border border-[#8C9A84]/45 bg-[#FFFEF9] px-4 py-2.5 text-base leading-relaxed text-[#2D3A31] placeholder:text-[#7D8A77] transition-colors hover:border-[#8C9A84] focus:border-[#C27B66]";
const btnDark =
  "inline-flex items-center justify-center gap-2 rounded-full bg-[#2D3A31] px-6 py-3 text-base font-medium text-[#F9F8F4] transition-colors hover:bg-[#9E4F39] disabled:cursor-not-allowed disabled:bg-[#2D3A31]/35";
const btnLight =
  "inline-flex items-center justify-center gap-2 rounded-full border border-[#2D3A31]/20 bg-white px-5 py-2.5 text-base font-medium text-[#2D3A31] transition-colors hover:border-[#C27B66] hover:text-link";
const BLANK_SPLIT = /(〔[^〔〕\n]*〕)/g;

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 有些 App 內建瀏覽器不給用，改走下面的舊方法
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

function Highlighted({ text }: { text: string }) {
  return (
    <>
      {text.split(BLANK_SPLIT).map((part, i) =>
        i % 2 ? (
          <mark key={i} className="rounded bg-[#F6E2C8] px-0.5 text-[#8F4531] font-semibold">
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function Step({
  n,
  title,
  badge,
  hint,
  children,
}: {
  n: number;
  title: string;
  badge?: string;
  hint: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <li className="rounded-3xl bg-white p-5 shadow-soft-sm sm:p-7">
      <div className="mb-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-heading text-2xl font-bold text-link" aria-hidden="true">
          {n}
        </span>
        <h2 className="font-heading text-xl font-bold text-[#2D3A31] sm:text-[1.375rem]">
          <span className="sr-only">第 {n} 格：</span>
          {title}
        </h2>
        {badge && (
          <span className="rounded-full bg-[#F7ECE6] px-2.5 py-0.5 text-sm font-medium text-[#8F4531]">{badge}</span>
        )}
      </div>
      <div className="mb-4 text-base leading-relaxed text-muted">{hint}</div>
      {children}
    </li>
  );
}

export default function BriefBuilder({ story }: Props) {
  const [form, setForm] = useState<BriefForm>(emptyForm);
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [followState, setFollowState] = useState<CopyState>("idle");
  const criteriaRefs = useRef<(HTMLInputElement | null)[]>([]);
  const focusRow = useRef<number | null>(null);

  // 讀回上次填到一半的內容（只存在這台裝置的瀏覽器）
  useEffect(() => {
    let saved = null;
    try {
      saved = parseSaved(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      saved = null;
    }
    /* eslint-disable react-hooks/set-state-in-effect -- 瀏覽器儲存只能在載入後讀 */
    if (saved) {
      setForm(saved.form);
      setEdited(saved.edited);
      setEditing(saved.editing && saved.edited !== "");
    }
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ form, editing, edited }));
    } catch {
      // 無痕模式等情況存不了，不影響使用
    }
  }, [form, editing, edited, loaded]);

  // 點了常用寫法之後，游標跳到要改的〔 〕
  useEffect(() => {
    const i = focusRow.current;
    if (i == null) return;
    focusRow.current = null;
    const el = criteriaRefs.current[i];
    if (!el) return;
    const m = /〔[^〔〕]*〕/.exec(el.value);
    if (!m) return;
    el.focus();
    el.setSelectionRange(m.index, m.index + m[0].length);
  }, [form.criteria]);

  const generated = useMemo(() => buildBrief(form), [form]);
  const finalText = editing ? edited : generated;
  const blanks = findBlanks(finalText);
  const goalMissing = !editing && form.goal.trim() === "";
  const goalTip = goalHint(form.goal);
  const canCopy = finalText.trim() !== "" && blanks.length === 0;
  const criteriaFilled = form.criteria.some((c) => c.trim());
  const contextFilled = form.why.trim() !== "" || form.where.trim() !== "";
  const redCount = RED_PRESETS.filter((p) => form.redPresets[p.id]).length + form.redCustom.filter((r) => r.trim()).length;

  function update(patch: Partial<BriefForm>) {
    setForm((f) => ({ ...f, ...patch }));
    setCopyState("idle");
  }

  function setRow(key: "criteria" | "redCustom", i: number, value: string) {
    const list = [...form[key]];
    list[i] = value;
    update({ [key]: list });
  }

  function removeRow(key: "criteria" | "redCustom", i: number) {
    const list = form[key].filter((_, j) => j !== i);
    update({ [key]: list.length ? list : [""] });
  }

  function addRow(key: "criteria" | "redCustom") {
    update({ [key]: [...form[key], ""] });
  }

  function addCriterion(text: string) {
    const list = [...form.criteria];
    let i = list.findIndex((c) => !c.trim());
    if (i === -1) {
      list.push(text);
      i = list.length - 1;
    } else {
      list[i] = text;
    }
    focusRow.current = i;
    update({ criteria: list });
  }

  function loadExample(ex: Example) {
    if ((!isBlank(form) || editing) && !window.confirm(`要用「${ex.label}」範例換掉你目前填的內容嗎？`)) return;
    setForm(structuredClone(ex.form));
    setEditing(false);
    setEdited("");
    setCopyState("idle");
  }

  function resetAll() {
    if (!window.confirm("要清空全部重填嗎？這台裝置上存的內容也會一起刪掉。")) return;
    setForm(emptyForm());
    setEditing(false);
    setEdited("");
    setCopyState("idle");
  }

  function startEditing() {
    setEdited(generated);
    setEditing(true);
    setCopyState("idle");
  }

  function stopEditing() {
    if (edited !== generated && !window.confirm("你在文字框裡改的字會不見，回到表單版本嗎？")) return;
    setEditing(false);
    setCopyState("idle");
  }

  async function copyBrief() {
    if (!canCopy) return;
    setCopyState((await copyText(finalText)) ? "done" : "fail");
  }

  async function copyFollowUp() {
    setFollowState((await copyText(FOLLOW_UP)) ? "done" : "fail");
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:gap-12">
      {/* ─── 表單 ─────────────────────────────── */}
      <div className="min-w-0">
        <div className="mb-6 rounded-3xl border border-[#8C9A84]/30 bg-[#FFFEF9] p-5 sm:p-6">
          <p className="mb-3 text-base text-text">
            <strong className="text-[#2D3A31]">第一次用？</strong>先點一個範例，看填好長什麼樣子，再改成你的事。
          </p>
          <div className="flex flex-wrap gap-2.5">
            {EXAMPLES.map((ex) => (
              <button key={ex.id} type="button" className="chip" onClick={() => loadExample(ex)}>
                範例：{ex.label}
              </button>
            ))}
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.9375rem] text-muted hover:text-link"
              onClick={resetAll}
            >
              <RotateCcw size={15} aria-hidden="true" />
              清空重填
            </button>
          </div>
          <p className="mt-3 text-sm text-muted">範例都是假設情境，示範寫法用。</p>
        </div>

        <ol className="space-y-6" aria-label="交辦單五格">
          <Step
            n={1}
            title="目標"
            badge="必填"
            hint={
              <p>
                一句話寫出要做出<strong className="text-[#2D3A31]">什麼成品</strong>。
                「整理一下筆記」只有動作；「整理成一頁月度摘要」，AI 才知道要交出什麼。
              </p>
            }
          >
            <label className="sr-only" htmlFor="brief-goal">
              目標
            </label>
            <textarea
              id="brief-goal"
              rows={2}
              className={`${inputCls} resize-y`}
              placeholder="例：把這個月的讀書筆記，整理成一頁月度摘要"
              value={form.goal}
              aria-describedby={goalTip ? "brief-goal-tip" : undefined}
              onChange={(e) => update({ goal: e.target.value })}
            />
            {goalTip && (
              <p id="brief-goal-tip" className="mt-1.5 text-sm leading-relaxed text-[#8F4531]">
                {goalTip}
              </p>
            )}
          </Step>

          <Step
            n={2}
            title="脈絡"
            hint={<p>為什麼要做、資料放在哪。AI 知道用途，才知道哪些細節重要。</p>}
          >
            <div className="space-y-4">
              <div>
                <label htmlFor="brief-why" className="mb-1.5 block text-base font-medium text-[#2D3A31]">
                  為什麼要做、給誰用
                </label>
                <textarea
                  id="brief-why"
                  rows={2}
                  className={`${inputCls} resize-y`}
                  placeholder="例：月底想回顧這個月讀了什麼，只有我自己看"
                  value={form.why}
                  onChange={(e) => update({ why: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="brief-where" className="mb-1.5 block text-base font-medium text-[#2D3A31]">
                  資料在哪裡
                </label>
                <textarea
                  id="brief-where"
                  rows={2}
                  className={`${inputCls} resize-y`}
                  placeholder="例：筆記在「讀書筆記／本月」資料夾，或貼上網址"
                  value={form.where}
                  aria-describedby="brief-where-tip"
                  onChange={(e) => update({ where: e.target.value })}
                />
                <p id="brief-where-tip" className="mt-1.5 text-sm leading-relaxed text-muted">
                  用網頁版或手機 App 聊天時，AI 打不開你電腦裡的檔案。這時把資料內容直接貼在交辦單下面一起送出。
                </p>
              </div>
            </div>
          </Step>

          <Step
            n={3}
            title="驗收標準"
            badge="最重要"
            hint={
              <p>
                寫「做到什麼算完成」。一條一行，每條都要<strong className="text-[#2D3A31]">能打勾</strong>：AI
                做完能自己檢查，你收到回報也能一條條核對。
              </p>
            }
          >
            <div className="mb-5 rounded-2xl bg-[#F3F2EC] p-4 sm:p-5">
              <p className="mb-2.5 text-base font-medium text-[#2D3A31]">把「感覺」換成能打勾的句子</p>
              <ul className="space-y-2.5 text-[0.9375rem] leading-relaxed">
                {VAGUE_TO_CHECKABLE.map((p) => (
                  <li key={p.vague} className="grid gap-x-3 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
                    <span className="text-muted line-through decoration-[#C27B66]/60">{p.vague}</span>
                    <span className="text-[#2D3A31]">
                      <ArrowRight size={14} className="mr-1 inline -translate-y-px text-link" aria-label="改成" />
                      {p.checkable}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              {form.criteria.map((c, i) => {
                const vague = findVague(c);
                const hasBlank = /〔[^〔〕]*〕/.test(c);
                const tipId = `crit-tip-${i}`;
                return (
                  <div key={i}>
                    <div className="flex items-center gap-2">
                      <span className="w-5 shrink-0 text-center text-muted" aria-hidden="true">
                        {i + 1}.
                      </span>
                      <input
                        ref={(el) => {
                          criteriaRefs.current[i] = el;
                        }}
                        type="text"
                        className={inputCls}
                        aria-label={`驗收標準第 ${i + 1} 條`}
                        aria-describedby={vague || hasBlank ? tipId : undefined}
                        placeholder={
                          i === 0
                            ? "例：輸出一個檔案，放在「讀書筆記／摘要」"
                            : i === 1
                              ? "例：每本書一段，最多 3 句話"
                              : i === 2
                                ? "例：沒有出現筆記裡沒寫過的內容"
                                : "再寫一條能打勾的條件"
                        }
                        value={c}
                        onChange={(e) => setRow("criteria", i, e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => removeRow("criteria", i)}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-[#F1ECE3] hover:text-link"
                        aria-label={`刪掉驗收標準第 ${i + 1} 條`}
                      >
                        <X size={18} aria-hidden="true" />
                      </button>
                    </div>
                    {(hasBlank || vague) && (
                      <p id={tipId} className="ml-7 mr-12 mt-1.5 text-sm leading-relaxed text-[#8F4531]">
                        {hasBlank
                          ? "把〔 〕裡的字換成你的內容。"
                          : `「${vague!.word}」AI 很難自己檢查，可以換成：${vague!.tip}。`}
                      </p>
                    )}
                  </div>
                );
              })}
              <button type="button" onClick={() => addRow("criteria")} className={`${btnLight} ml-7 !px-4 !py-2`}>
                <Plus size={16} aria-hidden="true" />
                再加一條
              </button>
            </div>

            <div className="mt-6">
              <p className="mb-2.5 text-base text-[#2D3A31]">
                不知道怎麼寫？點一下加入常用寫法，再改成你的數字：
              </p>
              <div className="flex flex-wrap gap-2">
                {CRITERIA_CHIPS.map((chip) => {
                  const added = form.criteria.some((c) => c.trim() === chip.text);
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      className="chip disabled:cursor-default"
                      aria-pressed={added}
                      disabled={added}
                      title={chip.text}
                      onClick={() => addCriterion(chip.text)}
                    >
                      {added ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                      {chip.label}
                      <span className="sr-only">：{chip.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </Step>

          <Step
            n={4}
            title="紅線"
            hint={<p>哪些事不准自己決定。常用的四條已經幫你勾好，不需要的取消勾選。</p>}
          >
            <fieldset>
              <legend className="sr-only">紅線選項</legend>
              <div className="space-y-2.5">
                {RED_PRESETS.map((p) => (
                  <label key={p.id} className="flex cursor-pointer items-start gap-3 rounded-xl px-1 py-1 hover:bg-[#F9F8F4]">
                    <input
                      type="checkbox"
                      className="mt-1.5 h-5 w-5 shrink-0 accent-[#2D3A31]"
                      checked={!!form.redPresets[p.id]}
                      onChange={(e) => update({ redPresets: { ...form.redPresets, [p.id]: e.target.checked } })}
                    />
                    <span className="text-base leading-relaxed text-text">{p.text}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="mb-2 mt-5 text-base font-medium text-[#2D3A31]">還有不准碰的？</p>
            <div className="space-y-3">
              {form.redCustom.map((r, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    type="text"
                    className={inputCls}
                    aria-label={`自己加的紅線第 ${i + 1} 條`}
                    placeholder="例：不要上傳或分享任何東西"
                    value={r}
                    onChange={(e) => setRow("redCustom", i, e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => removeRow("redCustom", i)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-[#F1ECE3] hover:text-link"
                    aria-label={`刪掉自己加的紅線第 ${i + 1} 條`}
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => addRow("redCustom")} className={`${btnLight} !px-4 !py-2`}>
                <Plus size={16} aria-hidden="true" />
                再加一條
              </button>
            </div>
            {redCount === 0 && (
              <p className="mt-3 text-sm leading-relaxed text-[#8F4531]">
                全部取消時，交辦單會保留最基本的一條：{RED_FLOOR}。
              </p>
            )}
          </Step>

          <Step
            n={5}
            title="回報格式"
            hint={<p>規定它做完怎麼跟你報告。照這五點回，你就能對著第 3 格逐條核對。</p>}
          >
            <div className="rounded-2xl bg-[#F3F2EC] p-4 text-base leading-relaxed text-text sm:p-5">
              <p>做完請用這五點回報：</p>
              <ul className="mt-1">
                {REPORT_LINES.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <p className="mt-1">{REPORT_FOOTER}</p>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="brief-report" className="mb-1.5 block text-base font-medium text-[#2D3A31]">
                  其他回報要求（選填）
                </label>
                <input
                  id="brief-report"
                  type="text"
                  className={inputCls}
                  placeholder="例：草稿全文直接貼在對話裡，不要只給檔案位置"
                  value={form.reportExtra}
                  onChange={(e) => update({ reportExtra: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="brief-deadline" className="mb-1.5 block text-base font-medium text-[#2D3A31]">
                  期限（選填）
                </label>
                <input
                  id="brief-deadline"
                  type="text"
                  className={inputCls}
                  placeholder="例：今天下午 5 點前"
                  value={form.deadline}
                  onChange={(e) => update({ deadline: e.target.value })}
                />
              </div>
            </div>
          </Step>
        </ol>

        <div className="sticky bottom-4 z-10 mt-6 flex justify-center lg:hidden">
          <a href="#brief" className={`${btnDark} shadow-soft-lg`}>
            填好了，看交辦單
            <ArrowDown size={16} aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* ─── 成品、驗收、範本預告 ──────────────────── */}
      {/* 電腦版：交辦單跟著捲動黏在右邊，填到最後幾格時，驗收和範本預告從下面接上來 */}
      <aside id="brief" className="flex min-w-0 scroll-mt-20 flex-col gap-6" aria-label="你的交辦單">
        <div className="lg:flex-1">
          <section className="rounded-3xl bg-white p-5 shadow-soft-md sm:p-6 lg:sticky lg:top-20" aria-labelledby="brief-title">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 id="brief-title" className="font-heading text-xl font-bold text-[#2D3A31] sm:text-[1.375rem]">
                你的交辦單
              </h2>
              <span className="text-sm text-muted">{editing ? "直接改文字中" : "跟著表單即時更新"}</span>
            </div>

            {!editing && (
              <ul className="mb-3 space-y-1 text-sm leading-relaxed text-muted">
                {!contextFilled && <li>・第 2 格沒填：交辦單會請 AI 需要資料時先問你。</li>}
                {!criteriaFilled && <li>・第 3 格沒填：交辦單會請 AI 先列 3 條驗收標準給你確認。這格最重要，建議自己寫。</li>}
              </ul>
            )}
            {editing && (
              <p className="mb-3 rounded-xl bg-[#F7ECE6] px-3 py-2 text-sm leading-relaxed text-[#8F4531]">
                你正在直接改文字。表單上的修改不會再套進來。
              </p>
            )}

            {editing ? (
              <textarea
                aria-label="交辦單全文，可以直接修改"
                className="min-h-[24rem] w-full resize-y rounded-2xl lg:h-[calc(100vh-23rem)] lg:min-h-[12rem] border border-[#8C9A84]/45 bg-[#FFFEF9] p-4 text-[0.96875rem] leading-[1.75] text-[#2D3A31] focus:border-[#C27B66]"
                value={edited}
                onChange={(e) => {
                  setEdited(e.target.value);
                  setCopyState("idle");
                }}
              />
            ) : (
              <pre
                className="whitespace-pre-wrap break-words rounded-2xl lg:max-h-[calc(100vh-23rem)] lg:min-h-[12rem] lg:overflow-y-auto border border-[#8C9A84]/25 bg-[#FFFEF9] p-4 font-sans text-[0.96875rem] leading-[1.75] text-[#2D3A31]"
                aria-live="off"
              >
                <Highlighted text={finalText} />
              </pre>
            )}

            {(goalMissing || blanks.length > 0) && (
              <p className="mt-3 text-sm font-medium leading-relaxed text-[#8F4531]">
                {goalMissing
                  ? "先填第 1 格「目標」，才能複製。"
                  : `還有 ${blanks.length} 處〔 〕要換成你的內容（標色的地方），換好才能複製。`}
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" className={btnDark} disabled={!canCopy} onClick={copyBrief}>
                {copyState === "done" ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                {copyState === "done" ? "已複製" : "複製交辦單"}
              </button>
              {editing ? (
                <button type="button" className={btnLight} onClick={stopEditing}>
                  <RotateCcw size={16} aria-hidden="true" />
                  回到表單版本
                </button>
              ) : (
                <button type="button" className={btnLight} onClick={startEditing}>
                  <PencilLine size={16} aria-hidden="true" />
                  直接改文字
                </button>
              )}
            </div>
            <p role="status" className="mt-3 min-h-[1.5rem] text-sm leading-relaxed text-text">
              {copyState === "done" && "已複製。貼到 ChatGPT、Claude 或 Gemini 的對話框，送出就好。"}
              {copyState === "fail" && "這個瀏覽器不讓網頁直接複製。請按「直接改文字」，在文字框裡全選後手動複製。"}
            </p>
          </section>
        </div>

        <section className="rounded-3xl bg-white p-5 shadow-soft-sm sm:p-6" aria-labelledby="check-title">
          <h2 id="check-title" className="mb-3 font-heading text-lg font-bold text-[#2D3A31] sm:text-xl">
            AI 說做完了，怎麼驗收？
          </h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-base leading-relaxed text-text marker:text-link">
            <li>對著第 3 格，一條條看它貼的檢查結果。</li>
            <li>自己打開成品看一次：檔案在不在、網址打不打得開、內容前幾句對不對。</li>
            <li>哪一條沒附證據，就把這句貼回去：</li>
          </ol>
          <blockquote className="mt-3 rounded-r-xl border-l-4 border-[#8C9A84] bg-[#F1F1EA] px-4 py-3 text-[0.96875rem] leading-relaxed text-[#2D3A31]">
            {FOLLOW_UP}
          </blockquote>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className={`${btnLight} !px-4 !py-2`} onClick={copyFollowUp}>
              {followState === "done" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {followState === "done" ? "已複製這句" : "複製這句"}
            </button>
            <span role="status" className="text-sm text-muted">
              {followState === "fail" && "沒辦法自動複製，請長按上面那句手動複製。"}
            </span>
          </div>
        </section>

        <section className="rounded-3xl border border-[#C27B66]/30 bg-[#F7ECE6]/60 p-5 sm:p-6" aria-labelledby="teaser-title">
          <span className="mb-2 block text-sm font-medium tracking-[0.2em] text-[#8F4531]">範本預告</span>
          <h2 id="teaser-title" className="mb-3 font-heading text-lg font-bold text-[#2D3A31] sm:text-xl">
            如果你常為同一件事糾正 AI
          </h2>
          <div className="space-y-3 text-base leading-relaxed text-text">
            <p>
              這張交辦單管的是「這一次」。同一句話講到第三次，就該寫成長期規則。《AI 員工交辦範本》接著處理這三件事：
            </p>
            <ul className="space-y-2.5">
              <li>
                <strong className="text-[#2D3A31]">長期規則</strong>：16 條規則檔起手範例。放進 AI 工具的規則檔，它每次開工會先讀，不用每張單都重講。
              </li>
              <li>
                <strong className="text-[#2D3A31]">十種常見翻車</strong>：像是說做完了、打開一看沒有，或規則越寫越多互相打架。每種都寫了為什麼會發生、怎麼預防，最後附一句可以直接貼給 AI 的規則。
              </li>
              <li>
                <strong className="text-[#2D3A31]">每週 5 分鐘健檢</strong>：7 個勾選項，抽查 AI 的回報有沒有附證據、規則有沒有打架、有沒有沒經過你點頭的對外動作。
              </li>
            </ul>
            <p className="text-[0.9375rem] text-muted">範本裡的規則長這樣，這句現在就能先拿去用：</p>
            <blockquote className="rounded-r-xl border-l-4 border-[#C27B66] bg-white/70 px-4 py-3 text-[0.96875rem] text-[#2D3A31]">
              回報完成時，必須貼出實物證據：成品的網址或檔案路徑，加內容前幾句。沒有證據就寫「未驗證」，不准寫「完成」。
            </blockquote>
            {TEMPLATE_LINK.url ? (
              <div className="pt-1">
                <a
                  href={TEMPLATE_LINK.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${btnDark} w-full sm:w-auto`}
                >
                  看《AI 員工交辦範本》
                  <ArrowRight size={16} aria-hidden="true" />
                </a>
                {TEMPLATE_LINK.note && <p className="mt-2 text-sm text-muted">{TEMPLATE_LINK.note}</p>}
              </div>
            ) : (
              <p className="text-[0.9375rem]">
                範本目前還沒公開。
                {story && (
                  <>
                    想先看我怎麼帶 AI 團隊，可以讀這篇
                    <Link href={story.href} className="text-link underline underline-offset-4 hover:decoration-2">
                      〈{story.title}〉
                    </Link>
                    。
                  </>
                )}
              </p>
            )}
          </div>
        </section>
      </aside>
    </div>
  );
}

