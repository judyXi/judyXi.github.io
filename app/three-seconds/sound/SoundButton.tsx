"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createGameSound, type GameSound, type GameSounds } from "./game-sound";

/** 一個遊戲用一份。離開這一頁會自己關掉 */
export function useGameSound(def: GameSounds): GameSound {
  const [sound] = useState(() => createGameSound(def));
  useEffect(() => {
    sound.warm();
    return sound.destroy;
  }, [sound]);
  return sound;
}

/** 看得到的靜音鈕。每個小遊戲長一樣、記同一份選擇；顏色用 className 配合各自的畫面 */
export function SoundButton({ sound, className }: { sound: GameSound; className?: string }) {
  const { muted } = useSyncExternalStore(sound.subscribe, sound.getSettings, sound.getServerSettings);
  return (
    <button
      type="button"
      className={className}
      onClick={sound.toggleMute}
      aria-pressed={!muted}
      aria-label={muted ? "聲音關著，按一下打開" : "聲音開著，按一下關掉"}
      style={{ minWidth: 44, minHeight: 44, display: "inline-flex", alignItems: "center", justifyContent: "center", touchAction: "manipulation" }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
        {muted ? <path d="m16 9 6 6m0-6-6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
      </svg>
    </button>
  );
}
