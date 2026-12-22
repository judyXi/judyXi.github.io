// 讓 Node 直接讀 app/bingo/ 裡的 .ts，給測試和做圖程式用。
import fs from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith(".") && ctx.parentURL?.startsWith("file:")) {
      const file = `${fileURLToPath(new URL(spec, ctx.parentURL))}.ts`;
      if (fs.existsSync(file)) return { url: pathToFileURL(file).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
