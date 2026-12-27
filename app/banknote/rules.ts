// 破損鈔票試算規則。
// 依據《污損破損不適流通之紙幣及硬幣收兌標準》第 2～5、9、10 條，以及中央銀行公布的申請說明與注意事項。
// 官方規定有更新時：改這個檔的規則、白話說明和 CHECKED_ON，再跑 node --test scripts/banknote.test.mjs。

export const CHECKED_ON = "2026-12-27";

export const SOURCES = {
  law: {
    label: "《污損破損不適流通之紙幣及硬幣收兌標準》全文",
    by: "全國法規資料庫",
    url: "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0440005",
  },
  faq: {
    label: "民眾持有火焚或污破損新臺幣券幣該如何處理？",
    by: "中央銀行常見問答",
    url: "https://www.cbc.gov.tw/tw/cp-2138-101129-21166-1.html",
  },
  apply: {
    label: "民眾申請兌換污破損新臺幣券幣相關規定",
    by: "中央銀行",
    url: "https://www.cbc.gov.tw/tw/cp-704-57150-0D7A7-1.html",
  },
  notice: {
    label: "民眾申請兌換污破損新臺幣鈔券注意事項（PDF）",
    by: "中央銀行",
    url: "https://www.cbc.gov.tw/tw/dl-21555-ebb66cf995b7440a94164b4e66be4d67.html",
  },
  old: {
    label: "舊版新臺幣兌換",
    by: "中央銀行",
    url: "https://www.cbc.gov.tw/tw/cp-704-52538-CAEFA-1.html",
  },
} as const;
export type SourceKey = keyof typeof SOURCES;

export const DENOMS = [100, 200, 500, 1000, 2000] as const;
export type Denom = (typeof DENOMS)[number];

// 鈔票圖切成 20 × 10 格，一格剛好 0.5%；四分之三是 150 格，一半是 100 格。
export const COLS = 20;
export const ROWS = 10;
export const CELLS = COLS * ROWS;

export type Pieces =
  | "one" // 一張，缺角或破洞
  | "all" // 撕成幾片，全都在，拼得回一整張
  | "some" // 撕成幾片，拼得起來，但少了一些
  | "mismatch"; // 太碎，或拼不回同一張
export type Look =
  | "clear" // 看得清楚
  | "stained" // 髒了、燻黑，但簽章、號碼、文字和花紋還認得出來
  | "unclear"; // 看不出真假或有幾張
export type Cause = "accident" | "unsure" | "deliberate";

export interface NoteInput {
  denom: Denom;
  pieces: Pieces;
  look: Look;
  cause: Cause;
  /** 樣本券，或已經作廢的紙幣 */
  voided: boolean;
  /** 剩下幾格（0～CELLS）。null 代表黏成一團、燒成一疊，看不出剩多少 */
  kept: number | null;
}

export type Kind = "full" | "half" | "none" | "depends" | "appraisal";

export interface Basis {
  article: string;
  /** 這一條在講什麼，用白話寫 */
  says: string;
  source: SourceKey;
}

export interface Verdict {
  kind: Kind;
  /** 估算金額；要看銀行或鑑定結果時是 null，改看 low、high */
  amount: number | null;
  low: number;
  high: number;
  headline: string;
  reasons: string[];
  /** 估算可能不準的地方 */
  cautions: string[];
  basis: Basis[];
  steps: string[];
}

// 每一條的白話，畫面上會連到原文
const LAW = {
  sample: { article: "第 2 條第 1、2 款", says: "樣本券和已經作廢的鈔票，不能換。", source: "law" },
  deliberate: { article: "第 2 條第 3、4 款", says: "故意弄壞、剪掉、塗改、剝掉一面的，不能換。", source: "law" },
  under: { article: "第 2 條第 5 款", says: "剩不到一半，不能換。", source: "law" },
  mismatch: { article: "第 2 條第 6 款", says: "碎片拼起來對不上，不能換。", source: "law" },
  unclear: { article: "第 2 條第 7 款", says: "燒過、泡水、沾到油或顏料、腐蝕，弄到看不出真假，不能換。", source: "law" },
  threeQuarter: { article: "第 3 條第 1 款", says: "破了，但還有四分之三以上，換全額。", source: "law" },
  fit: { article: "第 3 條第 2 款", says: "破了，但每一片都拼得回去，換全額。", source: "law" },
  stained: { article: "第 3 條第 3 款", says: "髒了或燻黑，但簽章、號碼、文字和花紋還認得出來，換全額。", source: "law" },
  half: { article: "第 4 條", says: "有一半以上、不到四分之三，換一半。", source: "law" },
  appraisal: { article: "第 5 條", says: "用眼睛或一般機器看不出真假，要先送鑑定，再憑鑑定證明換。", source: "law" },
  fee: { article: "第 9 條", says: "申請鑑定，要照鑑定機關的規定付手續費。", source: "law" },
  tiny: { article: "注意事項第 1 點", says: "明顯不到一半，或碎到拼不成一張，不能換。", source: "notice" },
} as const satisfies Record<string, Basis>;

const STEPS_BANK = [
  "鈔票和碎片全部收好，保持原樣。先別剪、別刮，也先別用膠帶黏。",
  "帶鈔票和身分證，到任何一家臺灣銀行分行，說你要換破損鈔票。",
  "行員看得出真假和張數，就照規定直接換給你。",
];
const STEPS_APPRAISAL = [
  "保持原樣，別黏、別拆、別洗。夾在裡面的飾品、硬幣、外幣和其他紙張先拿出來；一碰就碎的先別動，直接問臺灣銀行。",
  "帶鈔票和身分證到臺灣銀行分行。行員看得出來就直接換；看不出來，會請你填申請書和聲明書，由銀行發文給中央印製廠。",
  "你自己把鈔票和申請書影本包好，親送或寄到中央印製廠（231062 新北市新店區安康路 3 段 235 號，電話 02-2215-6789 轉 213）。火燒過的，央行建議親自送，免得路上壓碎。",
  "鑑定完，中央銀行會算出能換多少，寄一份公文（核算函副本）給你。帶著它，回原來那家臺灣銀行領錢。",
];
const STEPS_NONE = [
  "先別丟。回去找缺的那幾片，找到了再算一次。",
  "想確認的話，把剩下的全部帶到臺灣銀行分行，請行員看。",
];

const FEE = "送鑑定可能要付手續費。條文寫照鑑定機關的規定收，央行公布的鈔票流程沒寫多少錢，送之前先打電話問。";

// 目測和手塗的誤差：離門檻 3 個百分點以內，就提醒另一種可能
const NEAR = 3;
const nearThreeQuarter = (k: number) => Math.abs(4 * k - 3 * CELLS) * 100 <= NEAR * 4 * CELLS;
const nearHalf = (k: number) => Math.abs(2 * k - CELLS) * 100 <= NEAR * 2 * CELLS;

export function percent(kept: number): string {
  return `${(kept * 100) / CELLS}%`;
}

export function money(n: number): string {
  return `${n.toLocaleString("en-US")} 元`;
}

/** 只看面積：四分之三以上全額、一半以上換一半、不到一半不能換。整數比較，等號算在「以上」。 */
export function byArea(kept: number): "full" | "half" | "none" {
  if (kept * 4 >= CELLS * 3) return "full";
  if (kept * 2 >= CELLS) return "half";
  return "none";
}

const worth = (k: "full" | "half" | "none", d: number) => (k === "full" ? d : k === "half" ? d / 2 : 0);

function none(headline: string, reasons: string[], basis: Basis[], cautions: string[] = [], steps = STEPS_NONE): Verdict {
  return { kind: "none", amount: 0, low: 0, high: 0, headline, reasons, cautions, basis, steps };
}

export function judge(input: NoteInput): Verdict {
  const { denom, pieces, look, cause, voided } = input;

  // ── 第 2 條：跟剩多少無關，一律不換 ─────────────
  if (voided) {
    return none(
      "這種不能換",
      ["樣本券和已經作廢的鈔票，剩再多都不能換。"],
      [LAW.sample],
      ["已經停用的舊版鈔票是另一回事。中央銀行寫明，拿到臺灣銀行可以換成等值、現在能用的鈔票。"],
      ["分不清是作廢還是舊版，就帶到臺灣銀行分行，請行員看。"],
    );
  }
  if (cause === "deliberate") {
    return none(
      "故意弄壞的，不能換",
      ["故意弄壞、剪掉、塗改，或把鈔票剝掉一面，不管剩多少都不能換。"],
      [LAW.deliberate],
      [],
      ["如果其實是不小心的，把「怎麼壞的」改一下再算。"],
    );
  }
  if (pieces === "mismatch") {
    return none(
      "拼不回同一張，不能換",
      ["碎片對不起來，或碎到拼不成一張，都不能換。"],
      [LAW.mismatch, LAW.tiny],
      ["到底拼不拼得起來，銀行看了才算。碎片留得越齊，越有機會。"],
      [
        "碎片一片都別丟，也先別自己黏。",
        "全部帶到臺灣銀行分行，請行員看拼不拼得起來。",
      ],
    );
  }

  // ── 先算面積這一關 ───────────────────────────
  const whole = pieces === "all";
  const kept = whole ? CELLS : input.kept;

  if (kept === null) {
    return {
      kind: "appraisal",
      amount: null,
      low: 0,
      high: denom,
      headline: "看不出剩多少，要先鑑定",
      reasons: [
        look === "unclear"
          ? "黏成一團、燒成一疊，看不出剩多少，也看不出真假，沒辦法先估。"
          : "看不出剩多少，就沒辦法先估。",
        `鑑定完，中央銀行照一樣的標準算：剩四分之三以上換 ${money(denom)}，一半以上換 ${money(denom / 2)}，不到一半不能換。`,
      ],
      cautions: ["鑑定結果出來前，沒有人能保證換得到。這裡寫的是一張最多能換多少。", FEE],
      basis: [LAW.appraisal, LAW.threeQuarter, LAW.half, LAW.fee],
      steps: STEPS_APPRAISAL,
    };
  }

  const area = byArea(kept);
  const value = worth(area, denom);
  const reasons: string[] = [];
  const cautions: string[] = [];
  const basis: Basis[] = [];
  let low = value;
  let high = value;

  if (whole) {
    reasons.push("每一片都在、拼得回一整張，就換全額。撕成幾片都一樣。");
    basis.push(LAW.fit);
  } else if (area === "full") {
    if (kept === CELLS) {
      if (look === "stained") reasons.push("沒有缺角，只是髒了或燻黑，簽章、號碼、文字和花紋都還認得出來，可以換全額。");
      else reasons.push("整張都在，可以換全額。");
    } else {
      reasons.push(
        kept * 4 === CELLS * 3
          ? "剛好剩四分之三。條文寫「四分之三以上」，剛好也算，可以換全額。"
          : `大約剩 ${percent(kept)}，超過四分之三，可以換全額。`,
      );
      basis.push(LAW.threeQuarter);
    }
  } else if (area === "half") {
    reasons.push(
      kept * 2 === CELLS
        ? "剛好剩一半。條文寫「二分之一以上」，剛好也算，可以換一半。"
        : `大約剩 ${percent(kept)}，有一半，但不到四分之三，可以換一半。`,
    );
    basis.push(LAW.half);
  } else {
    reasons.push(`大約剩 ${percent(kept)}，不到一半，不能換。`);
    basis.push(LAW.under);
  }
  if (look === "stained") {
    if (kept < CELLS) reasons.push("髒掉不會被扣錢。只要還認得出來，就看剩多少。");
    basis.push(LAW.stained);
  }
  if (basis.length === 0) basis.push(LAW.threeQuarter);

  if (!whole) {
    if (nearThreeQuarter(kept)) {
      low = denom / 2;
      high = denom;
      cautions.push(
        area === "full"
          ? `很接近四分之三這條線。銀行量出來少一點，就只能換一半，${money(denom / 2)}。`
          : `很接近四分之三這條線。銀行量出來多一點，就能換全額，${money(denom)}。`,
      );
      basis.push(area === "full" ? LAW.half : LAW.threeQuarter);
    } else if (nearHalf(kept)) {
      low = 0;
      high = denom / 2;
      cautions.push(
        area === "half"
          ? "很接近一半這條線。銀行量出來不到一半，就不能換。"
          : `很接近一半這條線。銀行量出來有一半以上，可以換 ${money(denom / 2)}。`,
      );
      basis.push(area === "half" ? LAW.under : LAW.half);
    }
  }

  // ── 看不出真假或張數：面積夠也要先過鑑定 ──────────
  if (look === "unclear") {
    if (high === 0) {
      return none("剩不到一半，不能換", reasons, [LAW.under, LAW.tiny], [
        "如果是好幾張黏在一起，根本看不出剩多少，就勾「看不出剩多少」再算一次。",
      ]);
    }
    return {
      kind: "appraisal",
      amount: null,
      low: 0,
      high,
      headline: "要先鑑定，才知道換不換得到",
      reasons: [
        "看不出真假，或看不出有幾張，光看剩多少不夠。",
        `鑑定出來是真鈔，再看剩多少，最多換 ${money(high)}。鑑定不出來，就不能換。`,
      ],
      cautions: [...cautions, "簽章、號碼、文字和花紋都還認得出來的話，把「看得清楚嗎」改一下再算。", FEE],
      basis: [LAW.appraisal, LAW.unclear, ...basis, LAW.fee],
      steps: STEPS_APPRAISAL,
    };
  }

  if (area === "none" && high === 0) {
    return none("剩不到一半，不能換", reasons, [...basis, LAW.tiny], cautions);
  }

  // ── 不確定算不算故意（例如小孩剪的）────────────
  if (cause === "unsure") {
    return {
      kind: "depends",
      amount: null,
      low: 0,
      high,
      headline: "要看銀行怎麼判斷",
      reasons: [
        ...reasons,
        "條文只寫「故意」弄壞、剪掉、塗改的不能換，沒寫小孩剪的、寵物咬的怎麼算，要銀行看了才知道。",
      ],
      cautions,
      basis: [...basis, LAW.deliberate],
      steps: ["碎片全部帶去，照實說是怎麼壞的。", ...STEPS_BANK.slice(1)],
    };
  }

  return {
    kind: area,
    amount: value,
    low,
    high,
    headline: area === "full" ? "可以換全額" : area === "half" ? "可以換一半" : "剩不到一半，不能換",
    reasons,
    cautions,
    basis,
    steps: STEPS_BANK,
  };
}

/** 頁面上的試算案例，金額一律由 judge() 算出來，不手寫 */
export const CASES: { title: string; detail: string; input: NoteInput }[] = [
  {
    title: "千元鈔缺一個小角",
    detail: "剩九成，字都看得清楚",
    input: { denom: 1000, pieces: "one", look: "clear", cause: "accident", voided: false, kept: 180 },
  },
  {
    title: "千元鈔剛好剩四分之三",
    detail: "正好在門檻上",
    input: { denom: 1000, pieces: "one", look: "clear", cause: "accident", voided: false, kept: 150 },
  },
  {
    title: "五百元剩六成",
    detail: "撕破後少了一塊",
    input: { denom: 500, pieces: "some", look: "clear", cause: "accident", voided: false, kept: 120 },
  },
  {
    title: "百元鈔撕成三片",
    detail: "三片都在，拼得回去",
    input: { denom: 100, pieces: "all", look: "clear", cause: "accident", voided: false, kept: 200 },
  },
  {
    title: "千元鈔只剩四成",
    detail: "另外那塊找不到了",
    input: { denom: 1000, pieces: "one", look: "clear", cause: "accident", voided: false, kept: 80 },
  },
  {
    title: "兩千元燒焦",
    detail: "剩八成，但看不出真假",
    input: { denom: 2000, pieces: "one", look: "unclear", cause: "accident", voided: false, kept: 160 },
  },
  {
    title: "小孩拿剪刀剪了一角",
    detail: "五百元，剩八成五",
    input: { denom: 500, pieces: "one", look: "clear", cause: "unsure", voided: false, kept: 170 },
  },
  {
    title: "掉進洗衣機，黏成一團",
    detail: "看不出剩多少",
    input: { denom: 1000, pieces: "one", look: "unclear", cause: "accident", voided: false, kept: null },
  },
];
