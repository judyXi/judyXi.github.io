// 把 FormKit 的檔案合成「一次貼上」的文字檔，少貼幾次、不會漏檔。
// 用法：node scripts/form-kit-bundle.mjs <輸出資料夾>
//   驗證用程式-整份貼上.txt        核心＋驗證用設定＋主程式＋建表單＋三筆測試（貼一次就好）
//   換店用程式-整份貼上.txt        核心＋主程式＋建表單（換店時不用改）
//   換店用設定-空白訂購單.txt      只有店家設定（換店只改這份）
// 內容和 public/demos/form-kit/ 裡的原始檔一模一樣，沒有另外改寫；存成 .txt 是因為在 Windows 點兩下 .js 會被當成程式執行。
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const BUNDLES = {
  "驗證用程式-整份貼上.txt": {
    note: "三筆測試用（虛構店家、測試模式、不寄信）。整份複製，貼進 Apps Script 的「程式碼.gs」，取代原本的內容。",
    files: ["formkit-core.js", "configs/verify3.js", "apps-script/Main.gs", "apps-script/FormBuilder.gs", "apps-script/TestKit.gs"],
  },
  "換店用程式-整份貼上.txt": {
    note: "換店用，內容不用改。整份貼進 Apps Script 的「程式碼.gs」；店家設定另外貼成一個叫 Config 的檔案。",
    files: ["formkit-core.js", "apps-script/Main.gs", "apps-script/FormBuilder.gs"],
  },
  "換店用設定-空白訂購單.txt": { files: ["configs/order-blank.js"] },
};

export function build(name, kit = path.join(process.cwd(), "public", "demos", "form-kit")) {
  const { note, files } = BUNDLES[name];
  const read = (f) => fs.readFileSync(path.join(kit, f), "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trimEnd();
  if (!note) return files.map(read).join("\n\n") + "\n";
  const bar = "// " + "=".repeat(74);
  return [`${bar}\n// ${note}\n// 由 scripts/form-kit-bundle.mjs 合成，內含：${files.join("、")}\n${bar}`,
    ...files.map((f) => `\n${bar}\n// 檔案：${f}\n${bar}\n${read(f)}`)].join("\n") + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) { console.log("用法：node scripts/form-kit-bundle.mjs <輸出資料夾>"); process.exit(1); }
  fs.mkdirSync(out, { recursive: true });
  for (const name of Object.keys(BUNDLES)) {
    const text = build(name);
    fs.writeFileSync(path.join(out, name), text.replace(/\n/g, "\r\n"), "utf8");
    console.log(`${name}　${text.split("\n").length} 行・${Math.round(Buffer.byteLength(text) / 1024)} KB`);
  }
}
