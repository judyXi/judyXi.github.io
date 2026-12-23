// 讓 Node 直接讀 app/care-label 的 .ts 和 .tsx，測試和縮圖用的就是頁面上那一份
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const HERE = "/app/care-label/";

registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("./") && ctx.parentURL?.includes(HERE)) {
      for (const ext of [".ts", ".tsx"]) {
        const f = fileURLToPath(new URL(spec, ctx.parentURL)) + ext;
        if (fs.existsSync(f)) return { url: pathToFileURL(f).href, shortCircuit: true };
      }
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!url.includes(HERE) || !/\.tsx?$/.test(url)) return next(url, ctx);
    const { outputText } = ts.transpileModule(fs.readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});

export const load = (file) => import(pathToFileURL(path.join(ROOT, "app", "care-label", file)).href);
