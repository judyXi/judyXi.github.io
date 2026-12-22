"use client";

import { useState } from "react";
import { Play } from "lucide-react";

// 先放縮圖，按下去才載入 YouTube 播放器：手機開頁比較快，也不會一進頁就載第三方程式
export default function ShortsPlayer({ id, title }: { id: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="shorts-frame">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} aria-label={`播放短片：${title}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" />
          <span className="shorts-play" aria-hidden="true"><Play size={26} fill="currentColor" /></span>
        </button>
      )}
    </div>
  );
}
