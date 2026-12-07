import fs from "fs";
import path from "path";
import matter from "gray-matter";

// 資料由 scripts/publish-bradbury.mjs（發布）或 sync-bradbury.mjs（本機整理）產生
// *.preview.md 只在本機，.gitignore 排除
const DIR = path.join(process.cwd(), "content", "bradbury");

export const GOAL = 1000;
export const KINDS = [
  { key: "story", label: "短篇" },
  { key: "essay", label: "散文" },
  { key: "poem", label: "詩" },
] as const;
export type Kind = (typeof KINDS)[number]["key"];

export interface Piece {
  author: string;
  title: string;
  url: string;
  read: boolean;
}

export interface Entry {
  date: string;
  preview: boolean;
  day: number;
  title: string;
  pieces: Partial<Record<Kind, Piece>>;
  notes: Record<Kind, string>;
  summary: string;
  tags: string[];
}

// 新到舊。preview 的日子只有 BRADBURY_PREVIEW=1 時才出現。
export function getEntries(): Entry[] {
  if (!fs.existsSync(DIR)) return [];
  return fs
    .readdirSync(DIR)
    .filter((f) => /^\d{4}-\d{2}-\d{2}(\.preview)?\.md$/.test(f))
    .map((f) => matter(fs.readFileSync(path.join(DIR, f), "utf-8")).data as Entry)
    .filter((e) => !e.preview || process.env.BRADBURY_PREVIEW === "1")
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function hasNotes(e: Entry): boolean {
  return Boolean(e.summary || KINDS.some(({ key }) => e.notes[key]));
}

export function entryTitle(e: Entry): string {
  if (e.title) return e.title;
  return hasNotes(e) ? `第 ${e.day} 天` : `第 ${e.day} 天（還沒寫心得）`;
}

export function getStats(entries: Entry[]) {
  const count = (k: Kind) => entries.filter((e) => e.pieces[k]?.read).length;
  return {
    days: entries.filter((e) => KINDS.every(({ key }) => e.pieces[key]?.read)).length,
    counts: KINDS.map(({ key, label }) => ({ label, count: count(key) })),
  };
}
