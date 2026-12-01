import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  clampMermaidZoom,
  computeMermaidLayout,
  fmtBytes,
  parseNotesDocumentUrl,
  parseSvgNaturalSize,
} from "./notes-media";

describe("parseNotesDocumentUrl", () => {
  it("recognizes valid Notes HTML, HTM, and PPTX asset URLs", () => {
    assert.deepEqual(parseNotesDocumentUrl("/notes/pi/demo.html"), {
      series: "pi",
      file: "demo.html",
      kind: "html",
      previewUrl: "/notes/pi/files/demo.html",
      rawUrl: "/notes/pi/demo.html",
    });
    assert.deepEqual(parseNotesDocumentUrl("/notes/agent-arch/deck_v1.pptx"), {
      series: "agent-arch",
      file: "deck_v1.pptx",
      kind: "pptx",
      previewUrl: "/notes/agent-arch/files/deck_v1.pptx",
      rawUrl: "/notes/agent-arch/deck_v1.pptx",
    });
    assert.equal(parseNotesDocumentUrl("/notes/pi/page.htm")?.kind, "html");
  });

  it("rejects images, chapter pages, external URLs, path traversal, and SVGs", () => {
    assert.equal(parseNotesDocumentUrl("/notes/pi/fig.webp"), null);
    assert.equal(parseNotesDocumentUrl("/notes/pi/01"), null);
    assert.equal(parseNotesDocumentUrl("/notes/pi/evil.svg"), null);
    assert.equal(parseNotesDocumentUrl("https://evil.com/notes/pi/demo.html"), null);
    assert.equal(parseNotesDocumentUrl("//evil.com/notes/pi/demo.html"), null);
    assert.equal(parseNotesDocumentUrl("/notes/pi/..demo.html"), null);
    assert.equal(parseNotesDocumentUrl("/notes/pi/files/demo.html"), null);
    assert.equal(parseNotesDocumentUrl("/notes/pi/demo.html?x=1"), null);
  });
});

describe("fmtBytes", () => {
  it("formats B, KB, and MB cleanly", () => {
    assert.equal(fmtBytes(512), "512 B");
    assert.equal(fmtBytes(1536), "1.5 KB");
    assert.equal(fmtBytes(2.5 * 1024 * 1024), "2.5 MB");
  });
});

describe("Mermaid SVG sizing and layout", () => {
  it("extracts natural dimensions from viewBox or width/height", () => {
    assert.deepEqual(
      parseSvgNaturalSize('<svg id="m1" viewBox="0 0 1420.4 680.2" width="100%">'),
      { width: 1421, height: 681 },
    );
    assert.deepEqual(
      parseSvgNaturalSize('<svg width="480px" height="300px"></svg>'),
      { width: 480, height: 300 },
    );
    assert.equal(parseSvgNaturalSize("<div>not svg</div>"), null);
  });

  it("computes layout keeping large diagrams readable and clamping zoom", () => {
    const large = computeMermaidLayout({ width: 1600, height: 900 }, 720, 1);
    assert.equal(large.isLarge, true);
    assert.equal(large.width, 1600);
    assert.equal(large.height, 900);
    assert.ok(large.fitScale < 1 && large.fitScale >= 0.25);

    const small = computeMermaidLayout({ width: 320, height: 200 }, 720, 1);
    assert.equal(small.isLarge, false);
    assert.equal(small.fitScale, 1);

    assert.equal(clampMermaidZoom(10), 3);
    assert.equal(clampMermaidZoom(0.01), 0.25);
  });
});
