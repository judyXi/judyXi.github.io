import type { NextConfig } from "next";
import bradbury from "./lib/bradbury-switch.json";

const nextConfig: NextConfig = {
  output: "export",
  // build 時直接代進程式，關著的時候連選單的字都不會打包出去
  env: { BRADBURY_SHOW: bradbury.show ? "1" : "" },
  // 閱讀挑戰的頁面叫 page.bradbury.tsx：開關打開才算頁面，關著就不會做出來
  pageExtensions: ["tsx", "ts", "jsx", "js", ...(bradbury.show ? ["bradbury.tsx"] : [])],
  turbopack: {
    root: process.cwd(),
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
