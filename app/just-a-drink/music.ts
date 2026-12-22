// 要換音樂，只改這裡：在專案資料夾跑 node scripts/just-a-drink-music.mjs 聲音包的資料夾 b（或 a）。
// 它會改下面這一行，再把 public/sounds/drink 換成那一版的檔案。頁面上的來源會跟著變。
export type Version = "a" | "b";
export const MUSIC: Version = "a";

type Credit = { what: string; name?: string; by?: string; url?: string };
const SONG: Record<Version, Credit> = {
  a: { what: "音樂：", name: "Elevator Music 2", by: "Pro Sensory", url: "https://opengameart.org/content/elevator-music-2" },
  b: { what: "音樂也是用程式做的" },
};
/** 冰箱那一頁最下面的來源。都是 CC0，不寫也可以，寫了比較有禮貌 */
export const CREDITS: Credit[] = [
  SONG[MUSIC],
  { what: "拔插頭和收銀機用到的聲音：", name: "100 CC0 SFX", by: "rubberduck", url: "https://opengameart.org/content/100-cc0-sfx" },
];
