"use client";

import { useEffect, useRef, useState } from "react";
import { EyeOff, Send, Shuffle } from "lucide-react";
import Confetti from "../Confetti";
import { copyText } from "../device";
import { PAGE_URL } from "../page-info";
import { change, type GameProps } from "./Games";
import { bingoLines, newBingo, tapBingo } from "./rules";

const WINS = ["", "連線！可以動筷子了", "兩條線！這杯果汁我敬你", "三條線！老闆今天很會講", "四條線！下次的致詞稿換你寫", "全場就你最認真聽"];
/** 老闆走過來時的掩護 */
const MENU = ["迎賓冷盤", "清蒸海上鮮", "白斬土雞", "紅蟳米糕", "蒜蓉大蝦", "刈包", "佛跳牆", "炒時蔬", "紅白湯圓", "季節水果"];

/** 致詞賓果：各玩各的手機。台上正在講話，所以這一頁完全不出聲 */
export default function BingoGame({ data }: GameProps) {
  const b = data.bingo;
  const lines = bingoLines(b);
  const lit = new Set(lines.flat());
  const [cover, setCover] = useState(false);
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState("");
  const [party, setParty] = useState(0);
  const back = useRef<HTMLButtonElement>(null);
  const hits = b.hits.filter(Boolean).length;
  useEffect(() => {
    if (cover) back.current?.focus();
  }, [cover]);

  function tap(i: number) {
    setNote("");
    setSure(false);
    const next = change((g) => ({ ...g, bingo: tapBingo(g.bingo, i) }));
    if (bingoLines(next.bingo).length > lines.length) setParty((n) => n + 1);
  }
  function again() {
    if (hits && !sure) return setSure(true);
    setSure(false);
    setParty(0);
    change((g) => ({ ...g, bingo: newBingo() }));
  }
  async function send() {
    const url = `${PAGE_URL}#bingo`;
    const text = "等一下致詞的時候玩這個，每個人的卡都不一樣，講到就蓋一格：";
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    setNote((await copyText(text + url)) ? "連結複製好了，傳到沒有主管的群組。" : `複製不了，請手動傳：${url}`);
  }

  if (cover) {
    return (
      <button ref={back} type="button" className="ld-cover" onClick={() => setCover(false)}>
        <b>今晚菜單</b>
        {MENU.map((m) => (
          <span key={m}>{m}</span>
        ))}
        <small>祝您用餐愉快</small>
      </button>
    );
  }
  return (
    <div className="ld-bg">
      <div className="ld-bg-card">
        <h1>致詞賓果</h1>
        <p aria-live="polite">{lines.length ? WINS[Math.min(lines.length, WINS.length - 1)] : hits ? `蓋了 ${hits} 格，繼續聽` : "台上講到哪句，就蓋哪一格"}</p>
        <ul>
          {b.cells.map((c, i) => (
            <li key={c}>
              <button type="button" aria-pressed={b.hits[i]} data-lit={lit.has(i) ? "" : undefined} onClick={() => tap(i)}>
                <span>{c}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="ld-bg-btns">
        <button type="button" className="ld-go" onClick={() => setCover(true)}>
          <EyeOff size={20} aria-hidden="true" />
          老闆走過來了
        </button>
        <button type="button" onClick={send}>
          <Send size={18} aria-hidden="true" />
          傳給同桌
        </button>
        <button type="button" onClick={again}>
          <Shuffle size={18} aria-hidden="true" />
          {sure ? "蓋的會不見，確定換" : "換一張"}
        </button>
      </div>
      <p className="ld-bg-note" role="status">
        {note || "這個遊戲不會出聲。卡片是每支手機自己隨機抽的。"}
      </p>
      {party > 0 && <Confetti key={party} big={false} />}
    </div>
  );
}
