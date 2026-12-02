/**
 * Notes 首页封面图映射、确定性回落与图文块形态判定（R-V2 / R-V2-PERF）。
 *
 * 封面资产清单由 `apps/web/scripts/generate-covers.mjs` 生成于 `covers.generated.ts`。
 */

import {
  COVERS,
  HERO_COVER_IMG,
  type GeneratedCoverEntry,
  type GeneratedHeroCover,
} from "./covers.generated";

export { COVERS, HERO_COVER_IMG, type GeneratedCoverEntry, type GeneratedHeroCover };

export interface SeriesCover {
  readonly src: string;
  readonly thumb: string;
  readonly width: number;
  readonly height: number;
}

const ALL_COVERS: readonly GeneratedCoverEntry[] = Object.values(COVERS);

const COVERS_BY_CATEGORY: Record<string, GeneratedCoverEntry[]> = (() => {
  const byCategory: Record<string, GeneratedCoverEntry[]> = {};
  for (const entry of ALL_COVERS) {
    (byCategory[entry.category] ??= []).push(entry);
  }
  return byCategory;
})();

function toSeriesCover(entry: GeneratedCoverEntry): SeriesCover {
  return {
    src: entry.src,
    thumb: entry.thumb,
    width: entry.width,
    height: entry.height,
  };
}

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
 * 解析系列封面路径与尺寸：
 * 1. 先按 slug 精确匹配 `COVERS`；
 * 2. 未命中的新系列，按所属栏目封面池用 `stableHash(slug || name)` 确定性选取；
 * 3. 若栏目也不在已知封面池内，则从全部封面池中用 `stableHash(slug || name)` 选取。
 */
export function getSeriesCover(opts: {
  slug?: string;
  name?: string;
  categorySlug?: string;
}): SeriesCover {
  const slug = opts.slug?.trim() ?? "";
  const name = opts.name?.trim() ?? "";
  if (slug && Object.prototype.hasOwnProperty.call(COVERS, slug)) {
    return toSeriesCover(COVERS[slug]);
  }

  const cat = opts.categorySlug?.trim() ?? "";
  const pool =
    cat && Object.prototype.hasOwnProperty.call(COVERS_BY_CATEGORY, cat)
      ? COVERS_BY_CATEGORY[cat]
      : ALL_COVERS;

  const seed = slug || name;
  if (!seed) return toSeriesCover(pool[0]);
  return toSeriesCover(pool[stableHash(seed) % pool.length]);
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
