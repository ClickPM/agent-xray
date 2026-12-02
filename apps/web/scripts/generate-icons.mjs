// R-MOBILE / R-V2:从 v2 几何标生成 manifest 与 Apple Touch 所需的四张位图图标。
//
// 图形本身必须与 `app/icon.svg` / `components/XrayMark.tsx` 保持一致(三份载体同一个图形,
// 改图形要三处一起改)。栅格几何直接照 18×18 栅格(黑方块 + 白色斜扫描线 + 红色角标)。
//
// 跑法:cd apps/web && node scripts/generate-icons.mjs
// 产物 public/icon-{192,512}.png、public/icon-maskable-512.png 与 app/apple-icon.png **入库**
// (web 镜像构建期不跑本脚本,Dockerfile 直接 COPY)。

import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const FG = "#000000";
const SLASH = "#ffffff";
const SIGNAL = "#ff1a1a";
const BG = "#f4f5f6";

/**
 * @param {number} inset 图形四周留白占画布的比例。
 *   `any` / `apple-icon` 档取 0.12;
 *   `maskable` 档取 0.20 —— maskable 的安全区是中心 80% 直径的圆。
 */
const markSvg = (inset) => {
  const span = 18 / (1 - inset * 2);
  const off = (span - 18) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-off} ${-off} ${span} ${span}">
  <rect x="${-off}" y="${-off}" width="${span}" height="${span}" fill="${BG}"/>
  <rect width="18" height="18" fill="${FG}"/>
  <path d="M4.5 13.5 L13.5 4.5" stroke="${SLASH}" stroke-width="1.6"/>
  <rect x="11" y="11" width="3" height="3" fill="${SIGNAL}"/>
</svg>`;
};

const jobs = [
  { file: "public/icon-192.png", size: 192, inset: 0.12 },
  { file: "public/icon-512.png", size: 512, inset: 0.12 },
  { file: "public/icon-maskable-512.png", size: 512, inset: 0.2 },
  { file: "app/apple-icon.png", size: 180, inset: 0.12 },
];

await mkdir("public", { recursive: true });
for (const { file, size, inset } of jobs) {
  const info = await sharp(Buffer.from(markSvg(inset)))
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(file);
  console.log(`${file}  ${info.width}x${info.height}  ${info.size} B`);
}
