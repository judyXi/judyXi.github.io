// 成績單圖檔，1080×1350，在手機上現畫。只寫考了什麼和對錯，不寫答案。
import { CAT_BOX, INK, catShapes, cross, pawPrint, pawShapes, specks, tick, type Shape } from "./art";
import { CAT_ART, type Mood } from "./cat-art";
import { EXAM_TITLE, TITLES, isRight, lossOf, money, scoreOf, type Pick, type Question } from "./exam";

export const CARD = { w: 1080, h: 1350 };
const PRINT = '"LXGW WenKai TC", "BiauKai", "DFKai-SB", "Kaiti TC", "KaiTi", serif';
const HAND = `"Iansui", ${PRINT}`;

/** 照錯的答案過日子會怎樣 */
export function lossLine(paper: Question[], picks: Pick[]): { text: string; sum: number } {
  const sum = lossOf(paper, picks);
  const wrong = paper.filter((q, i) => !isRight(q, picks[i])).length;
  if (sum) return { text: `照這樣過日子，罰款 ${money(sum)} 元起跳`, sum };
  return { text: wrong === 0 ? "照這樣過日子，罰單都繞著你走" : wrong === 1 ? "還好，錯的這題罰不到自己" : "還好，錯的這幾題都罰不到自己", sum };
}

/** 拿去考群組的那一題：先挑自己答錯的 */
export const teaser = (paper: Question[], picks: Pick[]) => paper.find((q, i) => !isRight(q, picks[i])) ?? paper[0];

function put(c: CanvasRenderingContext2D, list: Shape[], x: number, y: number, k: number) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const s of list) {
    const p = new Path2D(s.d);
    if (s.fill) {
      c.fillStyle = s.fill;
      c.fill(p);
    }
    if (s.line) {
      c.strokeStyle = s.line;
      c.lineWidth = s.w ?? 1;
      c.stroke(p);
    }
  }
  c.restore();
}

/** 量過寬度再換行，標點不放在行首；放不下就縮字 */
function lines(c: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let row = "";
  for (const ch of Array.from(text)) {
    if (row && c.measureText(row + ch).width > width && !/[，。？！、：；」）]/.test(ch)) {
      out.push(row);
      row = "";
    }
    row += ch;
  }
  return row ? [...out, row] : out;
}
function fit(c: CanvasRenderingContext2D, text: string, width: number, font: (size: number) => string, size: number, min = 24): number {
  let s = size;
  c.font = font(s);
  while (s > min && c.measureText(text).width > width) c.font = font((s -= 2));
  return s;
}

/** 貓趴在紙的上緣。有圖用圖，圖載不到就用程式畫的，成績單一定出得來 */
async function drawCat(c: CanvasRenderingContext2D, mood: Mood, x: number, paperTop: number, width: number) {
  if (CAT_ART) {
    const img = new Image();
    img.src = CAT_ART[mood];
    const ok = await Promise.race([img.decode().then(() => true, () => false), new Promise<boolean>((no) => setTimeout(() => no(false), 2500))]);
    const k = width / CAT_ART.w;
    if (ok) return c.drawImage(img, x, paperTop - CAT_ART.edge * k, width, CAT_ART.h * k);
  }
  const k = width / CAT_BOX.w;
  put(c, [...catShapes(mood), ...pawShapes], x, paperTop - CAT_BOX.edge * k, k);
}

async function fonts(text: string) {
  const jobs = Promise.all([document.fonts.load(`700 60px "LXGW WenKai TC"`, text), document.fonts.load(`400 40px "LXGW WenKai TC"`, text), document.fonts.load(`400 60px "Iansui"`, text)]);
  // 網路慢就先用手機裡的字，不讓人空等
  await Promise.race([jobs.catch(() => null), new Promise((ok) => setTimeout(ok, 2500))]);
}

export async function drawCard(paper: Question[], picks: Pick[], name: string): Promise<HTMLCanvasElement> {
  const score = scoreOf(paper, picks);
  const title = TITLES[score];
  const loss = lossLine(paper, picks);
  const ask = teaser(paper, picks);
  await fonts([EXAM_TITLE, name, score, title.name, title.line, loss.text, ask.q, ...paper.map((q) => q.topic), "姓名忘記寫分得家長簽名先考你一題還是換你寫○✗同一張遊戲成績不是真的罰單"].join(""));

  const cv = document.createElement("canvas");
  cv.width = CARD.w;
  cv.height = CARD.h;
  const c = cv.getContext("2d")!;
  c.textBaseline = "alphabetic";

  // 切割墊
  c.fillStyle = INK.desk;
  c.fillRect(0, 0, CARD.w, CARD.h);
  c.strokeStyle = INK.grid;
  for (let i = 30; i < CARD.h; i += 60) {
    c.lineWidth = i % 300 === 30 ? 3 : 1.5;
    c.beginPath();
    c.moveTo(0, i);
    c.lineTo(CARD.w, i);
    if (i < CARD.w) {
      c.moveTo(i, 0);
      c.lineTo(i, CARD.h);
    }
    c.stroke();
  }

  // 考卷
  const L = 104;
  const R = 976;
  c.save();
  c.shadowColor = "rgba(20,40,30,.45)";
  c.shadowBlur = 36;
  c.shadowOffsetY = 14;
  c.fillStyle = INK.paper;
  c.fillRect(48, 190, 984, 1112);
  c.restore();
  await drawCat(c, score >= 80 ? "pleased" : score >= 60 ? "calm" : "stunned", 690, 190, 276);

  c.fillStyle = INK.navy;
  c.font = `700 62px ${PRINT}`;
  c.fillText(EXAM_TITLE, L, 284);
  c.font = `400 38px ${PRINT}`;
  c.fillText("姓名", L, 356);
  c.fillRect(L + 92, 368, 430, 3);
  c.fillStyle = INK.pencil;
  const n = name || "忘記寫";
  fit(c, n, 410, (s) => `400 ${s}px ${HAND}`, 46, 20);
  c.fillText(n, L + 104, 356, 410);
  c.fillStyle = INK.navy;
  c.fillRect(L, 400, R - L, 5);
  c.fillRect(L, 410, R - L, 2);

  // 分數與稱號
  c.fillStyle = INK.red;
  c.font = `400 ${score === 100 ? 184 : 236}px ${HAND}`;
  c.save();
  c.translate(R - 6, 612);
  c.rotate(-0.07);
  c.textAlign = "right";
  c.fillText(String(score), 0, 0);
  const sw = c.measureText(String(score)).width;
  c.strokeStyle = INK.red;
  c.lineCap = "round";
  c.lineWidth = 9;
  for (const dy of [30, 52]) {
    c.beginPath();
    c.moveTo(-sw - 6, dy + 8);
    c.quadraticCurveTo(-sw / 2, dy - 8, 4, dy);
    c.stroke();
  }
  c.restore();
  c.fillStyle = INK.navy;
  const s = fit(c, title.name, Math.min(500, R - L - sw - 56), (x) => `700 ${x}px ${PRINT}`, 82);
  c.fillText(title.name, L, 520);
  c.font = `400 38px ${PRINT}`;
  lines(c, title.line, Math.min(480, R - L - sw - 56)).forEach((t, i) => c.fillText(t, L, 520 + s * 0.35 + 46 + i * 52));

  // 五題
  paper.forEach((q, i) => {
    const y = 742 + i * 63;
    c.fillStyle = INK.navy;
    c.font = `400 42px ${PRINT}`;
    c.fillText(`${i + 1}.`, L, y);
    c.fillText(q.topic, L + 60, y);
    c.save();
    c.setLineDash([3, 10]);
    c.lineWidth = 3;
    c.strokeStyle = "#9AA3B8";
    c.beginPath();
    c.moveTo(L + 78 + c.measureText(q.topic).width, y - 8);
    c.lineTo(R - 86, y - 8);
    c.stroke();
    c.restore();
    put(c, [isRight(q, picks[i]) ? tick : cross], R - 60, y - 44, 0.54);
  });

  // 錢包那一句，蓋成印章
  c.save();
  c.strokeStyle = c.fillStyle = loss.sum ? INK.red : INK.green;
  c.lineWidth = 5;
  c.strokeRect(L, 1026, R - L, 78);
  c.textAlign = "center";
  fit(c, loss.text, R - L - 40, (x) => `700 ${x}px ${PRINT}`, 44);
  c.fillText(loss.text, (L + R) / 2, 1080);
  c.translate(L - 4, 1022);
  c.scale((R - L + 8) / 160, 86 / 90);
  c.fillStyle = INK.paper;
  c.globalAlpha = 0.75;
  c.fill(new Path2D(specks(160, 90, 60, 11).replace(/a([\d.]+) ([\d.]+)/g, (_, a, b) => `a${+a * 0.35} ${b}`).replace(/0 (-?[\d.]+) 0/g, (_, w) => `0 ${+w * 0.35} 0`)));
  c.restore();

  // 考群組一題
  c.fillStyle = INK.navy;
  c.font = `700 34px ${PRINT}`;
  c.fillText("先考你一題", L, 1160);
  c.font = `400 34px ${PRINT}`;
  lines(c, ask.kind === "tf" ? `${ask.q}（○ 還是 ✗？）` : ask.q, 700).slice(0, 3).forEach((t, i) => c.fillText(t, L, 1206 + i * 44));
  put(c, pawPrint, R - 112, 1144, 1.02);
  c.font = `400 26px ${PRINT}`;
  c.textAlign = "right";
  c.fillText("家長簽名", R - 6, 1272);

  c.textAlign = "left";
  c.fillStyle = "#fff";
  c.font = `700 30px ${PRINT}`;
  c.fillText("換你寫：judyxi.github.io/life-exam", 48, 1337);
  c.textAlign = "right";
  c.font = `400 26px ${PRINT}`;
  c.fillText("遊戲成績，不是真的罰單", 1032, 1337);
  return cv;
}
