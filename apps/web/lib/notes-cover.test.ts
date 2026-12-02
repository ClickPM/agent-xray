import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  COVERS,
  HERO_COVER_IMG,
  getSeriesCover,
  seriesCardVariant,
  splitSeriesMeta,
  stableHash,
} from "./notes-cover";

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

describe("notes-cover assets & mapping", () => {
  it("hero and all generated cover src/thumb webp files exist in public/covers", () => {
    const entries = Object.values(COVERS);
    assert.equal(entries.length, 17);
    assert.equal(HERO_COVER_IMG.width, 1600);
    assert.equal(HERO_COVER_IMG.height, 320);
    assert.equal(existsSync(join(PUBLIC_DIR, HERO_COVER_IMG.src.replace(/^\//, ""))), true);

    for (const entry of entries) {
      assert.equal(entry.width, 960);
      assert.equal(entry.height, 540);
      assert.equal(existsSync(join(PUBLIC_DIR, entry.src.replace(/^\//, ""))), true);
      assert.equal(existsSync(join(PUBLIC_DIR, entry.thumb.replace(/^\//, ""))), true);
    }
  });

  it("known series match COVERS entries exactly by slug", () => {
    for (const [slug, expected] of Object.entries(COVERS)) {
      assert.deepEqual(getSeriesCover({ slug, categorySlug: expected.category }), {
        src: expected.src,
        thumb: expected.thumb,
        width: expected.width,
        height: expected.height,
      });
    }
  });

  it("unknown series fall back deterministically within category pool or all covers", () => {
    const entries = Object.values(COVERS);
    const categories = Array.from(new Set(entries.map((e) => e.category)));
    for (const cat of categories) {
      const a1 = getSeriesCover({ slug: "brand-new-series", name: "新系列", categorySlug: cat });
      const a2 = getSeriesCover({ slug: "brand-new-series", name: "新系列", categorySlug: cat });
      assert.deepEqual(a1, a2);
      const poolSrcs = entries.filter((e) => e.category === cat).map((e) => e.src);
      assert.equal(poolSrcs.includes(a1.src), true);
    }

    // 未知栏目也稳定回落到全量封面池
    const unknownCat1 = getSeriesCover({ slug: "something-new", categorySlug: "other" });
    const unknownCat2 = getSeriesCover({ slug: "something-new", categorySlug: "other" });
    assert.deepEqual(unknownCat1, unknownCat2);
    assert.equal(entries.some((e) => e.src === unknownCat1.src), true);

    // 原型属性名与空参数不抛错且返回有效封面
    const protoKey = getSeriesCover({ slug: "toString", categorySlug: "constructor" });
    assert.equal(entries.some((e) => e.src === protoKey.src), true);
    const empty = getSeriesCover({});
    assert.equal(entries.some((e) => e.src === empty.src), true);

    assert.equal(stableHash("new-harness"), stableHash("new-harness"));
  });

  it("seriesCardVariant reproduces 2a layout rules", () => {
    assert.equal(seriesCardVariant("pm", 0, 3), "standard");
    assert.equal(seriesCardVariant("pm", 2, 3), "standard");

    assert.equal(seriesCardVariant("deep-dive", 0, 5), "featured");
    assert.equal(seriesCardVariant("deep-dive", 1, 5), "standard");
    assert.equal(seriesCardVariant("deep-dive", 4, 5), "standard");

    assert.equal(seriesCardVariant("engineering", 0, 3), "dark");
    assert.equal(seriesCardVariant("engineering", 2, 3), "dark");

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
