// 個性警告的種類。點一下會放進一句現成的，飼主再改成自己家的版本。
// text 是牠會做什麼，tip 是保母怎麼破解。只寫相處的小訣竅，不寫健康和用藥。

export const WARN_KINDS = {
  food: { label: "騙吃", text: "聽到開罐聲，會裝成還沒吃過。", tip: "餵過就是餵過。看單子，不要看牠。" },
  door: { label: "越獄", text: "會開門。開了又不出去，就坐在門口看你。", tip: "門關好再推一下，有喀一聲才算。" },
  ankle: { label: "偷襲", text: "會躲在轉角，等你的腳踝經過。", tip: "轉彎前先叫牠名字，牠會覺得沒意思。" },
  belly: { label: "假肚皮", text: "翻肚子給你看，不是叫你摸。", tip: "看看就好，手放牠頭上比較安全。" },
  hide: { label: "蒸發", text: "門鈴一響就不見，叫名字也不應。", tip: "不用翻箱倒櫃，看飯有沒有少就知道。" },
  night: { label: "夜跑", text: "半夜三點，準時在客廳跑步。", tip: "不是小偷，繼續睡。" },
  seat: { label: "佔位", text: "你一站起來，椅子就是牠的。", tip: "別跟牠講道理，換一張坐。" },
  push: { label: "推杯子", text: "桌邊的杯子，牠會幫你推下去。", tip: "水杯放桌子中間，而且要蓋蓋子。" },
  thief: { label: "偷小物", text: "髮圈、襪子、筆蓋，都會叼去藏。", tip: "少了東西，先看沙發底下。" },
  own: { label: "自己寫", text: "", tip: "" },
} as const;
export type WarnKind = keyof typeof WARN_KINDS;
export const WARN_IDS = Object.keys(WARN_KINDS) as WarnKind[];
