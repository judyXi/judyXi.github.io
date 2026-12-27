import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import AllToolsLink from "@/components/AllToolsLink";
import EagerImg from "@/components/EagerImg";
import ShareButton from "@/components/ShareButton";
import CARDS from "./cards.json";
import Download from "./Download";
import { FULL_VERSIONS, FULL_VERSIONS_NOTE } from "./full-version";
import { IMG, NEW_YEAR, PAGE_URL, TITLE } from "./info";
import Phrases from "./Phrases";
import TryRound from "./TryRound";
import "./red-packet-cards.css";

const description = "印一張 A4，剪開 6 張牌，年夜飯吃完馬上玩。該給的紅包先給，這裡只分加碼金，玩的人不用出錢。免費 PDF，免登入。";
const image = { url: `https://judyxi.github.io${IMG}/share.png`, width: 1200, height: 630, alt: "紅包抽抽牌：四隻貓圍著桌子拿紅包，旁邊是兩張印好的牌" };

export const metadata: Metadata = {
  title: `${TITLE} — Judy's Blog`,
  description,
  formatDetection: { telephone: false, date: false, address: false, email: false },
  openGraph: { title: TITLE, description, url: PAGE_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: TITLE, description, images: [image] },
};

// id 是關卡和圖檔的代號，不是貓名：nian 是交換關、yuzu 是再抽關。貓叫什麼名字看 cards.json
const hosts = [
  { id: "jia", does: "從中間拿錢" },
  { id: "nian", does: "把大家面前的|換來換去" },
  { id: "yuzu", does: "再抽一張" },
  { id: "manni", does: "開口說話才有" },
] as const;

const steps = [
  "剪下 6 張牌，洗一洗，蓋著疊好。",
  "中間放 12 份加碼金。1 份可以是 10 元、一百元，也可以是一顆糖。",
  "每人先從中間拿 1 份，放在自己面前。",
  "年紀最小的先抽，往左輪流。唸出來，照著做。",
  "牌抽完，中間剩下的一人一份，拿到沒有為止。",
];

const compare: [string, string, string][] = [
  ["遊戲牌", "6 張", "24 張"],
  ["空白牌", "沒有", "12 張，自己寫"],
  ["規則", "跟牌|同一張", "一整頁，三分鐘看完"],
  ["獎金|分配表", "沒有", "有，照著準備"],
  ["加碼券", "沒有", "30 張，不用換零錢"],
  ["牌背", "沒有", "有"],
  ["幾個人", "2 到 6 人", "3 到 8 人"],
  ["玩一局", "約 5 分鐘", "約 15 分鐘"],
];

/* eslint-disable @next/next/no-img-element -- 靜態匯出沒有圖片最佳化，尺寸和格式都已經備好 */
export default function RedPacketCardsPage() {
  return (
    <div className="rpc">
      <section className="rpc-hero">
        <div className="rpc-wrap">
          <div className="rpc-hero-text">
            <AllToolsLink />
            <h1>紅包抽抽牌</h1>
            <p className="rpc-lead"><span>印一張 A4，剪開 6 張牌。</span><span>年夜飯吃完，馬上玩。</span></p>
            <Download dark />
          </div>
          <div className="rpc-fan" role="img" aria-label="剪好的 6 張牌：拿 2 份、跟左邊換、全桌往左傳、再抽一張、用貓語拜年、三種恭喜">
            {CARDS.cards.map((c) => <EagerImg key={c.id} src={`${IMG}/cut-${c.id}.webp`} width={560} height={823} />)}
          </div>
          <p className="rpc-promise">該給的紅包先給完。<br /><Phrases>這裡只分主辦人準備的加碼金，玩的人不用出錢。</Phrases></p>
        </div>
      </section>

      <section className="rpc-try" aria-labelledby="rpc-try">
        <div className="rpc-wrap">
          <h2 id="rpc-try">先在這裡玩一輪</h2>
          <TryRound />
        </div>
      </section>

      <section className="rpc-print" aria-labelledby="rpc-print">
        <div className="rpc-wrap">
          <div className="rpc-sheet">
            <img className="rpc-peek" src={`${IMG}/ragdoll-peek.webp`} alt="" width={786} height={731} loading="lazy" />
            <img className="rpc-a4" src={`${IMG}/print-bw.webp`} alt="黑白印出來的樣子：上半張是規則，下半張是 6 張牌，中間有剪線" width={900} height={1274} loading="lazy" />
            <img className="rpc-cut rpc-cut-1" src={`${IMG}/cut-nian1-bw.webp`} alt="" width={560} height={823} loading="lazy" />
            <img className="rpc-cut rpc-cut-2" src={`${IMG}/cut-manni2-bw.webp`} alt="" width={560} height={823} loading="lazy" />
          </div>
          <div>
            <h2 id="rpc-print">印出來長這樣</h2>
            <p><Phrases>上半張是規則，下半張是牌。沿虛線剪開就能玩，不用彩色，也不用護貝。</Phrases></p>
            <ol className="rpc-steps">{steps.map((s) => <li key={s}><Phrases>{s}</Phrases></li>)}</ol>
            <p className="rpc-small"><Phrases>圖是把 PDF 轉成黑白、|照剪線裁開的樣子，不是照片。</Phrases></p>
          </div>
        </div>
      </section>

      <section className="rpc-hosts" aria-labelledby="rpc-hosts">
        <div className="rpc-wrap">
          <h2 id="rpc-hosts">四隻貓當關主</h2>
          <ul>
            {hosts.map((h) => (
              <li key={h.id}>
                <img src={`${IMG}/face-${h.id}.webp`} alt="" width={192} height={192} loading="lazy" />
                <b>{CARDS.hosts[h.id].name}</b>
                <span><Phrases>{h.does}</Phrases></span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="rpc-full" aria-labelledby="rpc-full">
        <div className="rpc-wrap">
          <img className="rpc-group" src={`${IMG}/group.webp`} alt="四隻貓圍著綠色桌子，手上拿著紅包和牌" width={1200} height={600} loading="lazy" />
          <h2 id="rpc-full">免費版和完整版差在哪</h2>
          <table>
            <thead><tr><td /><th scope="col">免費版<small>現在就能下載</small></th><th scope="col">完整版<small>另外販售</small></th></tr></thead>
            <tbody>{compare.map(([k, a, b]) => <tr key={k}><th scope="row"><Phrases>{k}</Phrases></th><td><Phrases>{a}</Phrases></td><td><Phrases>{b}</Phrases></td></tr>)}</tbody>
          </table>
          <p><Phrases>免費版自己就能玩完一輪。人多、想玩久一點，再看完整版。</Phrases></p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            {FULL_VERSIONS.map((v) => (
              <a
                key={v.url}
                href={v.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#2D3A31] px-6 py-3 text-base font-medium text-[#F9F8F4] transition-colors hover:bg-[#9E4F39]"
              >
                {v.name} {v.price}
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            ))}
          </div>
          <p className="rpc-small mt-2"><Phrases>{FULL_VERSIONS_NOTE}</Phrases></p>
        </div>
      </section>

      <section className="rpc-faq" aria-labelledby="rpc-faq">
        <div className="rpc-wrap">
          <h2 id="rpc-faq">印之前可能會問</h2>
          <dl>
            <div><dt>2027 年的除夕是哪一天？</dt><dd><span className="rpc-ph"><time dateTime={NEW_YEAR.eve.iso}>{NEW_YEAR.eve.text}</time>是除夕，</span><span className="rpc-ph"><time dateTime={NEW_YEAR.day1.iso}>{NEW_YEAR.day1.text}</time>是初一。</span><span className="rpc-ph">日期照<a href={NEW_YEAR.source} rel="noopener">香港天文台的月曆</a>核對。</span><Phrases>牌上沒寫年份，明年也能再玩。</Phrases></dd></div>
            <div><dt>家裡沒有印表機？</dt><dd><Phrases>把 PDF 存到手機，去超商用雲端列印，選 A4、黑白。印出來小一點點是正常的，照樣能剪能玩。</Phrases></dd></div>
            <div><dt>沒有換零錢？</dt><dd><Phrases>先用糖果或迴紋針當 1 份，玩完再照份數換錢。</Phrases></dd></div>
            <div><dt>有人不想表演？</dt><dd><Phrases>{`${CARDS.hosts.manni.name}的牌可以不演，說「新年快樂」，一樣拿 1 份。`}</Phrases></dd></div>
            <div><dt>會不會有人拿不到？</dt><dd><Phrases>不會。每個人開局先拿 1 份，牌只會換來換去，沒有一張要你把錢還回去。</Phrases></dd></div>
            <div><dt>可以印給朋友、學生嗎？</dt><dd><Phrases>免費版可以，印幾份都行，也歡迎把這一頁傳給他們。請不要拿去賣。</Phrases></dd></div>
          </dl>
          <div className="rpc-last">
            <img src={`${IMG}/ragdoll-sit.webp`} alt="" width={629} height={791} loading="lazy" />
            <div><p><Phrases>先印起來放著，吃完飯就不用找。</Phrases></p><Download /><ShareButton title={`${TITLE}：印一張 A4，年夜飯吃完馬上玩`} url={PAGE_URL} /></div>
          </div>
        </div>
      </section>
    </div>
  );
}
