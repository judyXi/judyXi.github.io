"use client";

import { useLayoutEffect, useMemo, useState } from "react";
import { ArrowDownUp, ArrowRight, Play, RotateCcw, Trash2 } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import { Cat, Turntable } from "./Art";
import { GAMES } from "./games/Games";
import type { View } from "./LuckyDraw";
import { KeyList, Winners } from "./Panels";
import { activeWins, createParty, heldOut, restart, totalSeats } from "./party";
import { dropRows, flipLines, parsePrizes, parseRoster, setLineTag, splitCopies, type Group, type Roster } from "./roster";
import { blankSetup, partyStore, setupStore, useParty, useSafe, useSetup, type Setup } from "./store";

const SAMPLE = {
  title: "範例尾牙",
  roster: "王小明\t業務部\n陳怡君\t業務部\n陳怡君\t會計部\n林志豪\t倉管\n張雅婷\t設計\n李建宏\t工程\n黃淑芬\t會計部\n吳俊傑\t工程\n劉美玲\t客服\n蔡宗翰\t業務部\n許佩珊\t設計\n楊家豪\t倉管\n歐陽靖\t工程\nAmy Lin\t客服\n鄭文彬\t業務部\n謝欣怡\t客服",
  prizes: "三獎 超市禮券 1000 元 ×5\n二獎 氣炸鍋 ×2\n頭獎 雙人來回機票",
};
const set = (next: Partial<Setup>) => setupStore.update((s) => ({ ...s, ...next }));

const card = "rounded-3xl border border-[#8C9A84]/30 bg-[#FFFEF9] p-4 sm:p-6";
const area = "mt-2 block w-full resize-y rounded-2xl border-2 border-[#C5CEBF] bg-white px-4 py-3 text-[1.0625rem] leading-[1.7] text-[#2D3A31] placeholder:text-[#74826E] focus:border-[#D7263D] focus:outline-none";
const small = "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#8C9A84]/60 bg-white px-4 text-[0.9375rem] font-medium text-[#2D3A31] transition-colors hover:border-[#D7263D] hover:text-[#A3142B]";
const red = "inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#C41E35] px-8 text-lg font-bold text-white transition-colors hover:bg-[#8F1226] disabled:cursor-not-allowed disabled:bg-[#D5CFC3] disabled:text-[#5C5A52]";

export default function Home({ onGo }: { onGo: (v: View) => void }) {
  const setup = useSetup() ?? null;
  const party = useParty();
  const safe = useSafe();
  const s = setup ?? blankSetup();
  const roster = useMemo(() => parseRoster(s.roster, { nameCol: s.nameCol, tagCol: s.tagCol }), [s.roster, s.nameCol, s.tagCol]);
  const prizes = useMemo(() => parsePrizes(s.prizes), [s.prizes]);
  const seats = prizes.reduce((n, z) => n + z.seats, 0);
  const maybe = prizes.filter((z) => z.maybe);
  const ready = roster.people.length > 0 && prizes.length > 0;

  // 網路慢的時候，頁面的程式還沒到，字已經可以貼了。程式一到就把貼好的收進來，不然會說「還差名單」
  useLayoutEffect(() => {
    const now = setupStore.get();
    const typed = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null)?.value ?? "";
    const [r, p, t] = [typed("ld-roster"), typed("ld-prizes"), typed("ld-title")];
    if (!now.roster && r.trim()) set({ roster: r });
    if (!now.prizes && p.trim()) set({ prizes: p });
    if (!now.title && t.trim()) set({ title: t });
  }, []);

  function start() {
    if (!ready) return;
    partyStore.update(() => createParty(s.title, roster.people, prizes));
    onGo("draw");
  }
  function demo() {
    partyStore.update(() => createParty(SAMPLE.title, parseRoster(SAMPLE.roster).people, parsePrizes(SAMPLE.prizes)));
    onGo("draw");
  }

  return (
    <div className="pb-16">
      <section className="ld-hero">
        <div className="ld-hero-art" aria-hidden="true">
          <Turntable />
          <p>
            <b>陳</b>
            <b>怡</b>
            <b data-back="" />
            <Cat />
          </p>
        </div>
        <div className="ld-hero-text">
          <AllToolsLink className="py-1 text-[#FFF6E3]" />
          <h1>尾牙轉桌抽獎</h1>
          <p>
            <span>貼上名單和獎項，</span>
            <span>接上投影就能抽。</span>
            <span>沒有大螢幕，</span>
            <span>一支手機也行。</span>
          </p>
          <div>
            {party ? (
              <button type="button" onClick={() => onGo("draw")}>
                <Play size={20} aria-hidden="true" />
                回到「{(party.title || "尾牙抽獎").slice(0, 12)}」
              </button>
            ) : (
              <>
                <a href="#ld-setup">貼名單</a>
                <button type="button" onClick={demo} disabled={!setup}>
                  <Play size={20} aria-hidden="true" />
                  先看範例怎麼抽
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 sm:px-8">
        {!safe && <p className="mt-5 rounded-2xl bg-[#F9D9D4] px-5 py-3 font-medium text-[#7A1020]">這個瀏覽器存不了資料，重新整理就會不見。正式主持請換 Chrome、Edge 或 Safari，不要用無痕模式。</p>}

        {party ? (
          <Running onGo={onGo} />
        ) : (
          <section id="ld-setup" className="scroll-mt-20 pt-6 sm:pt-10" aria-label="準備抽獎">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
              <div className={card}>
                <h2 className="text-xl font-bold">
                  <label htmlFor="ld-roster">1. 貼上名單</label>
                </h2>
                <p className="mt-0.5 text-[0.9375rem] text-muted">一行一個人。Excel、LINE 接龍都能直接貼。</p>
                <textarea
                  id="ld-roster"
                  className={area}
                  rows={8}
                  value={s.roster}
                  onChange={(e) => set({ roster: e.target.value, ...(e.target.value.trim() ? {} : { nameCol: null, tagCol: null }) })}
                  placeholder={"王小明\n陳怡君　業務部\n陳怡君　會計部"}
                  spellCheck={false}
                  autoCapitalize="off"
                />
                <Check s={s} r={roster} />
              </div>
              <div className={card}>
                <h2 className="text-xl font-bold">
                  <label htmlFor="ld-prizes">2. 貼上獎項</label>
                </h2>
                <p className="mt-0.5 text-[0.9375rem] text-muted">一行一個獎，照順序寫。三位就寫 ×3 或 3 名。</p>
                <textarea id="ld-prizes" className={area} rows={8} value={s.prizes} onChange={(e) => set({ prizes: e.target.value })} placeholder={"三獎 禮券 1000 元 ×5\n二獎 氣炸鍋 ×2\n頭獎 機票"} spellCheck={false} />
                {prizes.length > 0 && (
                  <div className="mt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold">
                        {prizes.length} 個獎，共 {seats} 個名額
                      </p>
                      {prizes.length > 1 && (
                        <button type="button" className={small} onClick={() => set({ prizes: flipLines(s.prizes) })}>
                          <ArrowDownUp size={16} aria-hidden="true" />
                          順序倒過來
                        </button>
                      )}
                    </div>
                    <ol className="ld-preview">
                      {prizes.map((z, i) => (
                        <li key={i}>
                          <span>{z.name}</span>
                          <b>{z.seats} 位</b>
                        </li>
                      ))}
                    </ol>
                    {maybe.length > 0 && (
                      <div className="ld-flag">
                        {maybe.slice(0, 3).map((z) => (
                          <p key={z.line}>
                            「{z.name.slice(0, 24)}」先算 1 位。要抽 {z.maybe} 位，後面改成 ×{z.maybe}。
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className={`${card} mt-4 md:mt-6`}>
              <h2 className="text-xl font-bold">3. 上台</h2>
              <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end">
                <label className="flex-1 text-[0.9375rem] text-muted">
                  大螢幕上的標題，不填也行
                  <input id="ld-title" className={`${area} mt-1`} value={s.title} maxLength={40} onChange={(e) => set({ title: e.target.value })} placeholder="2027 尾牙" autoComplete="off" />
                </label>
                <button type="button" onClick={start} disabled={!ready} className={red}>
                  開始抽獎
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              </div>
              <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted" aria-live="polite">
                {!ready
                  ? `還差${[!roster.people.length && "名單", !prizes.length && "獎項"].filter(Boolean).join("和")}。`
                  : seats > roster.people.length
                    ? `注意：${seats} 個名額，只有 ${roster.people.length} 個人。每人最多中一次，會有 ${seats - roster.people.length} 個名額抽不出去。`
                    : `${roster.people.length} 個人抽 ${seats} 個名額，每人最多中一次。開始之後還是能補人、加碼。`}
              </p>
            </div>
            <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted">名單只存在這台裝置的瀏覽器裡，不會上傳，用完可以一鍵清掉。這一頁看得到你貼的所有內容，投影前先按「開始抽獎」，台上只會出現名字。</p>
          </section>
        )}

        <section className="mt-12" aria-labelledby="ld-games">
          <h2 id="ld-games" className="font-heading text-2xl font-bold sm:text-3xl">
            上菜的空檔，坐著玩
          </h2>
          <p className="mt-1 text-base text-text sm:text-lg">不用上台、不用排練，也不用名單。玩到一半切回去抽獎，兩邊的進度都還在。</p>
          <ul className="ld-games">
            {GAMES.map((g) => (
              <li key={g.id}>
                <button type="button" onClick={() => onGo(g.id)} data-game={g.id}>
                  <span className="ld-games-pic" aria-hidden="true">
                    {g.pic}
                  </span>
                  <b>{g.name}</b>
                  <span>{g.rule}</span>
                  <i>
                    {g.use}
                    <ArrowRight size={18} aria-hidden="true" />
                  </i>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-12" aria-label="說明">
          <div>
            <h2 className="font-heading text-2xl font-bold">怎麼抽的？</h2>
            <div className="mt-2 space-y-3 text-base leading-[1.85] text-text">
              <p>按下「開始抽」的那一刻，電腦就從待抽的人裡隨機挑一位，每個人的機會一樣大。已經中獎的、主持人設成不抽的，都不在裡面。</p>
              <p>挑好馬上存起來。後面的轉桌、鼓聲、翻牌只是讓大家緊張一下，早一點按停、晚一點按停，結果都一樣。中途重新整理，得主也不會換人。</p>
              <p>取消得主的時候，會問你要不要把他放回抽獎池，得獎名單裡也看得到。</p>
              <p className="rounded-2xl bg-[#F7ECE6] px-4 py-3">這是尾牙、春酒這類活動用的小工具，沒有公證，也不能當作法律上的抽獎證明。金額大的獎，請找人在旁邊一起看。</p>
              <p className="text-[0.9375rem] text-muted [overflow-wrap:anywhere]">隨機數字來自瀏覽器內建的 crypto.getRandomValues。</p>
            </div>
          </div>
          <div>
            <h2 className="font-heading text-2xl font-bold">當天怎麼用？</h2>
            <ol className="ld-steps">
              <li>先在餐廳，用要接投影的那台電腦打開這一頁，貼好名單。開過一次，之後沒網路也能抽。</li>
              <li>接上投影，按「開始抽獎」，再按 F 變成全螢幕。滑鼠放著不動，按鈕會自己收起來。</li>
              <li>按空白鍵開始。簡報筆的下一頁也可以，主持人不用守在電腦旁邊。</li>
              <li>只有手機的話，直接用手機開，轉橫名字更大，舉起來給大家看。</li>
            </ol>
            <details className="mt-3">
              <summary className="min-h-11 cursor-pointer py-2 font-bold text-link">看全部的鍵盤按法</summary>
              <KeyList />
            </details>
          </div>
        </section>
      </div>
    </div>
  );
}

/** 貼上之後，馬上告訴主持人讀到什麼、哪裡要看一眼 */
function Check({ s, r }: { s: Setup; r: Roster }) {
  if (!r.people.length) return s.roster.trim() ? <p className="mt-3 text-[#A3142B]">還沒讀到名字。</p> : null;
  const wide = r.columns.length > 1;
  const did = [r.header && (r.headRows > 1 ? `前 ${r.headRows} 列是標題，沒算進去` : "第一列是標題，沒算進去"), r.numbered && "前面的編號拿掉了", r.blank > 0 && `跳過 ${r.blank} 個空行`].filter(Boolean).join("，");
  const seen = r.people.slice(0, 40);
  return (
    <div className="ld-check" aria-live="polite">
      <p>
        <b>讀到 {r.people.length} 個人</b>
        {did && <span>（{did}）</span>}
      </p>
      {r.tooMany > 0 && <p className="ld-flag">一場最多 3000 人，後面 {r.tooMany} 位沒讀進來。</p>}
      {wide && (
        <div className="ld-cols">
          <label>
            名字在哪一欄
            <select value={r.nameCol} onChange={(e) => set({ nameCol: Number(e.target.value), tagCol: null })}>
              {r.columns.filter((c) => !c.hidden).map((c) => (
                <option key={c.index} value={c.index}>
                  {c.label}（{c.sample.slice(0, 8)}）
                </option>
              ))}
            </select>
          </label>
          <label>
            台上名字旁邊加註
            <select value={s.tagCol ?? ""} onChange={(e) => set({ tagCol: e.target.value === "" ? null : Number(e.target.value) })}>
              <option value="">同名的人才加</option>
              {r.columns.filter((c) => !c.hidden && c.index !== r.nameCol).map((c) => (
                <option key={c.index} value={c.index}>
                  {c.label}（{c.sample.slice(0, 8)}）
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {r.hidden && <p className="ld-flag">有電話、信箱或身分證字號這類資料，已經擋下來，不會出現在台上。</p>}
      {r.merged.slice(0, 5).map((g) => (
        <Merged key={g.name + g.rows[0].at} g={g} text={s.roster} />
      ))}
      {r.merged.length > 5 && <p className="ld-flag">另外還有 {r.merged.length - 5} 組重複的，也都各算一個人。</p>}
      {r.sameName.length > 0 && (
        <div className="ld-flag">
          <p>
            <b>有同名的人</b>，台上會這樣分：
          </p>
          {r.sameName.slice(0, 6).map((g) => (
            <SameName key={g.name + g.rows[0].at} g={g} text={s.roster} />
          ))}
        </div>
      )}
      {r.odd.length > 0 && (
        <div className="ld-flag">
          <p>這幾筆看起來不像名字：</p>
          <ul>
            {r.odd.slice(0, 5).map((o) => (
              <li key={o.at}>
                第 {o.line} 列「{o.text.slice(0, 20)}」
              </li>
            ))}
          </ul>
          <button type="button" className={small} onClick={() => set({ roster: dropRows(s.roster, r.odd.map((o) => o.at)) })}>
            <Trash2 size={16} aria-hidden="true" />
            拿掉這 {r.odd.length} 筆
          </button>
        </div>
      )}
      <p className="ld-names">
        {seen.map((p) => (
          <span key={p.key}>
            {p.name.slice(0, 16)}
            {p.tag && <small>{p.tag.slice(0, 12)}</small>}
          </span>
        ))}
        {r.people.length > seen.length && <i>…還有 {r.people.length - seen.length} 位</i>}
      </p>
    </div>
  );
}
function Merged({ g, text }: { g: Group; text: string }) {
  return (
    <div className="ld-flag">
      <p>
        <b>「{g.name.slice(0, 16)}」寫了 {g.rows.length} 次</b>{new Set(g.rows.map((x) => x.line)).size > 1 && `（第 ${g.rows.map((x) => x.line).join("、")} 列）`}，先當成同一個人，只有一次機會。
      </p>
      <button type="button" className={small} onClick={() => set({ roster: splitCopies(text, g.rows.map((x) => x.at)) })}>
        不是，他們同名不同人
      </button>
    </div>
  );
}
function SameName({ g, text }: { g: Group; text: string }) {
  // 自己補上的「第 1 位」這種，讓主持人直接改成部門或桌次
  const own = g.rows.some((x) => /(^|・)(第 \d+ 位|名單第 \d+ [列位])$/.test(x.tag));
  return (
    <div className="ld-same">
      <b>{g.name.slice(0, 16)}</b>
      {g.rows.map((x) =>
        own ? (
          <input key={x.at} defaultValue={x.tag} aria-label={`第 ${x.line} 列的${g.name}，用什麼分辨`} maxLength={20} enterKeyHint="done" onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()} onBlur={(e) => e.target.value.trim() && e.target.value !== x.tag && set({ roster: setLineTag(text, x.at, e.target.value, x.tag) })} />
        ) : (
          <span key={x.at}>{x.tag}</span>
        ),
      )}
      {own && <small>可以改成部門或桌次</small>}
    </div>
  );
}

/** 有一場進行中：名單先鎖起來，免得改錯字變成多一個人 */
function Running({ onGo }: { onGo: (v: View) => void }) {
  const party = useParty();
  const [ask, setAsk] = useState<"" | "again" | "wipe">("");
  const [list, setList] = useState(false);
  if (!party) return null;
  const sample = party.title === SAMPLE.title;
  const held = heldOut(party).length;
  function again() {
    partyStore.update((p) => (p ? restart(p) : p));
    setAsk("");
    onGo("draw");
  }
  return (
    <section className={`${card} mt-6 sm:mt-10`} aria-labelledby="ld-running">
      <h2 id="ld-running" className="text-xl font-bold">
        「{party.title || "尾牙抽獎"}」進行到一半
      </h2>
      <p className="mt-1 text-text">
        {party.people.length} 個人，{party.prizes.length} 個獎，已經抽出 {activeWins(party).length}／{totalSeats(party)} 個名額。要補人、加碼、改獎項，回到台上按下面的按鈕就行。
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className={red} onClick={() => onGo("draw")}>
          繼續主持
          <ArrowRight size={20} aria-hidden="true" />
        </button>
        <button type="button" className={small} onClick={() => setList(true)}>
          得獎名單
        </button>
      </div>
      <div className="mt-5 border-t border-[#8C9A84]/30 pt-4">
        {ask === "" ? (
          <div className="flex flex-wrap gap-2">
            {!sample && (
              <button type="button" className={small} onClick={() => setAsk("again")}>
                <RotateCcw size={16} aria-hidden="true" />
                同一份名單，從頭抽
              </button>
            )}
            <button type="button" className={small} onClick={() => (sample ? partyStore.update(() => null) : setAsk("wipe"))}>
              {sample ? <ArrowRight size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
              {sample ? "範例看完了，貼我的名單" : "結束這場"}
            </button>
          </div>
        ) : (
          <div role="alertdialog" aria-label="再確認一次">
            <p className="font-bold">{ask === "again" ? `會清掉已經抽出的 ${activeWins(party).length} 位得主，人和獎項留著。${held ? `你設成不抽的 ${held} 位，還是不抽。` : ""}` : "會清掉得獎紀錄。需要的話，先到「得獎名單」複製一份。"}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ask === "again" ? (
                <button type="button" className={small} onClick={again}>
                  清掉得主，從頭抽
                </button>
              ) : (
                <>
                  <button type="button" className={small} onClick={() => partyStore.update(() => null)}>
                    結束，名單留著下次用
                  </button>
                  <button
                    type="button"
                    className={small}
                    onClick={() => {
                      partyStore.update(() => null);
                      setupStore.update(blankSetup);
                    }}
                  >
                    連名單一起清掉
                  </button>
                </>
              )}
              <button type="button" className={small} onClick={() => setAsk("")}>
                先不要
              </button>
            </div>
          </div>
        )}
      </div>
      {list && <Winners party={party} onClose={() => setList(false)} />}
    </section>
  );
}
