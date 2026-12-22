// 讓 node 直接讀 app/scratch-card/ 的 .ts：程式裡的 import 沒寫副檔名，這裡幫忙補上
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (e) {
      if (e?.code === "ERR_MODULE_NOT_FOUND" && specifier.startsWith(".")) return next(`${specifier}.ts`, context);
      throw e;
    }
  },
});

/** 用法：const { sumUp } = await load("ledger") */
export const load = (name) => import(new URL(`../app/scratch-card/${name}.ts`, import.meta.url).href);
