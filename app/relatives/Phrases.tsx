/** 在標點後面切開。收尾的引號、括號跟著前一句 */
export function phrases(text: string): string[] {
  return text.match(/[^，。、！？；：…～]*[，。、！？；：…～]+[」』）]*|[^，。、！？；：…～]+/gu) ?? [];
}

/**
 * 一小句一塊，換行時整句一起走。
 * 不用 word-break: keep-all，因為 iPhone 的瀏覽器在標點後面也不換行，最後會把「？」單獨擠到下一行。
 */
export function Phrases({ text }: { text: string }) {
  return phrases(text).map((p, i) => (
    <span key={i} className="rl-ph">
      {p}
    </span>
  ));
}
