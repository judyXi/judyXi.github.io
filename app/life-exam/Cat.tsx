import type { CSSProperties } from "react";
import { CAT_BOX, catShapes, pawShapes, type Shape } from "./art";
import { CAT_ART, type CatArt, type Mood } from "./cat-art";

export function Shapes({ list }: { list: Shape[] }) {
  return list.map((s, i) => (
    <path key={i} d={s.d} fill={s.fill ?? "none"} stroke={s.line} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" />
  ));
}

const MOODS: Mood[] = ["calm", "pleased", "stunned"];

/** 趴在考卷上緣的監考貓，三種表情。有圖就用圖（三張先疊好，換臉才不會閃），沒圖用程式畫的 */
export default function Cat({ mood, art = CAT_ART }: { mood: Mood; art?: CatArt | null }) {
  const box = art ?? CAT_BOX;
  return (
    <div className={`lx-cat lx-cat-${mood}`} style={{ "--cat-ratio": box.h / box.w, "--cat-dip": (box.h - box.edge) / box.w } as CSSProperties} aria-hidden="true">
      {art ? (
        MOODS.map((m) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={m} src={art[m]} width={art.w} height={art.h} alt="" hidden={m !== mood} draggable={false} />
        ))
      ) : (
        <svg viewBox={`0 0 ${CAT_BOX.w} ${CAT_BOX.h}`}>
          <g className="lx-cat-head">
            <Shapes list={catShapes(mood)} />
          </g>
          <Shapes list={pawShapes} />
        </svg>
      )}
    </div>
  );
}
