// 讓 Node 直接讀 app/cat-can/ 裡的 .ts / .tsx，給測試和做圖程式用。
import fs from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const ROOT = new URL("../", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    const base = spec.startsWith("@/") ? fileURLToPath(new URL(spec.slice(2), ROOT)) : spec.startsWith(".") && ctx.parentURL?.startsWith("file:") ? fileURLToPath(new URL(spec, ctx.parentURL)) : null;
    const hit = base && [".ts", ".tsx"].map((ext) => base + ext).find((f) => fs.existsSync(f));
    return hit ? { url: pathToFileURL(hit).href, shortCircuit: true } : next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!/\.tsx?$/.test(url)) return next(url, ctx);
    const { outputText } = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});
