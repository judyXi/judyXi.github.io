// 讓 node 直接讀 app/long-weekend 裡的 .ts：網站程式寫 "./calendar"，這裡補上副檔名
import { registerHooks } from "node:module";
registerHooks({
  resolve(id, ctx, next) {
    return next(/^\.\.?\/.*\/?[a-z-]+$/.test(id) && !/\.[a-z]+$/.test(id) ? `${id}.ts` : id, ctx);
  },
});
export const calendar = await import("../../app/long-weekend/calendar.ts");
export const plan = await import("../../app/long-weekend/plan.ts");
export const trains = await import("../../app/long-weekend/trains.ts");
export const pay = await import("../../app/long-weekend/pay.ts");
export const ics = await import("../../app/long-weekend/ics.ts");
export const share = await import("../../app/long-weekend/share.ts");
