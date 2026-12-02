import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  COVER_FAMILIES,
  HERO_COVER,
  PANEL_COVER,
  SERIES_COVER_BY_NAME,
  SERIES_COVER_BY_SLUG,
  getSeriesCover,
  seriesCardVariant,
  splitSeriesMeta,
  stableHash,
} from "./notes-cover";

const COVERS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "covers");

describe("notes-cover assets & mapping", () => {
  it("all 15 cover webp files exist in public/covers", () => {
    const expected = new Set<string>([
      HERO_COVER,
      PANEL_COVER,
      ...Object.values(COVER_FAMILIES).flat(),
    ]);
    assert.equal(expected.size, 15);
    for (const rel of expected) {
      const name = rel.replace(/^\/covers\//, "");
      assert.equal(existsSync(join(COVERS_DIR, name)), true);
    }
  });

  it("known series match v2-Workbench 2a / v2-Mobile 4k renderVals by slug and name", () => {
    assert.equal(getSeriesCover({ slug: "agent-basics", categorySlug: "pm" }), "/covers/pm-1.webp");
    assert.equal(getSeriesCover({ slug: "ai-native-swe", categorySlug: "pm" }), "/covers/pm-2.webp");
    assert.equal(getSeriesCover({ slug: "sharing", categorySlug: "pm" }), "/covers/pm-3.webp");

    assert.equal(getSeriesCover({ slug: "claude-code-harness", categorySlug: "deep-dive" }), "/covers/dd-1.webp");
    assert.equal(getSeriesCover({ slug: "codex-harness", categorySlug: "deep-dive" }), "/covers/dd-2.webp");
    assert.equal(getSeriesCover({ slug: "deepseek-harness", categorySlug: "deep-dive" }), "/covers/dd-3.webp");
    assert.equal(getSeriesCover({ slug: "pi", categorySlug: "deep-dive" }), "/covers/dd-4.webp");
    assert.equal(getSeriesCover({ slug: "harness-engineering", categorySlug: "deep-dive" }), "/covers/dd-5.webp");

    assert.equal(getSeriesCover({ slug: "rust-bible", categorySlug: "engineering" }), "/covers/eng-1.webp");
    assert.equal(getSeriesCover({ slug: "typescript-deep", categorySlug: "engineering" }), "/covers/eng-2.webp");
    assert.equal(getSeriesCover({ slug: "encore", categorySlug: "engineering" }), "/covers/eng-3.webp");

    assert.equal(getSeriesCover({ slug: "ai-blog-archive", categorySlug: "frontier" }), "/covers/ft-1.webp");
    assert.equal(getSeriesCover({ slug: "ai-blog-index", categorySlug: "frontier" }), "/covers/ft-2.webp");

    // 按名称回落
    for (const [name, expected] of Object.entries(SERIES_COVER_BY_NAME)) {
      assert.equal(getSeriesCover({ slug: "alt-slug", name, categorySlug: "pm" }), expected);
    }
    assert.equal(Object.keys(SERIES_COVER_BY_SLUG).length, 13);
  });

  it("unknown series fall back deterministically within category family", () => {
    for (const [cat, pool] of Object.entries(COVER_FAMILIES)) {
      const a1 = getSeriesCover({ slug: "brand-new-series", name: "新系列", categorySlug: cat });
      const a2 = getSeriesCover({ slug: "brand-new-series", name: "新系列", categorySlug: cat });
      assert.equal(a1, a2);
      assert.equal(pool.includes(a1), true);
    }

    // 未知栏目也稳定回落到默认图族
    const unknownCat = getSeriesCover({ slug: "something-new", categorySlug: "other" });
    assert.equal(COVER_FAMILIES.pm.includes(unknownCat), true);

    // 同一输入哈希稳定
    assert.equal(stableHash("new-harness"), stableHash("new-harness"));
  });

  it("seriesCardVariant reproduces 2a layout rules", () => {
    // pm (3): 全部 A
    assert.equal(seriesCardVariant("pm", 0, 3), "standard");
    assert.equal(seriesCardVariant("pm", 2, 3), "standard");

    // deep-dive (5 >= 4): 首卡 B (featured)，其余 A
    assert.equal(seriesCardVariant("deep-dive", 0, 5), "featured");
    assert.equal(seriesCardVariant("deep-dive", 1, 5), "standard");
    assert.equal(seriesCardVariant("deep-dive", 4, 5), "standard");

    // engineering (3): 全部 C (dark)
    assert.equal(seriesCardVariant("engineering", 0, 3), "dark");
    assert.equal(seriesCardVariant("engineering", 2, 3), "dark");

    // frontier (2): 两列横版
    assert.equal(seriesCardVariant("frontier", 0, 2), "horizontal");
    assert.equal(seriesCardVariant("frontier", 1, 2), "horizontal");
  });

  it("splitSeriesMeta splits chip and updated text", () => {
    assert.deepEqual(splitSeriesMeta("15 章 · 更新于 3d ago"), {
      chip: "15 章",
      updated: "更新于 3d ago",
    });
    assert.deepEqual(splitSeriesMeta("整理中"), {
      chip: "整理中",
      updated: "",
    });
  });
});
