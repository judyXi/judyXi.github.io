// 聲音的出處，寫在結果頁最下面。全部是 CC0，不標也可以，標了比較有禮貌。
import { MUSIC } from "./version";

type Credit = { what: string; name: string; by: string; url: string };

const SONG: Record<"a" | "b", Credit | null> = {
  a: { what: "音樂", name: "CH-AY-NA", by: "Spring Spring", url: "https://opengameart.org/content/ch-ay-na" },
  // 這一首是自己做的
  b: null,
};
export const CREDITS: Credit[] = [
  SONG[MUSIC],
  { what: "碗盤、鑼聲和紙聲", name: "100 CC0 SFX", by: "rubberduck", url: "https://opengameart.org/content/100-cc0-sfx" },
].filter((c) => c !== null);
