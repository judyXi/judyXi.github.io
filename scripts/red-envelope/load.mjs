// 讓 Node 直接讀這個工具的 .ts / .tsx。測試和做圖的腳本共用。
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const withExt = (base) => [".ts", ".tsx"].map((e) => base + e).find((f) => fs.existsSync(f));
registerHooks({
  resolve(spec, ctx, next) {
    const base = spec.startsWith("@/") ? path.join(ROOT, spec.slice(2)) : spec.startsWith(".") && ctx.parentURL?.startsWith("file:") ? fileURLToPath(new URL(spec, ctx.parentURL)) : null;
    const hit = base && withExt(base);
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
export const load = (file) => import(pathToFileURL(path.join(ROOT, "app", "red-envelope", file)).href);
