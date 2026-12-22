"use client";

import { useEffect, useRef, useState } from "react";
import { Dices, X } from "lucide-react";
import { CellText } from "./Board";
import { SIDE, borrow, faceOf, plain, textOf, type Card } from "./rules";
import type { DeckId } from "./decks";
import { MAX_CHARS, lengthOf, squash } from "./text";

type Props = {
  deck: DeckId;
  card: Card;
  cell: number;
  /** 還有沒有空格要寫 */
  nextBlank: number | null;
  onSave: (text: string, next: boolean) => void;
  onClose: () => void;
};

/** 改一格的字。放在畫面上方，鍵盤彈出來才不會擋住 */
export default function Editor({ deck, card, cell, nextBlank, onSave, onClose }: Props) {
  const mine = deck === "mine";
  const now = textOf(deck, card.edits, cell);
  const original = plain(faceOf(deck, {}, cell));
  const [text, setText] = useState(now);
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) {
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
    }
    field.current?.focus();
    field.current?.select();
  }, []);

  const clean = squash(text);
  const over = lengthOf(clean) - MAX_CHARS;
  const empty = !clean;
  const blocked = over > 0 || (empty && !mine);
  // 跟現成的一樣，就照現成的分行；自己寫的就自動斷行
  const face = clean ? faceOf(deck, { [cell]: clean }, cell) : null;

  function save(next: boolean) {
    if (blocked) return field.current?.focus();
    onSave(clean === original ? "" : clean, next && !empty);
  }

  return (
    <dialog
      ref={dialog}
      className="bn-editor"
      aria-labelledby="bn-editor-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // 連按 Esc 的時候，瀏覽器會自己把視窗關掉
      onClose={onClose}
    >
      <div className="bn-editor-top">
        <h2 id="bn-editor-title">
          {mine && !now ? "今年發生了什麼小事？" : "改這一格"}
          <small>
            第 {Math.floor(cell / SIDE) + 1} 排，左邊數來第 {(cell % SIDE) + 1} 格
          </small>
        </h2>
        <button type="button" className="bn-icon" onClick={onClose} aria-label="不改了，關掉">
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <div className="bn-editor-row">
        <textarea
          ref={field}
          value={text}
          rows={3}
          enterKeyHint="done"
          aria-label="格子裡的字"
          aria-describedby="bn-editor-count"
          placeholder="例如：手機掉進火鍋"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // 注音選字按的 Enter 不算
            if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            save(false);
          }}
        />
        <div className="bn-sample" aria-hidden="true">
          {face && <CellText text={face.text} own={face.own} />}
        </div>
      </div>
      <p id="bn-editor-count" className="bn-count" data-over={over > 0 || undefined} role="status">
        {over > 0 ? `多了 ${over} 個字，刪一點，存成圖才看得清楚` : `${lengthOf(clean)}／${MAX_CHARS} 個字`}
      </p>
      <div className="bn-editor-tools">
        <button type="button" onClick={() => setText(borrow([...Array.from({ length: 25 }, (_, i) => textOf(deck, card.edits, i)), clean], 1)[0] ?? "")}>
          <Dices size={18} aria-hidden="true" />
          幫我想一格
        </button>
        {!mine && clean !== original && (
          <button type="button" onClick={() => setText(original)}>
            換回原本的
          </button>
        )}
      </div>
      <div className="bn-editor-go">
        {mine && nextBlank !== null && (
          <button type="button" className="bn-btn bn-btn-light" onClick={() => save(true)} aria-disabled={blocked || empty}>
            存好，寫下一格
          </button>
        )}
        <button type="button" className="bn-btn" onClick={() => save(false)} aria-disabled={blocked}>
          存好
        </button>
      </div>
    </dialog>
  );
}
