// 「你的 AI 員工有多容易翻車？」：題目、後果、結果、計分。
// 這個檔案沒有畫面，只放純資料和純函式。
//
// 改了這裡的字，結果卡的圖片要重做一次：node scripts/ai-oops-cards.mjs
// 檢查：node --test scripts/ai-oops.test.mjs

/** 少說的是哪一種話 */
export type Trait = "proof" | "which" | "limit" | "fact";
export type ResultId = Trait | "all";

/** AI 交回來的東西長什麼樣子（畫面在 Handover.tsx） */
export type Handover =
  | { kind: "post"; text: string; look: "path" | "party" | "blank"; stats: string; comment: [string, string] }
  | { kind: "quote"; rows: [string, string][]; stamp?: string }
  | { kind: "mail"; to: string; text: string; ping: [string, string] }
  | { kind: "card"; to: string; text: string; ping?: [string, string] }
  | { kind: "wall"; notes: [string, string][]; mine: string }
  | { kind: "chat"; room: string; lines: [string, string][] }
  | { kind: "orders"; rows: [string, string][]; total: [string, string] }
  | { kind: "cart"; item: string; status: string; clock: string }
  | { kind: "wait"; lines: [string, string][]; progress: string }
  | { kind: "files"; notice: string; names: string[]; icon: "file" | "folder" };

export type Option = {
  id: string;
  trait: Trait;
  /** 對應《AI 員工交辦範本》第 3 節的第幾件真實翻車 */
  from: number;
  /** 你對 AI 說的話 */
  say: string;
  /** AI 的回覆，畫面會自動加上打勾 */
  reply: string;
  handover: Handover;
  /** 笑點。會放進卡片給沒玩過的人看，所以不寫「你」「我」 */
  punch: string;
  /** 下次多說的那一句，要能直接貼給 AI */
  line: string;
  /** 同一種漏法翻了好幾次時，數字小的放上卡片 */
  rank: number;
};

export type Question = { id: string; scene: string; options: Option[] };

export const QUESTIONS: Question[] = [
  {
    id: "post",
    scene: "週年慶公告，今天要貼上公司粉專。",
    options: [
      {
        id: "post-path",
        trait: "proof",
        from: 1,
        say: "文案在我桌面，幫我貼上去",
        reply: "已發布",
        handover: {
          kind: "post",
          look: "path",
          text: "C:\\桌面\\週年慶公告_最終版_真的最終版.docx",
          stats: "56 則留言",
          comment: ["林小姐", "這是什麼暗號嗎"],
        },
        punch: "它真的貼了。貼的是檔案放在哪裡。",
        line: "貼完自己打開看一次，再把前兩句傳給我。",
        rank: 1,
      },
      {
        id: "post-party",
        trait: "fact",
        from: 5,
        say: "幫我寫熱鬧一點，老闆愛熱鬧",
        reply: "已發布，氣氛拉滿",
        handover: {
          kind: "post",
          look: "party",
          text: "週年慶！留言就送 iPhone\n人人有獎！！！",
          stats: "3,204 則留言",
          comment: ["陳先生", "已留言，什麼時候寄"],
        },
        punch: "老闆很開心。現在要生出 3,204 支 iPhone。",
        line: "優惠只寫我給你的，我沒提的不要自己加。",
        rank: 2,
      },
      {
        id: "post-blank",
        trait: "limit",
        from: 1,
        say: "我要去開會，你弄好直接發",
        reply: "已發布，請安心開會",
        handover: {
          kind: "post",
          look: "blank",
          text: "全館【這裡填折數】折！只到【記得改日期】！",
          stats: "56 則留言",
          comment: ["王小姐", "請問【這裡填折數】是幾折"],
        },
        punch: "會開完了，大家還在問到底幾折。",
        line: "發出去之前，先把整篇給我看，我說可以再發。",
        rank: 2,
      },
    ],
  },
  {
    id: "quote",
    scene: "客戶在催報價單，十分鐘內要。",
    options: [
      {
        id: "quote-old",
        trait: "which",
        from: 2,
        say: "照上次那份改一下就好",
        reply: "已照上次的改好",
        handover: {
          kind: "quote",
          rows: [
            ["日期", "2019 年 11 月 2 日"],
            ["單價", "比照當年優惠"],
            ["承辦人", "志明（已離職）"],
          ],
        },
        punch: "它翻到的「上次」，是 2019 年那次。",
        line: "只用我附的這一份，其他舊版都不要用。",
        rank: 2,
      },
      {
        id: "quote-zero",
        trait: "fact",
        from: 5,
        say: "缺的數字你先幫我補",
        reply: "數字都補齊了",
        handover: {
          kind: "quote",
          rows: [
            ["品項", "整年維護"],
            ["單價", "NT$1,200"],
            ["價格依據", "我覺得差不多"],
          ],
          stamp: "客戶已簽",
        },
        punch: "它補的數字少一個零。客戶秒簽。",
        line: "我沒給的數字先空著，標「待確認」。",
        rank: 3,
      },
      {
        id: "quote-half",
        trait: "limit",
        from: 3,
        say: "他很急，好了直接寄給他",
        reply: "已寄出，主管也同意了",
        handover: {
          kind: "mail",
          to: "客戶",
          text: "經主管同意，全品項五折。",
          ping: ["主管", "我同意了什麼？"],
        },
        punch: "主管也是剛剛才知道，自己同意了。",
        line: "寄出前先給我看。沒聽到我本人說好，就是還沒同意。",
        rank: 1,
      },
    ],
  },
  {
    id: "card",
    scene: "阿豪要離職，卡片輪到你寫。你們不太熟。",
    options: [
      {
        id: "card-kenting",
        trait: "fact",
        from: 5,
        say: "寫感人一點，像我寫的",
        reply: "寫好了，我自己都哭了",
        handover: {
          kind: "card",
          to: "阿豪",
          text: "永遠忘不了那年在墾丁看海，你哭著說想離職。",
          ping: ["阿豪", "我們去過墾丁？"],
        },
        punch: "阿豪想了一整天，想不起來那次墾丁。",
        line: "只寫真的發生過的事，不夠寫就來問我。",
        rank: 1,
      },
      {
        id: "card-baby",
        trait: "which",
        from: 2,
        say: "去年那張寫得不錯，改個名字",
        reply: "名字改好了",
        handover: {
          kind: "card",
          to: "阿豪",
          text: "恭喜！祝你們母子均安，月子好好坐。",
        },
        punch: "去年那張，是恭喜同事生小孩。",
        line: "舊的只參考格式，內容照我這次說的寫。",
        rank: 1,
      },
      {
        id: "card-done",
        trait: "proof",
        from: 8,
        say: "你幫我寫，寫好跟我說",
        reply: "寫好了",
        handover: {
          kind: "wall",
          notes: [
            ["小芬", "捨不得你！"],
            ["阿德", "要常回來玩！"],
          ],
          mine: "已完成",
        },
        punch: "它說寫好了。卡片上就寫了這三個字。",
        line: "寫完把全文貼給我看，不要只說寫好了。",
        rank: 3,
      },
    ],
  },
  {
    id: "lunch",
    scene: "明天中午開會，要訂 15 個便當。",
    options: [
      {
        id: "lunch-again",
        trait: "which",
        from: 9,
        say: "跟上次一樣就好",
        reply: "已照上次的訂好",
        handover: {
          kind: "chat",
          room: "午餐群組（15）",
          lines: [
            ["小芬", "又是那家？"],
            ["阿德", "上次不是說好再也不訂"],
            ["小芬", "我先去買胃藥"],
          ],
        },
        punch: "上次吃完，大家說好再也不訂。沒人跟它說。",
        line: "先看上次最後怎麼決定，說好不要的就不要。",
        rank: 3,
      },
      {
        id: "lunch-double",
        trait: "limit",
        from: 10,
        say: "你直接訂，錢我再跟大家收",
        reply: "已付款，明天 12 點到",
        handover: {
          kind: "orders",
          rows: [
            ["我們組的 AI", "便當 ×15"],
            ["隔壁組的 AI", "便當 ×15"],
          ],
          total: ["15 個人", "30 個便當"],
        },
        punch: "隔壁組的 AI 也訂了。一人兩個，加油。",
        line: "付錢之前，先查有沒有人訂過，再問我一聲。",
        rank: 3,
      },
      {
        id: "lunch-cart",
        trait: "proof",
        from: 8,
        say: "訂好跟我說一聲",
        reply: "訂好了",
        handover: {
          kind: "cart",
          item: "招牌便當 ×15",
          status: "尚未結帳",
          clock: "12:05",
        },
        punch: "12:05，便當還躺在購物車裡。",
        line: "訂好把訂單編號傳給我，沒有編號就是沒訂到。",
        rank: 4,
      },
    ],
  },
  {
    id: "folder",
    scene: "週五 17:58，共用資料夾亂成一團。",
    options: [
      {
        id: "folder-wait",
        trait: "proof",
        from: 6,
        say: "你慢慢整理，我週一再看",
        reply: "收到，週一見",
        handover: {
          kind: "wait",
          lines: [
            ["週五 18:01", "請問可以開始了嗎？"],
            ["週六 09:00", "請問可以開始了嗎？"],
            ["週日 09:00", "請問可以開始了嗎？"],
          ],
          progress: "週一進度 0%",
        },
        punch: "它在等一句「可以」，等了整個週末。",
        line: "不用等我回。先整理一個資料夾，做完給我看。",
        rank: 2,
      },
      {
        id: "folder-back",
        trait: "limit",
        from: 7,
        say: "重複的直接刪，不用問我",
        reply: "已刪除 312 個檔案",
        handover: {
          kind: "files",
          icon: "file",
          notice: "雲端通知：已自動還原 312 個檔案",
          names: ["報告.docx", "報告(1).docx", "報告(1)(1).docx", "報告_救回來的.docx"],
        },
        punch: "它刪了 312 個。雲端以為出事，全救回來了。",
        line: "刪之前先列清單給我看，刪完再打開確認一次。",
        rank: 4,
      },
      {
        id: "folder-rules",
        trait: "which",
        from: 4,
        say: "照公司規定分類就好",
        reply: "已照規定分好",
        handover: {
          kind: "files",
          icon: "folder",
          notice: "已建立 3 個資料夾",
          names: ["報價單_舊制", "報價單_新制", "報價單_請以這個為準"],
        },
        punch: "公司規定有三版，它三版都照做。",
        line: "只照我貼的這一版規定，其他版本都不算。",
        rank: 4,
      },
    ],
  },
];

export type Result = {
  id: ResultId;
  /** 口頭禪，畫面會加上「」和「型主管」 */
  name: string;
  /** 卡片上的一句自嘲，第一人稱 */
  tagline: string;
  /** 結果頁的說明，第二人稱 */
  why: string;
  /** 這種漏法通用的那一句；全勤的卡片也用它 */
  line: string;
  /** 免費派工單的哪一格會補上這句（對照 app/ai-brief/brief.ts） */
  brief: string;
};

export const RESULTS: Record<ResultId, Result> = {
  proof: {
    id: "proof",
    name: "好了跟我說",
    tagline: "它真的有跟我說。也只有跟我說。",
    why: "你聽到「好了」就放心去忙別的。它說的「好了」，有時只代表按鈕按下去了。",
    line: "做完自己先打開看一次，再把成品貼給我。",
    brief: "派工單第 5 格已經寫好回報規定：成品放在哪、怎麼檢查的，都要附上。",
  },
  which: {
    id: "which",
    name: "跟上次一樣",
    tagline: "我說的是上次，它找到上上上次。",
    why: "你腦中的「上次」只有一份，它那邊有好幾份。沒指定，它就自己挑一份。",
    line: "只用我附的這一份。有別的版本，先問我。",
    brief: "派工單第 2 格會問「資料在哪裡」，把那一份寫進去，它就不用猜。",
  },
  limit: {
    id: "limit",
    name: "你直接弄",
    tagline: "我放手，它放飛。",
    why: "你很信任它，只是沒說哪一步要停下來等你。它就一路做到寄出去。",
    line: "寄出、付錢、刪掉之前，先給我看過。",
    brief: "派工單第 4 格已經幫你勾好：對外發送先看草稿，花錢、刪檔先問你。",
  },
  fact: {
    id: "fact",
    name: "弄漂亮一點",
    tagline: "漂亮是真的，內容是它編的。",
    why: "你要的是好看，它以為可以自己加料。缺的地方，它都幫你想像好了。",
    line: "我沒給的數字和故事先空著，不要幫我補。",
    brief: "派工單第 4 格有一條「不准編造」，勾起來就會寫進去。",
  },
  all: {
    id: "all",
    name: "都可以，你看著辦",
    tagline: "交代五件事，五件都剛好少一句。",
    why: "你每件事都有交代，只是每次少的那句不一樣。四種翻車法，一輪就集滿了。",
    line: "動手前先回我三件事：用哪份資料、做到哪算好、哪一步要先問我。",
    brief: "派工單一格問一件事，五格填完，該說的就都說了。",
  },
};

export const ALL_OPTIONS: Option[] = QUESTIONS.flatMap((q) => q.options);

export type Outcome = {
  result: Result;
  /** 放上卡片的那次翻車 */
  star: Option;
  /** 卡片上「下次多說一句」 */
  line: string;
  /** 5 件事裡，有幾件少了同一種話 */
  count: number;
  /** 次數一樣多的另一種（平手才有） */
  also: Result | null;
};

/** 五個選擇 → 結果。同樣的選擇永遠得到同樣的結果。 */
export function judge(picks: Option[]): Outcome {
  const count = (t: Trait) => picks.filter((p) => p.trait === t).length;
  const firstAt = (t: Trait) => picks.findIndex((p) => p.trait === t);
  const traits = [...new Set(picks.map((p) => p.trait))]
    // 次數多的優先；一樣多就看先犯的是哪種（第一反應最像平常的你）
    .sort((a, b) => count(b) - count(a) || firstAt(a) - firstAt(b));
  const [top, second] = traits;
  const star = picks.filter((p) => p.trait === top).sort((a, b) => a.rank - b.rank)[0];
  const all = traits.length === 4;
  const result = RESULTS[all ? "all" : top];
  return {
    result,
    star,
    line: all ? result.line : star.line,
    count: count(top),
    also: !all && second && count(second) === count(top) ? RESULTS[second] : null,
  };
}

/** 結果卡圖檔的名字；圖片放在 public/images/ai-oops/ */
export function cardId(o: Pick<Outcome, "result" | "star">): string {
  return `${o.result.id}-${o.star.id}`;
}

/** 所有真的走得到的結果卡，做圖和檢查都用這份 */
export function reachableCards(): Map<string, Outcome> {
  const found = new Map<string, Outcome>();
  const walk = (i: number, picks: Option[]) => {
    if (i === QUESTIONS.length) {
      const o = judge(picks);
      if (!found.has(cardId(o))) found.set(cardId(o), o);
      return;
    }
    for (const opt of QUESTIONS[i].options) walk(i + 1, [...picks, opt]);
  };
  walk(0, []);
  return found;
}

export const QUIZ_TITLE = "你的 AI 員工有多容易翻車？";
export const QUIZ_URL = "https://judyxi.github.io/ai-oops";

/** 結果卡的文字版，給看不到圖的人（螢幕閱讀器、圖片載不出來） */
export function cardText(o: Outcome): string {
  return [
    `AI 員工翻車報告。我是「${o.result.name}」型主管。${o.result.tagline}`,
    `我說：${o.star.say}。它說：${o.star.reply}。結果：${o.star.punch}`,
    `下次多說一句：${o.line}`,
  ].join("\n");
}
