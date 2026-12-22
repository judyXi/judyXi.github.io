// 免費工具清單。加一個新工具：在 TOOLS 加一筆，圖放 public/images/tools/（1200×630）。
// /tools 總頁、首頁小卡、選單的「免費工具」亮燈都讀這一份，不用另外改。
// 只放已經上線的工具。

export type Tool = {
  /** 網址，例如 /ai-brief */
  href: string;
  name: string;
  /** 首頁小卡上方的小字 */
  tag: string;
  /** 總頁：一句話講能幫什麼 */
  help: string;
  /** 首頁小卡的介紹 */
  intro: string;
  /** 總頁：有多少東西要做 */
  size: string;
  time: string;
  cta: string;
  image: { src: string; alt: string };
};

export const TOOLS_PATH = "/tools";

export const TOOLS: Tool[] = [
  {
    href: "/ai-oops",
    name: "你的 AI 員工有多容易翻車？",
    tag: "小測驗",
    help: "交代 5 件小事，看自己常漏講哪一句。",
    intro: "交代 5 件辦公室小事，看它交回什麼。玩完有一張能存的翻車報告。",
    size: "5 題",
    time: "約 1 分鐘",
    cta: "玩一輪",
    image: { src: "/images/ai-oops/share.png", alt: "AI 說「已發布」，打開粉專，只看見一行檔案路徑" },
  },
  {
    href: "/ai-brief",
    name: "AI 派工單產生器",
    tag: "免費工具",
    help: "把一句話變成 AI 看得懂的交辦單。",
    intro: "填五格，把一句話變成 AI 看得懂的交辦單，免登入。",
    size: "填五格",
    time: "約 2 分鐘",
    cta: "免費使用",
    image: {
      src: "/images/tools/ai-brief.png",
      alt: "「幫我整理一下筆記」這句話，變成一張有目標、脈絡、驗收標準、紅線、回報格式的交辦單",
    },
  },
];

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** 選單的某一項要不要亮。在任何一個工具裡，「免費工具」都亮著 */
export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return under(pathname, href) || (href === TOOLS_PATH && TOOLS.some((t) => under(pathname, t.href)));
}
