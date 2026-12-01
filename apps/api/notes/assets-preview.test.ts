// R-NOTES-RICH:Notes 文档附件(HTML / PPTX)查询端点与安全响应头测试。
import { beforeEach, describe, expect, it } from "vitest";
import { APIError, ErrCode } from "encore.dev/api";
import { db } from "./db";
import { getAssetMeta, getSeries } from "./series";
import { buildAssetHeaders } from "./assets";
import { PPTX_CONTENT_TYPE } from "../shared/notes-asset";

async function codeOf(p: Promise<unknown>): Promise<ErrCode | undefined> {
  try {
    await p;
    return undefined;
  } catch (e) {
    return e instanceof APIError ? e.code : undefined;
  }
}

beforeEach(async () => {
  await db.exec`DELETE FROM notes_assets`;
  await db.exec`DELETE FROM notes_chapters`;
  await db.exec`DELETE FROM notes_series`;
  await db.exec`DELETE FROM notes_categories`;

  await db.exec`
    INSERT INTO notes_categories (slug, name, dot, sort_order)
    VALUES ('deep-dive', '源码拆解', '#16a34a', 1)`;
  await db.exec`
    INSERT INTO notes_series (slug, category_slug, name, description, sort_order)
    VALUES ('pi', 'deep-dive', 'Pi 内核', '最小内核', 1)`;
});

describe("R-NOTES-RICH: getSeries attachments & getAssetMeta", () => {
  it("getSeries 仅列出 HTML/PPTX 附件,不混入正文配图", async () => {
    await db.exec`
      INSERT INTO notes_assets (series_slug, name, title, content_type, bytes, byte_size, etag)
      VALUES
        ('pi', 'fig.webp', '', 'image/webp', ${Buffer.from("RIFF1234WEBP")}, 12, 'e1'),
        ('pi', 'demo.html', '交互演示', 'text/html', ${Buffer.from("<h1>Hi</h1>")}, 11, 'e2'),
        ('pi', 'deck.pptx', '架构胶片', ${PPTX_CONTENT_TYPE}, ${Buffer.from("PK\x03\x04")}, 4, 'e3')`;

    const series = await getSeries({ slug: "pi" });
    expect(series.attachments.map((a) => ({ name: a.name, title: a.title, kind: a.kind }))).toEqual([
      { name: "deck.pptx", title: "架构胶片", kind: "pptx" },
      { name: "demo.html", title: "交互演示", kind: "html" },
    ]);
    expect(series.attachments.find((a) => a.name === "fig.webp")).toBeUndefined();
  });

  it("getAssetMeta 返回 HTML/PPTX 元信息,对图片和不存在的附件回 404,非法文件名回 400", async () => {
    await db.exec`
      INSERT INTO notes_assets (series_slug, name, title, content_type, bytes, byte_size, etag)
      VALUES
        ('pi', 'fig.webp', '', 'image/webp', ${Buffer.from("RIFF1234WEBP")}, 12, 'e1'),
        ('pi', 'demo.html', '交互演示', 'text/html', ${Buffer.from("<h1>Hi</h1>")}, 11, 'e2')`;

    const meta = await getAssetMeta({ series: "pi", file: "demo.html" });
    expect(meta).toMatchObject({
      seriesSlug: "pi",
      seriesName: "Pi 内核",
      categoryName: "源码拆解",
      name: "demo.html",
      title: "交互演示",
      kind: "html",
      url: "/notes/pi/demo.html",
    });

    // 正文配图不允许经文档预览接口打开
    expect(await codeOf(getAssetMeta({ series: "pi", file: "fig.webp" }))).toBe(ErrCode.NotFound);
    expect(await codeOf(getAssetMeta({ series: "pi", file: "missing.html" }))).toBe(ErrCode.NotFound);
    expect(await codeOf(getAssetMeta({ series: "pi", file: "../evil.html" }))).toBe(
      ErrCode.InvalidArgument,
    );
  });

  it("buildAssetHeaders 为 HTML 强制下发 sandbox allow-scripts CSP,为 PPTX 与 download=1 下发附件头", () => {
    const html = buildAssetHeaders("text/html", "demo.html", '"abc"', false);
    expect(html["Content-Type"]).toBe("text/html; charset=utf-8");
    expect(html["Content-Security-Policy"]).toBe("sandbox allow-scripts; frame-ancestors 'none'");
    expect(html["X-Content-Type-Options"]).toBe("nosniff");
    expect(html["Content-Disposition"]).toBeUndefined();

    const htmlDl = buildAssetHeaders("text/html", "demo.html", '"abc"', true);
    expect(htmlDl["Content-Disposition"]).toBe('attachment; filename="demo.html"');

    const pptx = buildAssetHeaders(PPTX_CONTENT_TYPE, "deck.pptx", '"def"', false);
    expect(pptx["Content-Disposition"]).toBe('attachment; filename="deck.pptx"');
    expect(pptx["Content-Security-Policy"]).toBeUndefined();

    const img = buildAssetHeaders("image/webp", "fig.webp", '"ghi"', false);
    expect(img["Content-Type"]).toBe("image/webp");
    expect(img["Content-Disposition"]).toBeUndefined();
    expect(img["Content-Security-Policy"]).toBeUndefined();
  });
});
