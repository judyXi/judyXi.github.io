"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Copy, Download, Minus, Plus, Trash2 } from "lucide-react";
import { clip } from "./Fit";
import Sheet from "./Sheet";
import { copyText, saveFile } from "./device";
import {
  activeWins, addPeople, addPrizes, canRestore, cancelWin, changeSeats, movePrize, nameTag, openSeats, personOf, pool, prizeOf, removePrize, renamePerson, renamePrize, restoreWin, selectPrize, setOut, stateText, winOf, winnersCsv, winnersText,
  type Party, type Win,
} from "./party";
import { MAX_SEATS, parsePrizes, parseRoster, tidy } from "./roster";
import { sound, useSound } from "./sound";
import { partyStore, setupStore, useSetup, type Pace } from "./store";
import { PAGE_URL } from "./page-info";

export type PanelName = "bonus" | "prizes" | "winners" | "people" | "cancel" | "help";
const act = (fn: (p: Party) => Party) => partyStore.update((p) => (p ? fn(p) : p));

// ── 取消得主 ───────────────────────────────────────────
const CALLS = ["第一聲", "第二聲", "第三聲"];
export function Cancel({ party, ids, onClose, onDone }: { party: Party; ids: string[]; onClose: () => void; onDone: (note: string) => void }) {
  const wins = ids.map((id) => party.wins.find((w) => w.id === id)!).filter((w) => w.state === "won");
  const [pick, setPick] = useState(wins.length === 1 ? wins[0].id : "");
  const [calls, setCalls] = useState(0);
  const win = wins.find((w) => w.id === pick);
  const who = win && personOf(party, win.personId);

  function go(how: "back" | "gone") {
    if (!win || !who) return;
    const now = act((p) => cancelWin(p, win.id, how));
    const left = now ? pool(now).length : 0;
    onDone(how === "back" ? `${clip(nameTag(who), 20)} 已經放回抽獎池，待抽 ${left} 人。名額空出來了。` : `${clip(nameTag(who), 20)} 不再抽，沒有放回抽獎池，待抽 ${left} 人。名額空出來了。`);
  }
  return (
    <Sheet title={who ? `取消「${nameTag(who)}」？` : "要取消哪一位？"} onClose={onClose} narrow>
      {!win || !who ? (
        <ul className="ld-pick">
          {wins.map((w) => (
            <li key={w.id}>
              <button type="button" onClick={() => setPick(w.id)}>
                {nameTag(personOf(party, w.personId)!)}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div className="ld-calls">
            <button
              type="button"
              disabled={calls >= 3}
              onClick={() => {
                setCalls(calls + 1);
                sound.start();
                sound.hit();
              }}
            >
              {calls >= 3 ? "三聲都喊完了" : calls === 0 ? "先喊三聲找人" : `再喊${CALLS[calls]}`}
            </button>
            <p aria-live="polite">{calls === 0 ? "全場一起幫忙找，喊完再決定。" : `${CALLS[calls - 1]}：${who.name}！`}</p>
          </div>
          <div className="ld-two">
            <button type="button" onClick={() => go("gone")}>
              <b>人不在，換人抽</b>
              <span>不放回抽獎池，這場不會再抽到他。等一下人回來，名額還在就能還他。</span>
            </button>
            <button type="button" onClick={() => go("back")}>
              <b>抽錯了，重抽</b>
              <span>放回抽獎池，他還有機會被抽到。</span>
            </button>
          </div>
          <p className="ld-hint">兩種都會把這個名額空出來，按「補抽」就能再抽一位。</p>
        </>
      )}
    </Sheet>
  );
}

// ── 加碼 ───────────────────────────────────────────────
export function Bonus({ party, onClose, onDone }: { party: Party; onClose: () => void; onDone: (note: string) => void }) {
  const [text, setText] = useState("");
  const prize = prizeOf(party, party.prizeId)!;
  const found = useMemo(() => parsePrizes(text), [text]);
  function more(n: number) {
    act((p) => changeSeats(p, prize.id, n));
    onDone(`「${clip(prize.name, 20)}」多了 ${n} 個名額。`);
    onClose();
  }
  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!found.length) return;
    act((p) => addPrizes(p, found, true));
    onDone(`加碼：${clip(found.map((x) => `${clip(x.name, 20)} ${x.seats} 位`).join("、"), 40)}。`);
    onClose();
  }
  return (
    <Sheet title="老闆要加碼" onClose={onClose} narrow>
      <h3>「{prize.name}」多抽幾位</h3>
      <div className="ld-row-btns">
        {[1, 2, 3, 5].map((n) => (
          <button key={n} type="button" onClick={() => more(n)} disabled={prize.seats + n > MAX_SEATS}>
            多 {n} 位
          </button>
        ))}
      </div>
      <form onSubmit={add}>
        <h3>
          <label htmlFor="ld-bonus">或加一個新的獎</label>
        </h3>
        <div className="ld-inline">
          <input id="ld-bonus" data-first="" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="例如：現金 2000 ×3" autoComplete="off" enterKeyHint="done" maxLength={200} />
          <button type="submit" disabled={!found.length}>
            加進去
          </button>
        </div>
        <p className="ld-hint" aria-live="polite">
          {found.length ? `會加入：${found.map((x) => `${x.name}，抽 ${x.seats} 位`).join("；")}` : "名額寫在後面，像 ×3 或 3 名。加好就直接抽這個獎。"}
        </p>
      </form>
    </Sheet>
  );
}

// ── 獎項 ───────────────────────────────────────────────
const PACES: { id: Pace; name: string; help: string }[] = [
  { id: "quick", name: "快", help: "約 2 秒" },
  { id: "normal", name: "普通", help: "約 5 秒" },
  { id: "long", name: "吊胃口", help: "約 9 秒" },
  { id: "manual", name: "我喊停", help: "按了才停" },
];
export function Prizes({ party, onClose }: { party: Party; onClose: () => void }) {
  const setup = useSetup();
  const { volume, muted } = useSound();
  return (
    <Sheet title="獎項和節奏" onClose={onClose}>
      <ol className="ld-prizes">
        {party.prizes.map((z, i) => {
          const won = activeWins(party, z.id).length;
          const used = party.wins.some((w) => w.prizeId === z.id);
          return (
            <li key={z.id} data-on={z.id === party.prizeId ? "" : undefined}>
              <input aria-label={`第 ${i + 1} 個獎的名稱`} defaultValue={z.name} maxLength={120} enterKeyHint="done" autoComplete="off" onChange={(e) => act((p) => renamePrize(p, z.id, e.target.value))} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()} onBlur={(e) => !tidy(e.target.value) && (e.target.value = z.name)} />
              <p>
                已抽 {won}／{z.seats} 位{z.bonus && "・加碼"}
              </p>
              <div className="ld-mini">
                <button type="button" onClick={() => act((p) => changeSeats(p, z.id, -1))} disabled={z.seats <= Math.max(1, won)} aria-label={`${z.name}少一個名額`}>
                  <Minus size={18} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => act((p) => changeSeats(p, z.id, 1))} disabled={z.seats >= MAX_SEATS} aria-label={`${z.name}多一個名額`}>
                  <Plus size={18} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => act((p) => movePrize(p, z.id, -1))} disabled={i === 0} aria-label={`${z.name}往前移`}>
                  <ArrowUp size={18} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => act((p) => movePrize(p, z.id, 1))} disabled={i === party.prizes.length - 1} aria-label={`${z.name}往後移`}>
                  <ArrowDown size={18} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => act((p) => removePrize(p, z.id))} disabled={used || party.prizes.length < 2} aria-label={used ? `${z.name}已經抽過，不能刪` : `刪掉${z.name}`}>
                  <Trash2 size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ld-text"
                  onClick={() => {
                    act((p) => selectPrize(p, z.id));
                    onClose();
                  }}
                >
                  抽這個
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <h3 id="ld-pace">鼓聲多久才揭曉</h3>
      <div className="ld-seg" role="group" aria-labelledby="ld-pace">
        {PACES.map((x) => (
          <button key={x.id} type="button" aria-pressed={setup?.pace === x.id} onClick={() => setupStore.update((s) => ({ ...s, pace: x.id }))}>
            <b>{x.name}</b>
            <small>{x.help}</small>
          </button>
        ))}
      </div>
      <h3>
        <label htmlFor="ld-vol">音量</label>
      </h3>
      <input id="ld-vol" type="range" min="0.1" max="1" step="0.05" value={volume} onChange={(e) => sound.volume(Number(e.target.value))} />
      <p className="ld-hint">{muted ? "現在是靜音，按畫面上的「沒聲音」就會打開。" : "接喇叭的時候可以開大一點，電腦本身的音量也要開。"}</p>
    </Sheet>
  );
}

// ── 得獎名單 ───────────────────────────────────────────
const clock = (t: number) => new Date(t).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false });
export function Winners({ party, onClose, onNote }: { party: Party; onClose: () => void; onNote?: (s: string) => void }) {
  const [copied, setCopied] = useState("");
  const [saved, setSaved] = useState(false);
  const [ask, setAsk] = useState("");
  const hidden = new Set(party.batch && !party.batch.shown ? party.batch.winIds : []);
  const groups = party.prizes.map((z) => ({ z, list: party.wins.filter((w) => w.prizeId === z.id && !hidden.has(w.id)) })).filter((g) => g.list.length);
  const total = activeWins(party).filter((w) => !hidden.has(w.id)).length;

  function cancel(w: Win, how: "back" | "gone") {
    const who = personOf(party, w.personId)!;
    act((p) => cancelWin(p, w.id, how));
    setAsk("");
    onNote?.(how === "back" ? `${clip(nameTag(who), 20)} 已經放回抽獎池。` : `${clip(nameTag(who), 20)} 不再抽，沒有放回抽獎池。`);
  }
  function redraw(prizeId: string) {
    act((p) => selectPrize(p, prizeId));
    onClose();
  }
  return (
    <Sheet title="得獎名單" onClose={onClose}>
      {!groups.length && <p className="ld-empty">還沒有人中獎，等第一個幸運兒。</p>}
      {groups.map(({ z, list }) => {
        const open = openSeats(party, z.id);
        return (
          <section key={z.id} className="ld-group">
            <h3>
              {z.name}
              <small>
                {activeWins(party, z.id).length}／{z.seats} 位
              </small>
            </h3>
            <ul>
              {list.map((w) => {
                const who = personOf(party, w.personId)!;
                const no = canRestore(party, w.id);
                return (
                  <li key={w.id} data-void={w.state === "won" ? undefined : ""}>
                    <p>
                      <b>{nameTag(who)}</b>
                      <small>
                        {clock(w.at)}
                        {w.state !== "won" && `・${stateText(party, w)}`}
                      </small>
                    </p>
                    {w.state === "won" ? (
                      ask === w.id ? (
                        <span className="ld-ask">
                          <button type="button" onClick={() => cancel(w, "gone")}>
                            人不在，不再抽
                          </button>
                          <button type="button" onClick={() => cancel(w, "back")}>
                            放回抽獎池
                          </button>
                          <button type="button" onClick={() => setAsk("")}>
                            先不要
                          </button>
                        </span>
                      ) : (
                        <button type="button" onClick={() => setAsk(w.id)}>
                          取消
                        </button>
                      )
                    ) : (
                      <span className="ld-ask">
                        {no === "" ? (
                          <button type="button" onClick={() => act((p) => restoreWin(p, w.id))}>
                            {w.state === "gone" ? "人來了，獎還他" : "取消錯了，還是給他"}
                          </button>
                        ) : (
                          <small>{no === "has" ? "他後來中了別的獎" : "名額已經補抽給別人"}</small>
                        )}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {open > 0 && (
              <button type="button" className="ld-wide" onClick={() => redraw(z.id)}>
                去補抽 {open} 位
              </button>
            )}
          </section>
        );
      })}
      {total > 0 && (
        <div className="ld-take">
          <button type="button" onClick={async () => setCopied((await copyText(winnersText(party, PAGE_URL))) ? "ok" : "no")}>
            {copied === "ok" ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
            <span aria-live="polite">{copied === "ok" ? "複製好了，貼到 LINE 就行" : copied === "no" ? "這個瀏覽器不給複製" : "複製得獎名單"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              saveFile("得獎名單.csv", winnersCsv(party), "text/csv;charset=utf-8");
              setSaved(true);
            }}
          >
            <Download size={18} aria-hidden="true" />
            存成 Excel 能開的檔
          </button>
          {saved && (
            <p className="ld-hint" role="status">
              檔案在「下載」資料夾。沒看到的話，可能是 LINE 這類 App 不給存，改用「複製得獎名單」就好。
            </p>
          )}
          {copied === "no" && (
            <label className="ld-hint">
              長按下面的字，全選再複製：
              <textarea readOnly rows={6} value={winnersText(party, PAGE_URL)} onFocus={(e) => e.currentTarget.select()} />
            </label>
          )}
        </div>
      )}
    </Sheet>
  );
}

// ── 參加者 ─────────────────────────────────────────────
export function People({ party, onClose }: { party: Party; onClose: () => void }) {
  const [find, setFind] = useState("");
  const [more, setMore] = useState("");
  const [said, setSaid] = useState("");
  const [edit, setEdit] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const q = tidy(find).toLowerCase();
  const inPool = pool(party).length;
  const out = party.people.filter((x) => x.out).length;
  const hits = party.people.filter((x) => !q || nameTag(x).toLowerCase().includes(q));
  const shown = hits.slice(0, 200);

  function add() {
    const { people } = parseRoster(more);
    if (!people.length) return;
    let text = "";
    act((p) => {
      const r = addPeople(p, people);
      text = [r.added.length && `加了 ${r.added.length} 位：${r.added.slice(0, 5).map(nameTag).join("、")}${r.added.length > 5 ? "…" : ""}。`, r.already.length && `${r.already.slice(0, 5).join("、")} 已經在名單上，沒有重複加。真的是同名的另一位，名字後面加部門或桌次再加一次。`].filter(Boolean).join("");
      return r.party;
    });
    setSaid(text);
    setMore("");
    box.current?.focus();
  }
  return (
    <Sheet title="參加的人" onClose={onClose}>
      <p className="ld-sum">
        全部 {party.people.length} 人：待抽 <b>{inPool}</b>、已中 <b>{activeWins(party).length}</b>、不抽 <b>{out}</b>
      </p>
      <details>
        <summary>補名單（遲到、漏掉的人）</summary>
        <textarea ref={box} value={more} onChange={(e) => setMore(e.target.value)} rows={3} placeholder={"一行一個名字"} aria-label="要補進來的人" />
        <button type="button" className="ld-wide" onClick={add} disabled={!parseRoster(more).people.length}>
          加進抽獎池
        </button>
      </details>
      <p className="ld-hint" role="status">
        {said}
      </p>
      <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="找名字" aria-label="找名字" />
      <ul className="ld-people">
        {shown.map((x) => {
          const win = winOf(party, x.id);
          return (
            <li key={x.id}>
              {edit === x.id ? (
                <form
                  className="ld-inline"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    act((p) => renamePerson(p, x.id, String(f.get("name")), String(f.get("tag"))));
                    setEdit("");
                  }}
                >
                  <input name="name" defaultValue={x.name} aria-label="名字" maxLength={120} autoFocus />
                  <input name="tag" defaultValue={x.tag} aria-label="部門或桌次，會顯示在名字旁邊" placeholder="部門或桌次" maxLength={40} />
                  <button type="submit">存</button>
                </form>
              ) : (
                <>
                  <p>
                    <b>{nameTag(x)}</b>
                    <small data-s={win ? "won" : x.out ? "out" : "in"}>{win ? `已中：${prizeOf(party, win.prizeId)?.name}` : x.out ? "不抽" : "待抽"}</small>
                  </p>
                  <button type="button" onClick={() => setEdit(x.id)} aria-label={`改${x.name}的名字`}>
                    改名
                  </button>
                  {!win && (
                    <button type="button" onClick={() => act((p) => setOut(p, x.id, !x.out))}>
                      {x.out ? "放回抽獎池" : "先不抽他"}
                    </button>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {hits.length > shown.length && <p className="ld-hint">還有 {hits.length - shown.length} 位沒列出來，用上面的「找名字」。</p>}
      {!hits.length && <p className="ld-empty">沒有這個名字。</p>}
    </Sheet>
  );
}

// ── 鍵盤 ───────────────────────────────────────────────
export const KEYS: [string, string][] = [
  ["空白鍵、Enter", "開始抽、提早停、下一個"],
  ["簡報筆下一頁、→\u00a0↓", "和空白鍵一樣"],
  ["簡報筆上一頁、黑畫面鍵、←\u00a0↑", "沒有作用，按錯也沒關係"],
  ["X", "取消台上的得主"],
  ["L", "得獎名單"],
  ["P、N", "獎項、參加的人"],
  ["G", "切去小遊戲"],
  ["F、M", "全螢幕、靜音"],
  ["換獎、改人數、加碼", "動一下滑鼠，按下面的按鈕"],
];
export const KeyList = () => (
  <dl className="ld-keys">
    {KEYS.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);
export const Help = ({ onClose }: { onClose: () => void }) => (
  <Sheet title="鍵盤怎麼按" onClose={onClose} narrow>
    <KeyList />
  </Sheet>
);
