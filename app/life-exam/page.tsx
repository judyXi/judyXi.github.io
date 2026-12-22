import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import LifeExam from "./LifeExam";
import { EXAM_TITLE, EXAM_URL } from "./exam";
import "./exam.css";

const description = "5 題台灣生活兩難，猜猜罰單開給誰。寫一題蓋一個章，約 1 分鐘，寫完有一張能丟進群組的成績單。";
const image = {
  url: "https://judyxi.github.io/images/life-exam/share.png",
  width: 1200,
  height: 630,
  alt: "一張考卷寫著：在捷運車廂喝一小口白開水，也會被罰？旁邊有隻戴眼鏡的貓在監考",
};

export const metadata: Metadata = {
  title: `${EXAM_TITLE} — Judy's Blog`,
  description,
  openGraph: { title: EXAM_TITLE, description, url: EXAM_URL, type: "website", locale: "zh_TW", images: [image] },
  twitter: { card: "summary_large_image", title: EXAM_TITLE, description, images: [image] },
};

/** 楷體整套很大，只跟 Google Fonts 要這一頁用得到的字（只看已經在題庫裡的題目） */
function fontHref() {
  const text = ["bank.json", "LifeExam.tsx", "Stage.tsx", "exam.ts", "card.ts"].map((f) => fs.readFileSync(path.join(process.cwd(), "app", "life-exam", f), "utf8")).join("");
  const glyphs = [...new Set(text.match(/[\u0020-\u007E\u00D7\u2014\u2026\u25CB\u2713\u2717\u3000-\u30FF\u4E00-\u9FFF\uFF00-\uFFEF]/g))].sort().join("");
  return `https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@400;700&display=swap&text=${encodeURIComponent(glyphs)}`;
}

// 程式接手前就先跑的小段：
// 1. 先按的答案、先打的名字記下來，等程式來了補上
// 2. 這次不是拿預設那張考卷的人，先蓋住題目，免得題目閃一下又換掉
// 3. 等 12 秒程式還沒來，底下那條改成請人重新整理
const EARLY = `(function(){var w=window,d=document,h=d.documentElement,x=w.__lx={picks:[],name:""};function c(t,s){return t.closest&&t.closest(s)}
function f(e){if(w.__lx!==x){d.removeEventListener("click",f,true);d.removeEventListener("input",g,true);return}var t=e.target,b=c(t,"[data-pick]");
if(b&&!h.classList.contains("lx-wait")){x.picks.push(b.dataset.pick);b.dataset.early=""}else if(c(t,"[data-reload]"))location.reload();else if(c(t,".lx-go")){b=d.getElementById("lx-q1");b&&b.scrollIntoView({block:"center"})}}
function g(e){if(c(e.target,".lx-name"))x.name=e.target.value}
d.addEventListener("click",f,true);d.addEventListener("input",g,true);setTimeout(function(){w.__lx===x&&h.classList.add("lx-slow")},12000);
var o=/[?&]p=/.test(location.search);try{o=o||sessionStorage.getItem("life-exam:now")||localStorage.getItem("life-exam:seen")}catch(e){}o&&h.classList.add("lx-wait")})()`;

export default function LifeExamPage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      <LifeExam fontHref={fontHref()} />
    </>
  );
}
