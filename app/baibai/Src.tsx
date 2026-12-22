import { Fragment } from "react";
import { ALL_SOURCES, type AnySourceId, type Source } from "./days";

/** 出處連結。平常只寫誰說的；同一家有兩篇，或 full 的時候寫出篇名 */
export default function Src({ ids, full = false }: { ids: AnySourceId[]; full?: boolean }) {
  const list: Source[] = ids.map((id) => ALL_SOURCES[id]);
  return (
    <span className="bb-src">
      {list.map((x, i) => (
        <Fragment key={x.url}>
          {i > 0 && "、"}
          <a href={x.url} target="_blank" rel="noopener noreferrer" aria-label={`${x.by}：${x.name}（另開視窗）`}>
            {full ? `${x.by}〈${x.name}〉` : list.findIndex((y) => y.by === x.by) === i ? x.by : `〈${x.name}〉`}
          </a>
        </Fragment>
      ))}
    </span>
  );
}
