import { CHECKED, SOURCES, SYSTEMS, groupsOf, optionsOf, type SourceId } from "./labels";

const A = ({ id }: { id: SourceId }) => (
  <a href={SOURCES[id].url} target="_blank" rel="noopener noreferrer">
    {SOURCES[id].who}〈{SOURCES[id].name}〉
  </a>
);
const count = (id: "tw" | "jp" | "jpold") => groupsOf(id).flatMap(optionsOf).length;

export default function Sources() {
  return (
    <section className="cl-src px-4 pb-12 pt-10 sm:px-8 sm:pb-16">
      <div className="mx-auto max-w-[35rem] lg:max-w-[66rem]">
        <h2>這些解釋哪裡來的</h2>
        <p>
          {SYSTEMS.map((s) => `${s.name} ${count(s.id)} 枚`).join("、")}，每一枚都對過官方原文，最後核對 {CHECKED.replaceAll("-", "/")}。
        </p>
        <div className="cl-src-grid">
          <div>
            <h3>台灣</h3>
            <p><A id="tw" />（{SOURCES.tw.when}），配合 2023/5/18 生效的<A id="twrule" />。</p>
            <p>被子、窗簾、毛巾看的是<A id="twtextile" />，圖案和解釋一字不差。</p>
          </div>
          <div>
            <h3>日本新標，2016/12/1 起</h3>
            <p><A id="jp24" />，和前一版<A id="jp16" />。</p>
            <p>2024/8/20 改過一次：熨斗溫度放寬 10 度，多了「手＋一條線」和「不能用蒸氣」兩枚。圖案一樣、溫度不同的，這裡先照低的講。</p>
            <p>手洗那枚，2016 年版同一頁兩張表寫的不一樣（30 度、40 度）。<A id="jp16meti" />和<A id="jp24news" />都寫 40 度，這裡照 40 度。</p>
          </div>
          <div>
            <h3>日本舊標，2016/11/30 以前</h3>
            <p><A id="jpold" />。</p>
            <p>舊標講的是「建議怎麼洗」，新標講的是「最多能到哪」，意思不完全一樣。</p>
          </div>
          <div>
            <h3>還沒收的</h3>
            <p>歐美、韓國、中國大陸的洗標，還有台灣更早以前的舊圖案，都沒核對過。長得像也不要直接套。</p>
            <p>圖案沒講到的事（會不會染色、要不要洗衣網），照標籤旁邊的字。</p>
          </div>
        </div>
        <p className="cl-legal">
          圖案是照官方說明自己重畫的，只用來幫你看懂衣服上的標。這套圖案在很多國家是 <a href={SOURCES.ginetex.url} target="_blank" rel="noopener noreferrer">GINETEX</a> 的註冊商標；要印在商品上，請向他們取得授權，不要拿這裡的圖去用。本頁跟標準檢驗局、日本政府、GINETEX 都沒有關係。
        </p>
      </div>
    </section>
  );
}
