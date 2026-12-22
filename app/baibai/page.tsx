import type { Metadata } from "next";
import { SITE_URL } from "@/lib/answer";
import { pageMeta } from "@/lib/seo";
import Baibai from "./Baibai";
import Src from "./Src";
import { CHECKED_ON, DATE_SOURCES, DAYS, FIRE, SOURCES, TOOL_TITLE, longDate, shortDate, type Source } from "./days";
import "./baibai.css";

const description = "2027 送神、除夕、初一、初四接神、初五、天公生，點一天就知道幾點拜、桌上擺什麼、各幾份。買到一樣勾一樣，清單可以印。";
const image = { url: `${SITE_URL}/images/baibai/share.png`, width: 1200, height: 630, alt: "過年拜拜小抄：除夕 2/5 要準備三桌，桌上擺好供品，布偶貓趴在日曆上看" };

const meta = pageMeta({ title: TOOL_TITLE, description, path: "/baibai" });
export const metadata: Metadata = {
  ...meta,
  openGraph: { ...meta.openGraph, images: [image] },
  twitter: { ...meta.twitter, images: [image] },
};

const Links = ({ list }: { list: Source[] }) => (
  <ul>{list.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.by}〈{x.name}〉</a></li>)}</ul>
);

export default function BaibaiPage() {
  const all = Object.entries(SOURCES);
  const official = all.filter(([id]) => /^(th|moi|ey|edu|daan|lym|kmdn)/.test(id)).map(([, x]) => x);
  const press = all.filter(([id]) => !/^(th|moi|ey|edu|daan|lym|kmdn)/.test(id)).map(([, x]) => x);
  return (
    <Baibai>
      <section className="bb-foot">
        <div>
          <h2>這幾天是哪一天</h2>
          <table>
            <thead><tr><th scope="col">日子</th><th scope="col">國曆</th><th scope="col">農曆</th></tr></thead>
            <tbody>{DAYS.map((d) => <tr key={d.id}><th scope="row">{d.name}</th><td>{longDate(d.date)}</td><td>{d.lunar}</td></tr>)}</tbody>
          </table>
          <p>日期一天一天對過這四份官方曆表，{CHECKED_ON} 查的。這年十二月只有 29 天，所以除夕是{DAYS[1].lunar.slice(-2)}，沒有三十。有些瀏覽器換算的農曆會差一天，把初一算成 2/7，照 {shortDate(DAYS[2].date)}為準。</p>
          <Links list={Object.values(DATE_SOURCES)} />
        </div>
        <div>
          <h2>擺法照誰說的</h2>
          <p>官方只公告日期，沒有規定怎麼拜。這裡把文獻和媒體整理的寫法並排看，比較多份寫的當主要說法，其他列在「也有人這樣」。兜不攏的就寫「沒有共識」，只找到一份資料的也會直說。</p>
          <details><summary>政府網站、文獻館、地方誌（{official.length}）</summary><Links list={official} /></details>
          <details><summary>媒體整理（{press.length}）</summary><Links list={press} /></details>
          <p>不算吉時，也不賣金紙。香和金紙照家裡平常用的。</p>
          <h2 id="bb-fire">香、蠟燭、金紙，還有爐火</h2>
          <dl>{FIRE.map((x) => <div key={x.of}><dt>{x.of}</dt><dd>{x.text} <Src ids={x.src} /></dd></div>)}</dl>
        </div>
        <noscript><p>要勾選和列印，請打開瀏覽器的 JavaScript。上面的日期可以直接看。</p></noscript>
      </section>
    </Baibai>
  );
}
