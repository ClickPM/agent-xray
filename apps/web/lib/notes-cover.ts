/**
 * Notes 首页封面图映射、确定性回落与图文块形态判定（R-V2 画板 2a / 4k · DS 02 / DS 03）。
 *
 * 15 张生成式封面位于 `apps/web/public/covers/*.webp`（由 design/assets 转换而来，
 * 不改后端、不新增数据字段）。
 */

export const HERO_COVER = "/covers/hero.webp";
export const PANEL_COVER = "/covers/panel.webp";

/** 四个栏目对应的生成式图族（DS 03 §06） */
export const COVER_FAMILIES: Record<string, readonly string[]> = {
  pm: ["/covers/pm-1.webp", "/covers/pm-2.webp", "/covers/pm-3.webp"],
  "deep-dive": [
    "/covers/dd-1.webp",
    "/covers/dd-2.webp",
    "/covers/dd-3.webp",
    "/covers/dd-4.webp",
    "/covers/dd-5.webp",
  ],
  engineering: ["/covers/eng-1.webp", "/covers/eng-2.webp", "/covers/eng-3.webp"],
  frontier: ["/covers/ft-1.webp", "/covers/ft-2.webp"],
};

/** 已知系列的 slug → 封面图精确映射（对应 v2-Workbench 2a / v2-Mobile 4k 的 renderVals） */
export const SERIES_COVER_BY_SLUG: Record<string, string> = {
  "agent-basics": "/covers/pm-1.webp",
  "ai-native-swe": "/covers/pm-2.webp",
  sharing: "/covers/pm-3.webp",
  "claude-code-harness": "/covers/dd-1.webp",
  "codex-harness": "/covers/dd-2.webp",
  "deepseek-harness": "/covers/dd-3.webp",
  pi: "/covers/dd-4.webp",
  "harness-engineering": "/covers/dd-5.webp",
  "rust-bible": "/covers/eng-1.webp",
  "typescript-deep": "/covers/eng-2.webp",
  encore: "/covers/eng-3.webp",
  "ai-blog-archive": "/covers/ft-1.webp",
  "ai-blog-index": "/covers/ft-2.webp",
};

/** 已知系列的名称 → 封面图回落表（防止库内 slug 与早期约定略有差异时回落失准） */
export const SERIES_COVER_BY_NAME: Record<string, string> = {
  "Agent 基础知识": "/covers/pm-1.webp",
  "AI native 软件工程教程": "/covers/pm-2.webp",
  内容分享: "/covers/pm-3.webp",
  "Claude Code Harness": "/covers/dd-1.webp",
  "Codex Harness": "/covers/dd-2.webp",
  "DeepSeek Harness": "/covers/dd-3.webp",
  Pi: "/covers/dd-4.webp",
  "Harness Engineering": "/covers/dd-5.webp",
  "Rust 语言圣经": "/covers/eng-1.webp",
  "TypeScript 深度教程": "/covers/eng-2.webp",
  Encore: "/covers/eng-3.webp",
  大厂技术博客档案: "/covers/ft-1.webp",
  "AI 技术博客索引": "/covers/ft-2.webp",
};

/** 稳定 FNV-1a 32 位哈希，保证任意新系列在不同进程/运行时下永远映射到同一张图 */
export function stableHash(input: string): number {
  let h = 0x811c9ce5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * 解析系列封面路径：
 * 1. 先按 slug 查精确表；
 * 2. 再按系列名查精确表；
 * 3. 表里没有的新系列：由栏目决定图族（未知栏目回落 pm 粒子波带），由 slug（无 slug 则名）的稳定哈希决定同族第几张。
 */
export function getSeriesCover(opts: {
  slug?: string;
  name?: string;
  categorySlug?: string;
}): string {
  const slug = opts.slug?.trim() ?? "";
  const name = opts.name?.trim() ?? "";
  if (slug && SERIES_COVER_BY_SLUG[slug]) return SERIES_COVER_BY_SLUG[slug];
  if (name && SERIES_COVER_BY_NAME[name]) return SERIES_COVER_BY_NAME[name];

  const family =
    (opts.categorySlug && COVER_FAMILIES[opts.categorySlug]) || COVER_FAMILIES.pm;
  const seed = slug || name;
  if (!seed) return family[0];
  return family[stableHash(seed) % family.length];
}

export type SeriesCardVariant = "featured" | "dark" | "horizontal" | "standard";

/** 深底图族栏目（engineering 点阵地形，使用 C · 深图压标题形态） */
export function isDarkCoverCategory(categorySlug: string): boolean {
  return categorySlug === "engineering";
}

/**
 * 桌面 2a 图文块形态判定：
 * - 系列数 >= 4 的栏目，第 1 张渲染为 B · 横版精选（FEATURED，占两列；恰好复现画板 deep-dive）
 * - engineering 深底图族渲染为 C · 深图压标题
 * - 非深底且恰好 2 个系列的栏目渲染为 2a ④ 的两列横版（frontier）
 * - 其余渲染为 A · 标准图文块
 */
export function seriesCardVariant(
  categorySlug: string,
  index: number,
  seriesCount: number,
): SeriesCardVariant {
  if (index === 0 && seriesCount >= 4) return "featured";
  if (isDarkCoverCategory(categorySlug)) return "dark";
  if (seriesCount === 2) return "horizontal";
  return "standard";
}

/** 把「15 章 · 更新于 3d ago」拆成量级 chip 与更新时间两段（画板 2a / 4k） */
export function splitSeriesMeta(meta: string): { chip: string; updated: string } {
  const idx = meta.indexOf(" · ");
  if (idx === -1) return { chip: meta, updated: "" };
  return {
    chip: meta.slice(0, idx),
    updated: meta.slice(idx + 3),
  };
}
