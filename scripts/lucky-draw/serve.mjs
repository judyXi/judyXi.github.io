// 測試要用的預覽：4367 沒人開就自己開一個，用完自己關；已經有人開著就直接用。
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { sleep } from "./browser.mjs";

export async function serve(port = 4367) {
  // 要測別的地方就給網址：SITE=http://127.0.0.1:4383
  if (process.env.SITE) return { base: process.env.SITE, stop() {} };
  const base = `http://127.0.0.1:${port}`;
  const alive = () => fetch(`${base}/lucky-draw`).then((r) => r.ok, () => false);
  if (await alive()) return { base, stop() {} };
  const child = spawn(process.execPath, [fileURLToPath(new URL("../preview.mjs", import.meta.url)), String(port)], { stdio: "ignore" });
  for (let i = 0; i < 100 && !(await alive()); i++) await sleep(100);
  if (!(await alive())) {
    child.kill();
    throw new Error("預覽開不起來，請先 npm run build");
  }
  return { base, stop: () => child.kill() };
}
