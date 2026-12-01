import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import {
  HTML_CONTENT_TYPE,
  MAX_IMAGE_OR_HTML_BYTES,
  MAX_PPTX_BYTES,
  PPTX_CONTENT_TYPE,
  assetPreviewUrl,
  documentKindOf,
  maxAssetBytesFor,
  validateNotesAssetBytes,
} from "./notes-asset";

function makeMinimalPptx(): Uint8Array {
  return zipSync({
    "[Content_Types].xml": strToU8('<?xml version="1.0"?><Types/>'),
    "ppt/presentation.xml": strToU8('<?xml version="1.0"?><p:presentation/>'),
    "ppt/slides/slide1.xml": strToU8('<?xml version="1.0"?><p:sld/>'),
  });
}

describe("notes-asset validation", () => {
  it("recognizes document kinds and preview URLs", () => {
    expect(documentKindOf(HTML_CONTENT_TYPE)).toBe("html");
    expect(documentKindOf(PPTX_CONTENT_TYPE)).toBe("pptx");
    expect(documentKindOf("image/webp")).toBeNull();

    expect(assetPreviewUrl("pi", "demo.html", HTML_CONTENT_TYPE)).toBe("/notes/pi/files/demo.html");
    expect(assetPreviewUrl("pi", "deck.pptx", PPTX_CONTENT_TYPE)).toBe("/notes/pi/files/deck.pptx");
    expect(assetPreviewUrl("pi", "fig.webp", "image/webp")).toBeNull();
  });

  it("applies per-type size limits", () => {
    expect(maxAssetBytesFor("image/png")).toBe(MAX_IMAGE_OR_HTML_BYTES);
    expect(maxAssetBytesFor(HTML_CONTENT_TYPE)).toBe(MAX_IMAGE_OR_HTML_BYTES);
    expect(maxAssetBytesFor(PPTX_CONTENT_TYPE)).toBe(MAX_PPTX_BYTES);
  });

  it("accepts valid UTF-8 HTML and rejects binary/invalid UTF-8 disguised as HTML", () => {
    expect(
      validateNotesAssetBytes(HTML_CONTENT_TYPE, Buffer.from("<!doctype html><h1>你好</h1>", "utf8")),
    ).toEqual({ ok: true });

    // PNG header disguised as HTML
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(validateNotesAssetBytes(HTML_CONTENT_TYPE, fakePng).ok).toBe(false);

    // NUL byte inside HTML
    expect(validateNotesAssetBytes(HTML_CONTENT_TYPE, Buffer.from("<h1>a\0b</h1>")).ok).toBe(false);

    // Invalid UTF-8 bytes
    expect(validateNotesAssetBytes(HTML_CONTENT_TYPE, Buffer.from([0xff, 0xfe, 0x80])).ok).toBe(false);

    // Whitespace-only HTML
    expect(validateNotesAssetBytes(HTML_CONTENT_TYPE, Buffer.from("   \n\t ")).ok).toBe(false);
  });

  it("accepts valid minimal PPTX and rejects non-ZIP or non-PPTX ZIP", () => {
    expect(validateNotesAssetBytes(PPTX_CONTENT_TYPE, makeMinimalPptx())).toEqual({ ok: true });

    // Plain text disguised as PPTX
    expect(validateNotesAssetBytes(PPTX_CONTENT_TYPE, Buffer.from("not a zip")).ok).toBe(false);

    // Valid ZIP but missing ppt/presentation.xml (e.g. a renamed docx or generic zip)
    const docxLike = zipSync({
      "[Content_Types].xml": strToU8("<Types/>"),
      "word/document.xml": strToU8("<w:document/>"),
    });
    expect(validateNotesAssetBytes(PPTX_CONTENT_TYPE, docxLike).ok).toBe(false);

    // Corrupt ZIP after PK header
    expect(
      validateNotesAssetBytes(PPTX_CONTENT_TYPE, Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3])).ok,
    ).toBe(false);
  });

  it("still enforces image magic validation", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(validateNotesAssetBytes("image/png", png)).toEqual({ ok: true });
    expect(validateNotesAssetBytes("image/png", Buffer.from("<svg/>")).ok).toBe(false);
    expect(validateNotesAssetBytes("image/svg+xml", Buffer.from("<svg/>")).ok).toBe(false);
  });
});
