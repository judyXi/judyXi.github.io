// 一局裡面什麼時候該出聲。這裡只管「現在發生了什麼」，真正放聲音的是 sound/connect.ts。
import { FINAL_MS, heatOf, gradeOf, type Game } from "./game";

/**
 * press＝講了一句、good＝漂亮、block＝擋下連問的一句、cat＝放貓、bad＝踩雷或沒接到、gift＝拿到紅包、break＝連擊斷了、
 * siege＝圍攻開始、clear＝圍攻全擋下來、bell＝門鈴響、sent＝把外送員全擋下來、door＝下桌前連問開始、
 * brace＝最後十秒的前一秒、final＝畫面縮緊的那一刻、beat＝最後十秒每秒一下心跳、beat-last＝最後三秒、end＝這一局結束
 */
export type Cue =
  | "press" | "cat" | "good" | "block" | "bad" | "gift" | "break" | "siege" | "clear" | "bell" | "sent" | "door"
  | "brace" | "final" | "beat" | "beat-last" | "end";
export const CUE_EVENT = "relatives:cue";
/**
 * heat 是現在有多緊張（0 到 3），配樂照這個換；沒在玩的時候是 null。final＝到了最後十秒，secs＝剩幾秒。
 * streak＝這次連問到現在連擋幾句，叮聲照這個升高；endless＝句數沒有上限的那種連問
 */
export type CueDetail = { cues: Cue[]; heat: 0 | 1 | 2 | 3 | null; final: boolean; secs: number; streak: number; endless: boolean };

const BEAT_FROM = FINAL_MS / 1000;
const BEAT_LAST = 3;
/** 連擊斷在這麼多下以上，才值得有聲音 */
export const BREAK_FROM = 3;

/** 前後兩個狀態比一比，看這一瞬間要出哪些聲音 */
export function cuesOf(old: Game | null, g: Game): Cue[] {
  if (!old || old.run !== g.run) return [];
  const out: Cue[] = [];
  const marks = g.rush && old.rush?.kind === g.rush.kind ? g.rush.marks.length - old.rush.marks.length : 0;
  if (marks > 0) out.push("press", g.rush!.marks[g.rush!.marks.length - 1] ? "block" : "bad");
  if (g.log.length > old.log.length) {
    const grade = gradeOf(g.log[g.log.length - 1]);
    if (grade !== "silent") out.push("press");
    if (grade === "cat") out.push("cat");
    if (grade === "win" || grade === "cat") out.push("good");
    if (grade === "flop" || grade === "silent") out.push("bad");
  }
  if (g.gifts > old.gifts) out.push("gift");
  if (g.chain === 0 && old.chain >= BREAK_FROM) out.push("break");
  if (g.phase !== old.phase) {
    if (g.phase === "rush-in") out.push(g.rush!.kind);
    if (g.phase === "rush-out") {
      const done = g[g.rush!.kind as "siege" | "bell"]!;
      if (done.hits === done.total) out.push(g.rush!.kind === "siege" ? "clear" : "sent");
    }
    if (g.phase === "over") out.push("end");
  }
  const secs = Math.ceil(g.left / 1000);
  const was = Math.ceil(old.left / 1000);
  if (g.end === null && secs !== was) {
    if (secs === BEAT_FROM + 1) out.push("brace");
    if (secs <= BEAT_FROM && was > BEAT_FROM) out.push("final");
    if (secs > 0 && secs <= BEAT_FROM) out.push(secs <= BEAT_LAST ? "beat-last" : "beat");
  }
  return out;
}

/** 這次連問，到現在為止連續擋下幾句 */
export function streakOf(g: Game): number {
  const marks = g.rush?.marks ?? [];
  return marks.length - 1 - marks.lastIndexOf(false);
}

export function announce(old: Game | null, g: Game | null) {
  const heat = g && g.end === null ? heatOf(g) : null;
  const before = old && old.end === null ? heatOf(old) : null;
  const cues = g ? cuesOf(old, g) : [];
  if (!cues.length && heat === before) return;
  window.dispatchEvent(new CustomEvent<CueDetail>(CUE_EVENT, { detail: { cues, heat, final: !!g && g.left <= FINAL_MS, secs: g ? Math.ceil(g.left / 1000) : 0, streak: g ? streakOf(g) : 0, endless: g?.rush?.kind === "door" } }));
}
