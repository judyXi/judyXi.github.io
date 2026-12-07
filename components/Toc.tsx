"use client";

import { useEffect, useState } from "react";
import type { Heading } from "@/components/MarkdownContent";

// spy：捲動時標出目前讀到的段落
export default function Toc({ headings, spy = false }: { headings: Heading[]; spy?: boolean }) {
  const [active, setActive] = useState("");

  useEffect(() => {
    if (!spy) return;
    const update = () => {
      let current = "";
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (el && el.getBoundingClientRect().top <= 140) current = h.id;
      }
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [headings, spy]);

  return (
    <ul>
      {headings.map((h) => (
        <li key={h.id}>
          <a
            href={`#${h.id}`}
            aria-current={active === h.id ? "location" : undefined}
            className={`toc-link break-words ${h.level > 2 ? "!pl-7 text-[0.9375rem]" : "text-base"}`}
          >
            {h.text}
          </a>
        </li>
      ))}
    </ul>
  );
}
