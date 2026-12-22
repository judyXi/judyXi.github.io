// 做出 /long-weekend/thsr-cny.ics 這類固定網址的行事曆檔。
// 手機瀏覽器直接打開網址就會問要不要加進行事曆，比在頁面裡當場做檔案可靠。
import { files } from "../ics";

export const dynamic = "force-static";
export const dynamicParams = false;

// 建置當下已經開賣的不做
const FILES = files(Date.now());

export function generateStaticParams() {
  return [...FILES.keys()].map((file) => ({ file }));
}

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return new Response(FILES.get(file), { headers: { "content-type": "text/calendar; charset=utf-8" } });
}
