// 蓋到一半離開、重新整理、從 LINE 換到外面的瀏覽器，章都要還在。
import { FULL, countOf, decode, editsKey, emptyCard, encode, press, tidy, type Card, type Sent, type Talk } from "./rules";
import { DECK_IDS, type DeckId } from "./decks";

export const STORAGE_KEY = "bingo:v1";

export type State = {
  /** 讀完存檔才開始收點擊 */
  ready: boolean;
  deck: DeckId;
  cards: Record<DeckId, Card>;
  /** 朋友傳來的那張。apart：題目跟我的不一樣，另外開一張蓋，不要蓋掉我自己寫的 */
  friend: (Sent & { apart: boolean; marks2: number }) | null;
  talk: Talk;
  /** 剛剛整張清掉的，可以救回來 */
  undo: { deck: DeckId; card: Card } | null;
};

const HELLO = "中了就點一下，我幫你蓋章。";
const hello = (id: number, say: string): Talk => ({ id, kind: "hello", names: [], say, cell: null, fresh: [] });

export const START: State = {
  ready: false,
  deck: "work",
  cards: { work: emptyCard(), cat: emptyCard(), taiwan: emptyCard(), mine: emptyCard() },
  friend: null,
  talk: hello(0, HELLO),
  undo: null,
};

export const isApart = (s: State) => !!s.friend?.apart && s.friend.deck === s.deck;
/** 現在畫面上這張 */
export function cardNow(s: State): Card {
  return isApart(s) ? { marks: s.friend!.marks2, edits: s.friend!.edits } : s.cards[s.deck];
}
function withCard(s: State, card: Card): State {
  return isApart(s) ? { ...s, friend: { ...s.friend!, marks2: card.marks } } : { ...s, cards: { ...s.cards, [s.deck]: card } };
}

function greet(s: State): string {
  const card = cardNow(s);
  const f = s.friend?.deck === s.deck ? s.friend : null;
  if (f && !f.marks && s.deck === "mine") return "朋友寫了一張賓果給你。中了就點一下。";
  if (f) return f.marks ? `朋友中了 ${countOf(f.marks)} 格。換你蓋，看你們一起中哪幾格。` : "朋友一格都沒中。換你試試看。";
  if (s.deck === "mine" && Object.keys(card.edits).length === 0) return "這張是空的。點一格，寫一件今年的小事。";
  return card.marks ? `上次蓋了 ${countOf(card.marks)} 格，繼續。` : HELLO;
}

export type Action =
  | { type: "load"; saved: unknown; hash: string }
  | { type: "press"; cell: number }
  | { type: "deck"; deck: DeckId }
  | { type: "write"; cell: number; text: string }
  | { type: "fill"; texts: string[] }
  | { type: "clear" }
  | { type: "blank" }
  | { type: "undo" }
  | { type: "white" }
  | { type: "leave" };

export function reduce(s: State, a: Action): State {
  const id = s.talk.id + 1;
  const note = (n: State, say: string): State => ({ ...n, talk: { ...hello(id, say), kind: "note" } });
  switch (a.type) {
    case "load": {
      // 玩到一半又點了別人的連結：以畫面上的為準，存檔可能根本寫不進去
      const raw = (s.ready ? JSON.parse(toSave(s)) : a.saved && typeof a.saved === "object" ? a.saved : {}) as { deck?: unknown; cards?: Record<string, unknown>; guest?: { key?: unknown; marks?: unknown }; joined?: unknown };
      const cards = Object.fromEntries(DECK_IDS.map((d) => [d, tidy(d, raw.cards?.[d] as Card)])) as Record<DeckId, Card>;
      let deck = DECK_IDS.find((d) => d === raw.deck) ?? "work";
      let friend: State["friend"] = null;
      let undo: State["undo"] = null;
      const m = /^#(c|m)=([^&]*)(?:&c=([^&]*))?/.exec(a.hash);
      const sent = m ? decode(m[2]) : null;
      if (sent && m![1] === "m") {
        deck = sent.deck;
        const old = cards[deck];
        cards[deck] = { marks: sent.marks, edits: sent.edits };
        // 萬一這條網址是別人不小心傳來的，原本那張還救得回來
        if ((old.marks || editsKey(old.edits)) && encode({ deck, ...old }) !== encode(sent)) undo = { deck, card: old };
        // 正在跟朋友比的話，朋友那張也一起帶過來
        const pal = m![3] ? decode(m![3]) : null;
        if (pal?.deck === deck) friend = { ...pal, apart: false, marks2: 0 };
      } else if (sent) {
        deck = sent.deck;
        const key = encode({ ...sent, marks: 0 });
        // joined：本來就是同一份題目，跟朋友一起蓋到一半才改了幾格，還是我自己那張
        const apart = editsKey(sent.edits) !== editsKey(cards[deck].edits) && raw.joined !== key;
        const mine = raw.guest?.key === key ? tidy(deck, { marks: raw.guest.marks, edits: sent.edits }).marks : 0;
        friend = { ...sent, apart, marks2: apart ? mine : 0 };
      }
      const n: State = { ...s, ready: true, deck, cards, friend, undo };
      return { ...n, talk: hello(id, greet(n)) };
    }
    case "press": {
      const card = cardNow(s);
      const r = press(s.deck, card, a.cell, id);
      const n = r.card === card ? s : withCard(s, r.card);
      const f = s.friend?.deck === s.deck ? s.friend : null;
      const met = f && r.talk.kind === "stamp" && (f.marks & (1 << a.cell)) !== 0 && editsKey(f.edits) === editsKey(cardNow(n).edits);
      if (r.talk.kind === "note" && isApart(s)) return { ...n, talk: { ...r.talk, say: "這格朋友沒有寫，先跳過。" } };
      return { ...n, undo: null, talk: met ? { ...r.talk, say: `你朋友也中這格。${r.talk.say}` } : r.talk };
    }
    case "deck": {
      const n: State = { ...s, deck: a.deck, undo: null };
      return { ...n, talk: hello(id, greet(n)) };
    }
    case "write": {
      const card = cardNow(s);
      const edits = { ...card.edits };
      if (a.text) edits[a.cell] = a.text;
      else delete edits[a.cell];
      // 空白格不能有章
      const n = withCard(s, tidy(s.deck, { marks: card.marks, edits }));
      if (card.edits[a.cell] === edits[a.cell]) return note(n, "好，照舊。");
      const kept = (card.marks & (1 << a.cell)) !== 0;
      return note({ ...n, undo: null }, !a.text ? (s.deck === "mine" ? "這格清空了。" : "好，換回原本的。") : kept ? "改好了，章還在。" : "寫好了。中了就點下去。");
    }
    case "fill": {
      const card = cardNow(s);
      const edits = { ...card.edits };
      const texts = [...a.texts];
      for (let i = 0; i < 25 && texts.length; i++) if (!edits[i]) edits[i] = texts.shift()!;
      return note({ ...withCard(s, { ...card, edits }), undo: { deck: s.deck, card } }, "幫你填滿了。不喜歡的那格，自己改掉。");
    }
    case "clear": {
      const card = cardNow(s);
      return note({ ...withCard(s, { ...card, marks: 0 }), undo: { deck: s.deck, card } }, "章都拿掉了，重新做人。");
    }
    case "blank": {
      const card = cardNow(s);
      return note({ ...withCard(s, emptyCard()), undo: { deck: s.deck, card } }, s.deck === "mine" ? "整張清空了。" : "格子都換回原本的了。");
    }
    case "undo":
      if (!s.undo || s.undo.deck !== s.deck) return s;
      return note({ ...withCard(s, s.undo.card), undo: null }, "救回來了。");
    case "white":
      return note(s, "還是白紙。先點一格，寫一件今年的小事。");
    case "leave": {
      const n: State = { ...s, friend: null, undo: null };
      return { ...n, talk: hello(id, greet(n)) };
    }
  }
}

/** 要存進手機的樣子 */
export function toSave(s: State): string {
  const f = s.friend;
  const key = f && encode({ deck: f.deck, edits: f.edits, marks: 0 });
  return JSON.stringify({ deck: s.deck, cards: s.cards, ...(f?.apart ? { guest: { key, marks: f.marks2 } } : f ? { joined: key } : {}) });
}

export const isFull = (marks: number) => marks === FULL;
