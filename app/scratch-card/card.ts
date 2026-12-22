// 分享圖：現場用畫布畫，數字和帳單同一份。圖上一定有「模擬，不能兌獎」。
import { FAKE, TITLE, others, stampOf, verdict } from "./copy";
import { byTicket, legsFor, money, signed, sumUp, type Game } from "./ledger";
import { IMG } from "./parts";
import { MAX_LEGS, pileOf } from "./pile";
import { pill } from "./pill";
import { ticketOf } from "./tickets";

export const CARD = { w: 1080, h: 1350 };

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ok(null); // 少一張圖，帳單照樣要存得了
    im.src = src;
  });

export const seedOf = (g: Game) => g.slips.reduce((n, s) => (Math.imul(n, 31) + s.prize + s.id.length) >>> 0, g.slips.length);

export async function drawCard(g: Game, leg: number, lose: number, fonts: { display: string; text: string }): Promise<HTMLCanvasElement> {
  const { w, h } = CARD;
  const s = sumUp(g);
  const legs = legsFor(s.net, leg);
  const said = verdict(s.net, legs);
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d")!;
  const big = (px: number) => `900 ${px}px ${fonts.display}`;
  const txt = (px: number, k = 700) => `${k} ${px}px ${fonts.text}`;
  const [cat, stick] = await Promise.all([
    load(`${IMG}/cat-leg.webp`), load(`${IMG}/leg.webp`),
    document.fonts?.load(big(60), TITLE + said.head).catch(() => []), document.fonts?.load(txt(36), said.legs + said.tail + others(lose) + stampOf(s.net).join("")).catch(() => []),
  ]);
  const say = (t: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left", max = 0) => {
    c.font = font;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = "alphabetic";
    if (max && c.measureText(t).width > max) {
      const px = Number(/(\d+)px/.exec(font)![1]);
      c.font = font.replace(/\d+px/, `${Math.floor((px * max) / c.measureText(t).width)}px`);
    }
    c.fillText(t, x, y);
  };

  // 桌布
  c.fillStyle = "#B8371F";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "rgba(255,214,140,.09)";
  for (let j = 0; j < 13; j++)
    for (let i = 0; i < 9; i++) {
      const x = i * 136 + (j % 2 ? 68 : 0), y = j * 112 + 20;
      for (let k = 0; k < 5; k++) {
        c.beginPath();
        c.arc(x + Math.cos((k * 6.283) / 5 - 1.57) * 17, y + Math.sin((k * 6.283) / 5 - 1.57) * 17, 14, 0, 7);
        c.fill();
      }
    }
  say(TITLE, w / 2, 122, big(76), "#FFF3DC", "center", 940);

  // 帳單紙
  const L = 92, R = w - 92, top = 172, bottom = 1220;
  c.fillStyle = "#FFFDF6";
  c.beginPath();
  c.moveTo(L, top);
  c.lineTo(R, top);
  c.lineTo(R, bottom);
  const teeth = 28;
  for (let i = 0; i < teeth; i++) {
    const step = (R - L) / teeth;
    c.lineTo(R - step * (i + 0.5), bottom + 20);
    c.lineTo(R - step * (i + 1), bottom);
  }
  c.fill();

  const x1 = L + 52, x2 = R - 52;
  const rule = (y: number, dash = true) => {
    c.strokeStyle = "#CFC4AE";
    c.lineWidth = 3;
    c.setLineDash(dash ? [12, 10] : []);
    c.beginPath();
    c.moveTo(x1, y);
    c.lineTo(x2, y);
    c.stroke();
    c.setLineDash([]);
  };
  c.fillStyle = "#33271F";
  pill(c, w / 2 - 210, top + 34, 420, 62, 31);
  c.fill();
  say(FAKE, w / 2, top + 77, txt(34), "#FFF3DC", "center");

  let y = top + 158;
  const lines = byTicket(g);
  const few = lines.length > 3 ? lines.slice(0, 2) : lines;
  for (const l of few) {
    const t = ticketOf(l.id);
    say(`「${t.name}」${money(t.price)} × ${l.count} 張`, x1, y, txt(34, 500), "#5A4A3C");
    say(money(l.spent), x2, y, txt(34, 500), "#5A4A3C", "right");
    y += 50;
  }
  if (few.length < lines.length) {
    const rest = lines.slice(few.length);
    say(`其他 ${rest.reduce((n, l) => n + l.count, 0)} 張`, x1, y, txt(34, 500), "#5A4A3C");
    say(money(rest.reduce((n, l) => n + l.spent, 0)), x2, y, txt(34, 500), "#5A4A3C", "right");
    y += 50;
  }
  rule(y - 14);
  y += 48;
  say("模擬花費", x1, y, txt(42), "#33271F");
  say(money(s.spent), x2, y + 2, big(52), "#33271F", "right", 560);
  y += 70;
  say("拿回", x1, y, txt(42), "#33271F");
  say(money(s.back), x2, y + 2, big(52), "#33271F", "right", 560);
  y += 98;
  say("輸贏", x1, y - 6, txt(48), "#33271F");
  say(signed(s.net), x2, y, big(98), s.net < 0 ? "#C8412C" : "#33271F", "right", 640);
  if (s.net > 0) say(others(lose), x2, (y += 62), txt(38), "#B3301C", "right", x2 - x1);
  rule((y += 38), false);
  say(said.legs, w / 2, (y += 78), big(56), "#33271F", "center", x2 - x1);
  if (s.net !== 0) say(`一支用 ${money(leg)} 算${legs > MAX_LEGS ? "，下面畫不下了" : ""}`, w / 2, (y += 44), txt(28, 500), "#6E5D4D", "center");

  // 雞腿堆，貓坐在前面
  const boxH = bottom - y - 26, boxW = R - L - 40;
  c.save();
  c.translate(L + 20, y + 14);
  if (stick && s.net !== 0)
    for (const p of pileOf(legs, boxW, boxH, 118, seedOf(g))) {
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.turn);
      c.drawImage(stick, -p.size / 2, (-p.size * stick.height) / stick.width / 2, p.size, (p.size * stick.height) / stick.width);
      c.restore();
    }
  if (cat) {
    const ch = Math.min(boxH + 6, 380), cw = (ch * cat.width) / cat.height;
    c.drawImage(cat, boxW / 2 - cw / 2, boxH - ch + 4, cw, ch);
  }
  c.restore();

  // 印章
  c.save();
  c.translate(R - 172, bottom - 128);
  c.rotate(-0.2);
  c.strokeStyle = "#C8412C";
  c.lineWidth = 8;
  c.fillStyle = "rgba(255,253,246,.93)";
  pill(c, -150, -66, 300, 132, 20);
  c.fill();
  c.stroke();
  stampOf(s.net).forEach((t, i) => say(t, 0, i * 52 - 10, txt(38), "#C8412C", "center"));
  c.restore();

  say("judyxi.github.io/scratch-card", w / 2, 1306, txt(36), "#FFF3DC", "center");
  return el;
}
