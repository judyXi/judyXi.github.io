import { jsonLdString } from "@/lib/answer";

/** 給搜尋引擎看的結構化資料，畫面上看不到 */
export default function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />;
}
