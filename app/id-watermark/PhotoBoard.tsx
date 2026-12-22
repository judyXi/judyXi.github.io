"use client";

import { useEffect, useRef } from "react";
import { createBoard, type Board, type BoardEvents, type BoardState } from "./board";
import { outSize } from "./scene";

type Props = BoardState & {
  events: BoardEvents;
  boardRef: React.RefObject<Board | null>;
  onDelete: () => void;
  onUndo: () => void;
};

export default function PhotoBoard({ events, boardRef, onDelete, onUndo, ...state }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const live = useRef(events);
  const { scene, active, selected, tool } = state;
  const out = outSize(scene.w, scene.h, scene.turn);

  useEffect(() => {
    live.current = events;
  });

  useEffect(() => {
    const board = createBoard(canvas.current!, loupe.current!, {
      commit: (...a) => live.current.commit(...a),
      select: (id) => live.current.select(id),
      zoomed: (z) => live.current.zoomed(z),
    });
    boardRef.current = board;
    return () => {
      board.destroy();
      boardRef.current = null;
    };
  }, [boardRef]);

  useEffect(() => {
    boardRef.current?.update(state);
  });

  function onKeyDown(e: React.KeyboardEvent) {
    const board = boardRef.current;
    if (!active || !board) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      const fast = e.altKey || e.ctrlKey || e.metaKey ? 0 : 1;
      if (fast && board.arrow(dir[0], dir[1], e.shiftKey)) e.preventDefault();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      onUndo();
    } else if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    } else if ((e.key === "Delete" || e.key === "Backspace") && selected !== null) {
      e.preventDefault();
      onDelete();
    } else if (e.key === "Escape" && selected !== null) {
      live.current.select(null);
    } else if (e.key === "+" || e.key === "=") board.zoom(1.4);
    else if (e.key === "-") board.zoom(1 / 1.4);
  }

  return (
    <div className="iw-board" data-active={active || undefined} style={{ "--r": out.h / out.w } as React.CSSProperties}>
      <canvas
        ref={canvas}
        className="iw-canvas"
        data-tool={active ? tool : undefined}
        role={active ? "application" : "img"}
        aria-label={
          active
            ? "你的照片。鍵盤操作：先按「直接加一個框」，方向鍵移動，Shift 加方向鍵改大小，Delete 刪掉，加號減號縮放。"
            : "你的照片，已經斜斜印上用途"
        }
        tabIndex={active ? 0 : -1}
        onKeyDown={onKeyDown}
      />
      <canvas ref={loupe} className="iw-loupe" hidden aria-hidden="true" />
    </div>
  );
}
