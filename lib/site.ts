// 站點設定：聯絡方式、社群連結、流量分析
export const SITE = {
  email: "kimdaedae39@gmail.com",
  social: {
    instagram: "https://www.instagram.com/ju_life927",
    x: "https://x.com/Judy992727",
    youtube: "https://www.youtube.com/@%E8%A0%BB%E5%B0%BC%E4%B9%9F%E8%AE%80",
  },
  // ── 免費流量分析（預設關閉）──────────────────────────
  // 建議 GoatCounter（免費、不使用 cookie、尊重隱私）。
  // 到 https://www.goatcounter.com 自行註冊後，把你的 code（網址前綴）填進來，
  // 例如 "judyxi" → 統計網址為 https://judyxi.goatcounter.com 。留空 = 不載入任何統計。
  // 替代方案：Cloudflare Web Analytics，把 token 填進 cloudflareToken。
  analytics: {
    goatcounterCode: "",
    cloudflareToken: "",
  },
} as const;
