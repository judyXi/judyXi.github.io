"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Camera, Check, ImagePlus, Minus, Move, Plus, Trash2, X } from "lucide-react";
import { COATS, COAT_IDS, houseName } from "./cats";
import { photoArt, coatArt } from "./art";
import { cropBox, drawPhone, freeCanvas, signFontReady } from "./draw";
import { Area, CatPic, Diamond, Icon, Line } from "./parts";
import {
  FULL_CROP, MAX, MAX_CATS, MAX_MEALS, MAX_WARNS, cardOf, catName, datesWrong, hasAddress, hasContact, hasLockCode, mealsOf, newId, newMeal, sayTime, twin,
  type Cat, type Contact, type Home, type Meal, type Sheet, type Warn,
} from "./sheet";
import { WARN_IDS, WARN_KINDS, type WarnKind } from "./warns";

export type Tab = string; // 貓的編號，或 "home"
export const HOME_TAB = "home";

export type FillProps = {
  sheet: Sheet;
  tab: Tab;
  urls: Record<string, string>;
  /** 正在讀照片的貓 */
  reading: ReadonlySet<string>;
  photoError: { cat: string; text: string } | null;
  saved: boolean;
  onTab: (t: Tab) => void;
  onCat: (id: string, change: (c: Cat) => Cat) => void;
  onHome: (change: Partial<Home>) => void;
  onPhoto: (id: string, file: File) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onDone: () => void;
  onWipe: () => void;
};

const LockNote = () => (
  <p className="cs-alert" role="alert">
    這裡好像寫了怎麼開你家的門。圖傳出去就收不回來，當面講就好。
  </p>
);
const lockIn = (...t: string[]) => (t.some(hasLockCode) ? <LockNote /> : null);

export default function Fill(p: FillProps) {
  const { sheet, tab } = p;
  const cat = sheet.cats.find((c) => c.id === tab);
  // 電腦右邊的預覽：在填「全家共用」時，看第一隻
  const shown = cat ?? sheet.cats[0];
  return (
    <div className="cs-fill">
      <Tabs sheet={sheet} tab={tab} urls={p.urls} onTab={p.onTab} onAdd={p.onAdd} />
      <div className="cs-cols">
        <div className="cs-form" role="tabpanel" id="cs-panel" aria-labelledby={`cs-tab-${tab}`}>
          {cat ? <CatForm key={cat.id} {...p} cat={cat} /> : <HomeForm {...p} />}
        </div>
        <Preview sheet={sheet} id={shown.id} url={shown.photoId ? (p.urls[shown.photoId] ?? null) : null} />
      </div>
      <div className="cs-bar">
        <p role="status">{p.saved ? "邊填邊存在這台裝置" : "這個瀏覽器不讓網頁存東西，關掉就會不見"}</p>
        <button type="button" className="cs-btn cs-btn-main" onClick={p.onDone}>
          看成品
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

// ─── 上面那排：每隻貓、加一隻、全家共用 ───────────────────────
export function Tabs({ sheet, tab, urls, onTab, onAdd }: {
  sheet: Sheet; tab: Tab; urls: Record<string, string>; onTab: (t: Tab) => void; onAdd?: () => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 選到的那格如果在畫面外，捲進來
    const el = row.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    const box = row.current;
    if (el && box) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.clientWidth) / 2, behavior: "instant" });
  }, [tab, sheet.cats.length]);
  const ids = [...sheet.cats.map((c) => c.id), ...(onAdd ? [HOME_TAB] : [])];
  function keys(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = ids[(ids.indexOf(tab) + step + ids.length) % ids.length];
    onTab(next);
    requestAnimationFrame(() => document.getElementById(`cs-tab-${next}`)?.focus());
  }
  return (
    <div className="cs-tabs">
      <div className="cs-tabrow" ref={row}>
        <div role="tablist" aria-label={onAdd ? "要填哪一張" : "看哪一隻"} onKeyDown={keys}>
          {sheet.cats.map((c, i) => {
            const t = twin(sheet.cats, c.id);
            return (
              <button
                key={c.id} type="button" role="tab" id={`cs-tab-${c.id}`} aria-controls="cs-panel" aria-selected={c.id === tab} tabIndex={c.id === tab ? 0 : -1}
                className="cs-tab" onClick={() => onTab(c.id)}
              >
                <CatPic url={c.photoId ? (urls[c.photoId] ?? null) : null} coat={c.coat} crop={c.crop} alt="" />
                <span className="cs-tabname">{catName(c) || (sheet.cats.length > 1 ? `第 ${i + 1} 隻` : "我家的貓")}</span>
                {t && <small>第 {t.no} 隻</small>}
              </button>
            );
          })}
          {onAdd && (
            <button
              type="button" role="tab" id={`cs-tab-${HOME_TAB}`} aria-controls="cs-panel" aria-selected={tab === HOME_TAB} tabIndex={tab === HOME_TAB ? 0 : -1}
              className="cs-tab cs-tab-home" onClick={() => onTab(HOME_TAB)}
            >
              <Icon id="home" size={24} paper="var(--tab)" />
              <span className="cs-tabname">全家共用</span>
            </button>
          )}
        </div>
        {onAdd && sheet.cats.length < MAX_CATS && (
          <button type="button" className="cs-tab cs-tab-add" onClick={onAdd}>
            <Plus size={20} aria-hidden="true" />
            加一隻
          </button>
        )}
      </div>
    </div>
  );
}

// ─── 一隻貓 ───────────────────────────────────────────
function CatForm({ cat, sheet, urls, reading, photoError, onCat, onPhoto, onAdd, onRemove, onTab }: FillProps & { cat: Cat }) {
  const set = (change: Partial<Cat>) => onCat(cat.id, (c) => ({ ...c, ...change }));
  const [moving, setMoving] = useState(false);
  const [gone, setGone] = useState<Gone | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const url = cat.photoId ? (urls[cat.photoId] ?? null) : null;
  const busy = reading.has(cat.id);
  const err = photoError?.cat === cat.id ? photoError.text : "";
  const others = sheet.cats.filter((c) => c.id !== cat.id && mealsOf(c).length > 0);
  const eats = mealsOf(cat).length > 0;
  const name = catName(cat) || "這隻";
  const same = twin(sheet.cats, cat.id);

  function pick(k: WarnKind) {
    onCat(cat.id, (c) => {
      // 自己寫的可以好幾條，現成的每種一條
      if (c.warns.length >= MAX_WARNS || (k !== "own" && c.warns.some((w) => w.kind === k))) return c;
      return { ...c, warns: [...c.warns, { id: newId(), kind: k, text: WARN_KINDS[k].text, tip: WARN_KINDS[k].tip }] };
    });
  }

  return (
    <>
      <section className="cs-card" aria-label="照片和名字">
        <div className="cs-who">
          <div className="cs-shot">
            {moving && url ? (
              <Mover url={url} cat={cat} onCat={onCat} />
            ) : (
              <button type="button" className="cs-shotbtn" onClick={() => file.current?.click()} aria-label={url ? "換一張照片" : "放照片"} aria-busy={busy}>
                <CatPic url={url} coat={cat.coat} crop={cat.crop} alt="" />
                {!url && (
                  <span className="cs-shotadd">
                    <Camera size={22} aria-hidden="true" />
                    放照片
                  </span>
                )}
                {busy && <span className="cs-shotadd cs-shotbusy">打開中…</span>}
              </button>
            )}
            <input
              ref={file} id={`cs-file-${cat.id}`} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = ""; // 同一張可以再選一次
                if (!f) return;
                setMoving(false);
                onPhoto(cat.id, f);
              }}
            />
            {url && (
              <div className="cs-shottools">
                <button type="button" className="cs-mini" aria-pressed={moving} onClick={() => setMoving(!moving)}>
                  {moving ? <Check size={16} aria-hidden="true" /> : <Move size={16} aria-hidden="true" />}
                  {moving ? "好了" : "調位置"}
                </button>
                <button type="button" className="cs-mini" onClick={() => file.current?.click()}>
                  <ImagePlus size={16} aria-hidden="true" />
                  換一張
                </button>
                <button type="button" className="cs-mini" onClick={() => { setMoving(false); set({ photoId: null, crop: FULL_CROP }); }}>
                  <X size={16} aria-hidden="true" />
                  不用照片
                </button>
              </div>
            )}
          </div>
          <div className="cs-whotext">
            <Line id="cs-name" label="貓的名字" value={cat.name} max={MAX.name} placeholder={houseName(cat.coat)} onChange={(name) => set({ name })} />
            {same && <p className="cs-hint">有 {same.of} 隻都叫{name}，圖上會寫「這是第 {same.no} 隻」。放照片，保母才分得出來。</p>}
            <Area id="cs-look" label="怎麼認出牠" value={cat.look} max={MAX.look} placeholder={COATS[cat.coat].look} onChange={(look) => set({ look })} warn={lockIn(cat.name, cat.look)} />
          </div>
        </div>
        {err && <p className="cs-alert" role="alert">{err}</p>}
        {!url && (
          <div className="cs-coats" role="radiogroup" aria-label="沒照片就先選一隻像的">
            <span>沒照片？先選一隻像的</span>
            {COAT_IDS.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={cat.coat === id} aria-label={COATS[id].label} title={COATS[id].label} onClick={() => set({ coat: id })}>
                <CatPic url={null} coat={id} crop={FULL_CROP} alt="" />
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="cs-card" aria-labelledby="cs-h-meals">
        <h2 id="cs-h-meals" className="cs-h2 cs-sign"><Icon id="clock" size={26} paper="#fff" />幾點餵，餵多少</h2>
        {!eats && others.length > 0 && (
          <div className="cs-copy">
            {others.slice(0, 3).map((o) => (
              <button key={o.id} type="button" className="cs-mini" onClick={() => set({ meals: mealsOf(o).map((m) => ({ ...m, id: newId() })) })}>
                跟{catName(o) || `第 ${sheet.cats.indexOf(o) + 1} 隻`}吃一樣
              </button>
            ))}
          </div>
        )}
        <ol className="cs-meals">
          {cat.meals.map((m, i) => {
            const edit = (change: Partial<typeof m>) => onCat(cat.id, (c) => ({ ...c, meals: c.meals.map((x) => (x.id === m.id ? { ...x, ...change } : x)) }));
            return (
              <li key={m.id}>
                <div className="cs-field cs-time">
                  <label className="cs-label" htmlFor={`cs-t-${m.id}`}>幾點</label>
                  <input id={`cs-t-${m.id}`} type="time" className="cs-input" value={m.time} onChange={(e) => edit({ time: e.target.value.slice(0, 5) })} />
                </div>
                <Line label="吃什麼" value={m.food} max={MAX.food} placeholder={i ? "乾糧" : "主食罐"} onChange={(food) => edit({ food })} />
                <Line label="多少" value={m.amount} max={MAX.amount} placeholder={i ? "平平一匙" : "半罐，加一點溫水"} onChange={(amount) => edit({ amount })} />
                {cat.meals.length > 1 && (
                  <button
                    type="button" className="cs-x" aria-label={`刪掉第 ${i + 1} 餐`}
                    onClick={() => {
                      onCat(cat.id, (c) => ({ ...c, meals: c.meals.length > 1 ? c.meals.filter((x) => x.id !== m.id) : c.meals }));
                      setGone(m.time || m.food || m.amount ? { meal: m, at: i } : null);
                    }}
                  >
                    <X size={20} aria-hidden="true" />
                  </button>
                )}
                {lockIn(m.food, m.amount)}
              </li>
            );
          })}
        </ol>
        {gone?.meal && cat.meals.length < MAX_MEALS && (
          <Undo what={[mealTime(gone.meal), gone.meal.food, gone.meal.amount].filter(Boolean).join(" ")} onBack={() => { onCat(cat.id, (c) => putBack(c, gone)); setGone(null); }} />
        )}
        {cat.meals.length < MAX_MEALS ? (
          <button type="button" className="cs-btn cs-btn-line" onClick={() => onCat(cat.id, (c) => (c.meals.length < MAX_MEALS ? { ...c, meals: [...c.meals, newMeal(c.meals[c.meals.length - 1])] } : c))}>
            <Plus size={18} aria-hidden="true" />
            再一餐
          </button>
        ) : (
          <p className="cs-hint">最多 {MAX_MEALS} 餐。</p>
        )}
      </section>

      <section className="cs-card cs-danger" aria-labelledby="cs-h-warns">
        <h2 id="cs-h-warns" className="cs-h2 cs-sign">個性警告</h2>
        <p className="cs-hint">點一個像{name}的，再改成牠的版本。<span className="cs-keep">最多 {MAX_WARNS} 條。</span></p>
        <div className="cs-kinds">
          {WARN_IDS.map((k) => {
            const on = k !== "own" && cat.warns.some((w) => w.kind === k);
            return (
              <button key={k} type="button" disabled={on || cat.warns.length >= MAX_WARNS} data-on={on || undefined} onClick={() => pick(k)}>
                <Diamond id={k} />
                {WARN_KINDS[k].label}
              </button>
            );
          })}
        </div>
        <ol className="cs-warns">
          {cat.warns.map((w, i) => {
            const edit = (change: Partial<typeof w>) => onCat(cat.id, (c) => ({ ...c, warns: c.warns.map((x) => (x.id === w.id ? { ...x, ...change } : x)) }));
            return (
              <li key={w.id}>
                <Diamond id={w.kind} />
                <div>
                  <Area label={`第 ${i + 1} 條：牠會怎樣`} hideLabel rows={1} value={w.text} max={MAX.warn} placeholder="牠會怎樣？" onChange={(text) => edit({ text: text.replace(/\n/g, "") })} />
                  <div className="cs-tip">
                    <span aria-hidden="true">破解</span>
                    <Area label={`第 ${i + 1} 條：保母怎麼破解`} hideLabel rows={1} value={w.tip} max={MAX.tip} placeholder="保母該怎麼辦？沒有也可以" onChange={(tip) => edit({ tip: tip.replace(/\n/g, "") })} />
                  </div>
                  {lockIn(w.text, w.tip)}
                  {(hasContact(w.text, sheet.home) || hasContact(w.tip, sheet.home)) && (
                    <p className="cs-alert" role="alert">這條可能會被拿去曬。電話寫到「全家共用」就好。</p>
                  )}
                  {(hasAddress(w.text) || hasAddress(w.tip)) && <p className="cs-alert" role="alert">這條可能會被拿去曬。這裡好像有住址，先拿掉。</p>}
                </div>
                <button type="button" className="cs-x" aria-label={`刪掉第 ${i + 1} 條警告`} onClick={() => { onCat(cat.id, (c) => ({ ...c, warns: c.warns.filter((x) => x.id !== w.id) })); setGone(w.text || w.tip ? { warn: w, at: i } : null); }}>
                  <X size={20} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
        {gone?.warn && cat.warns.length < MAX_WARNS && <Undo what={gone.warn.text || gone.warn.tip} onBack={() => { onCat(cat.id, (c) => putBack(c, gone)); setGone(null); }} />}
      </section>

      <section className="cs-card" aria-label="躲哪裡和注意事項">
        <Area id="cs-hide" label="平常躲在哪裡" value={cat.hide} max={MAX.hide} placeholder="主臥床底下最裡面。衣櫃沒關好也會進去。" onChange={(hide) => set({ hide })} warn={lockIn(cat.hide)} />
        <Area id="cs-care" label="這隻要注意的事" hint="吃藥、過敏、不能吃什麼，都寫這裡。你寫什麼，圖上就印什麼。" value={cat.care} max={MAX.care} placeholder="陽台紗窗別開，牠會自己推。藍色碗是牠的。" onChange={(care) => set({ care })} warn={lockIn(cat.care)} />
      </section>

      <div className="cs-next">
        {sheet.cats.length < MAX_CATS && (
          <button type="button" className="cs-btn cs-btn-line" onClick={onAdd}>
            <Plus size={18} aria-hidden="true" />
            再加一隻貓
          </button>
        )}
        <button type="button" className="cs-btn cs-btn-line" onClick={() => onTab(HOME_TAB)}>
          接著填全家共用的
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        {sheet.cats.length > 1 && (
          <button type="button" className="cs-text" onClick={() => onRemove(cat.id)}>
            <Trash2 size={17} aria-hidden="true" />
            刪掉{same ? `第 ${same.no} 隻${name}` : name}
          </button>
        )}
      </div>
    </>
  );
}

// ─── 不小心刪掉，放得回來 ─────────────────────────────────
type Gone = { meal?: Meal; warn?: Warn; at: number };
const mealTime = (m: Meal) => { const t = sayTime(m.time); return t ? `${t.part} ${t.clock}` : ""; };
function putBack(c: Cat, g: Gone): Cat {
  const into = <T extends { id: string }>(list: T[], x: T | undefined, max: number) =>
    !x || list.length >= max || list.some((y) => y.id === x.id) ? list : [...list.slice(0, g.at), x, ...list.slice(g.at)];
  return { ...c, meals: into(c.meals, g.meal, MAX_MEALS), warns: into(c.warns, g.warn, MAX_WARNS) };
}
function Undo({ what, onBack }: { what: string; onBack: () => void }) {
  const back = useRef<HTMLButtonElement>(null);
  // 剛按的叉叉不見了，鍵盤的位置接到這裡
  useEffect(() => back.current?.focus({ preventScroll: true }), [what]);
  return (
    <p className="cs-undo" role="status">
      <span>刪掉了「{what}」。</span>
      <button ref={back} type="button" className="cs-mini" onClick={onBack}>放回來</button>
    </p>
  );
}

// ─── 拖照片 ───────────────────────────────────────────
function Mover({ url, cat, onCat }: { url: string; cat: Cat; onCat: FillProps["onCat"] }) {
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<{ id: number; x: number; y: number } | null>(null);
  const size = useRef<{ w: number; h: number } | null>(null);
  useEffect(() => {
    let live = true;
    photoArt(url).then((a) => { if (live) size.current = { w: a.w, h: a.h }; }, () => {});
    return () => { live = false; };
  }, [url]);

  /** 移動多少個畫面像素。先把中心點收到真正的邊界內，拖過頭再拖回來才不會卡一段 */
  function shift(dx: number, dy: number) {
    const s = size.current;
    const w = box.current?.clientWidth;
    if (!s || !w) return;
    onCat(cat.id, (c) => {
      const { sx, sy, side } = cropBox(c.crop, s.w, s.h);
      const k = side / w;
      const at = (p: number, len: number) => Math.min(1, Math.max(0, p / len));
      const next = cropBox({ ...c.crop, x: at(sx + side / 2 - dx * k, s.w), y: at(sy + side / 2 - dy * k, s.h) }, s.w, s.h);
      return { ...c, crop: { ...c.crop, x: (next.sx + side / 2) / s.w, y: (next.sy + side / 2) / s.h } };
    });
  }
  const zoom = (v: number) => onCat(cat.id, (c) => ({ ...c, crop: { ...c.crop, zoom: Math.min(4, Math.max(1, v)) } }));

  return (
    <div className="cs-mover">
      <div
        ref={box} className="cs-moverbox" tabIndex={0} role="group" aria-label="拖曳照片，或用方向鍵移動"
        onPointerDown={(e) => {
          if (from.current) return;
          from.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 手指已經離開 */ }
        }}
        onPointerMove={(e) => {
          const f = from.current;
          if (!f || f.id !== e.pointerId) return;
          shift(e.clientX - f.x, e.clientY - f.y);
          from.current = { id: f.id, x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => { from.current = null; }}
        onPointerCancel={() => { from.current = null; }}
        onLostPointerCapture={() => { from.current = null; }}
        onKeyDown={(e) => {
          const d = ({ ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] } as Record<string, [number, number]>)[e.key];
          if (!d) return;
          e.preventDefault();
          shift(...d);
        }}
      >
        <CatPic url={url} coat={cat.coat} crop={cat.crop} alt="" />
      </div>
      <div className="cs-zoom">
        <button type="button" className="cs-x" aria-label="縮小" onClick={() => zoom(cat.crop.zoom - 0.25)}><Minus size={18} aria-hidden="true" /></button>
        <input type="range" min={1} max={4} step={0.05} value={cat.crop.zoom} aria-label="放大照片" onChange={(e) => zoom(Number(e.target.value))} />
        <button type="button" className="cs-x" aria-label="放大" onClick={() => zoom(cat.crop.zoom + 0.25)}><Plus size={18} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

// ─── 全家共用 ─────────────────────────────────────────
const CALLS = ["找不到牠", "沒吃飯", "一直吐", "沒上廁所"];

function HomeForm({ sheet, onHome, onWipe }: FillProps) {
  const h = sheet.home;
  const who = (key: "me" | "backup" | "vet", title: string, name: string, phone: string, auto?: string) => {
    const edit = (change: Partial<Contact>) => onHome({ [key]: { ...h[key], ...change } });
    return (
      <fieldset className="cs-person">
        <legend className="cs-label">{title}</legend>
        <Line label="怎麼稱呼" hideLabel value={h[key].name} max={MAX.contact} placeholder={name} onChange={(v) => edit({ name: v })} />
        <Line id={key === "me" ? "cs-me" : undefined} label={`${title}的電話`} hideLabel value={h[key].phone} max={MAX.phone} placeholder={phone} inputMode="tel" autoComplete={auto} onChange={(v) => edit({ phone: v })} />
        {lockIn(h[key].name, h[key].phone)}
      </fieldset>
    );
  };
  function addCall(t: string) {
    const now = h.call.trim();
    onHome({ call: now ? `${now.replace(/[。、，]$/, "")}、${t}` : t });
  }
  return (
    <>
      <p className="cs-lead">這裡只填一次，{sheet.cats.length > 1 ? `${sheet.cats.length} 隻貓的單子` : "每隻貓的單子"}上都會有。</p>
      <p className="cs-lock"><LockIcon />別寫門鎖密碼和地址，鑰匙放哪也別寫。</p>

      <section className="cs-card" aria-labelledby="cs-h-days">
        <h2 id="cs-h-days" className="cs-h2 cs-sign">要麻煩人家哪幾天</h2>
        <div className="cs-days">
          <div className="cs-field">
            <label className="cs-label" htmlFor="cs-from">從哪天</label>
            <input id="cs-from" type="date" className="cs-input" value={h.from} max="9999-12-31" onChange={(e) => onHome({ from: e.target.value })} />
          </div>
          <div className="cs-field">
            <label className="cs-label" htmlFor="cs-to">到哪天</label>
            <input id="cs-to" type="date" className="cs-input" value={h.to} max="9999-12-31" onChange={(e) => onHome({ to: e.target.value })} />
          </div>
        </div>
        {datesWrong(h) && <p className="cs-alert" role="alert">到哪天比從哪天還早，看一下是不是填反了。</p>}
      </section>

      <section className="cs-card" aria-label="水、貓砂和東西放哪">
        <Area id="cs-water" label="水碗" value={h.water} max={MAX.water} placeholder="客廳、廚房各一碗，每天倒掉換新的。" onChange={(water) => onHome({ water })} warn={lockIn(h.water)} />
        <Area id="cs-litter" label="貓砂" value={h.litter} max={MAX.litter} placeholder="每天鏟一次，鏟子掛在砂盆旁邊。" onChange={(litter) => onHome({ litter })} warn={lockIn(h.litter)} />
        <Area id="cs-stuff" label="東西放哪" value={h.stuff} max={MAX.stuff} placeholder="罐頭在廚房左邊櫃子，外出籠在鞋櫃上面。" onChange={(stuff) => onHome({ stuff })} warn={lockIn(h.stuff)} />
      </section>

      <section className="cs-card" aria-labelledby="cs-h-call">
        <h2 id="cs-h-call" className="cs-h2 cs-sign"><Icon id="phone" size={26} />出狀況找誰</h2>
        {who("me", "先找你", "你的名字", "你的電話", "tel")}
        {who("backup", "你沒接就找", "例如隔壁鄰居", "電話")}
        {who("vet", "常去的動物醫院", "醫院名字", "電話")}
        <Area id="cs-call" label="什麼事要馬上打給你" value={h.call} max={MAX.call} placeholder="一整天沒看到牠。" onChange={(call) => onHome({ call })} warn={lockIn(h.call)} />
        <div className="cs-copy" role="group" aria-label="點一下加進去">
          {CALLS.map((t) => (
            <button key={t} type="button" className="cs-mini" disabled={h.call.includes(t) || h.call.length + t.length + 1 > MAX.call} onClick={() => addCall(t)}>
              <Plus size={15} aria-hidden="true" />
              {t}
            </button>
          ))}
        </div>
      </section>

      <div className="cs-next">
        <button type="button" className="cs-text" onClick={onWipe}>
          <Trash2 size={17} aria-hidden="true" />
          全部清掉，連照片一起
        </button>
      </div>
    </>
  );
}

export function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <rect x="4" y="10.5" width="16" height="11" rx="2.5" fill="currentColor" />
      <path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3" />
      <path d="M3 3l18 19" stroke="var(--strike)" strokeWidth="3" />
    </svg>
  );
}

// ─── 電腦版右邊的即時預覽 ──────────────────────────────────
function Preview({ sheet, id, url }: { sheet: Sheet; id: string; url: string | null }) {
  const [wide, setWide] = useState(false);
  const spot = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(cardOf(sheet, id));
  useEffect(() => {
    const q = window.matchMedia("(min-width: 1024px)");
    const see = () => setWide(q.matches);
    see();
    q.addEventListener("change", see);
    return () => q.removeEventListener("change", see);
  }, []);
  useEffect(() => {
    if (!wide) return;
    let live = true;
    const t = setTimeout(async () => {
      const d = cardOf(sheet, id);
      if (!d) return;
      try {
        await signFontReady();
        const art = url ? await photoArt(url) : await coatArt(d.coat);
        if (!live || !spot.current) return;
        const cv = drawPhone(d, art, 0.7);
        spot.current.querySelectorAll("canvas").forEach(freeCanvas);
        spot.current.replaceChildren(cv);
      } catch {
        // 預覽畫不出來不影響填寫，成品那頁會再說一次
      }
    }, 180);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // key 就是這張會用到的全部內容
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wide, key, url]);
  if (!wide) return null;
  return (
    <aside className="cs-live" aria-hidden="true">
      <div ref={spot} />
    </aside>
  );
}
