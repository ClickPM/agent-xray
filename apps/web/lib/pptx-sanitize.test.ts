import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isSafeDataImageUrl,
  parsePptxRichText,
  parseSafeStyle,
  safeCssColor,
} from "./pptx-sanitize";

describe("parsePptxRichText", () => {
  it("preserves safe formatting tags and whitelisted inline styles", () => {
    const ast = parsePptxRichText(
      '<p style="text-align: center;"><span style="color: #2563eb; font-size: 24pt; font-weight: bold;">架构总览 &amp; 演进</span></p>',
    );
    assert.equal(ast.length, 1);
    const p = ast[0];
    assert.equal(p.type, "element");
    assert.equal(p.tag, "p");
    assert.deepEqual(p.style, { textAlign: "center" });
    assert.equal(p.children.length, 1);
    const span = p.children[0];
    assert.equal(span.type, "element");
    assert.equal(span.tag, "span");
    assert.deepEqual(span.style, { color: "#2563eb", fontSize: "24pt", fontWeight: "bold" });
    assert.deepEqual(span.children, [{ type: "text", text: "架构总览 & 演进" }]);
  });

  it("drops script/style/iframe subtrees and dangerous attributes", () => {
    const ast = parsePptxRichText(
      '<p onclick="alert(1)">hello<script>alert(2)</script><iframe src="https://evil.com">bad</iframe><style>body{display:none}</style><a href="javascript:alert(3)">click</a><a href="https://example.com">ok</a></p>',
    );
    assert.equal(ast.length, 1);
    const p = ast[0];
    assert.equal(p.type, "element");
    // Only "hello", downgraded span "click", and valid link "ok"
    assert.equal(p.children.length, 3);
    assert.deepEqual(p.children[0], { type: "text", text: "hello" });
    assert.equal(p.children[1].type, "element");
    assert.equal(p.children[1].tag, "span");
    assert.equal(p.children[1].href, undefined);
    assert.equal(p.children[2].type, "element");
    assert.equal(p.children[2].tag, "a");
    assert.equal(p.children[2].href, "https://example.com");
  });

  it("rejects CSS url() / expression() injection in styles", () => {
    assert.equal(parseSafeStyle("background-image: url(https://evil.com/x.png); color: red"), undefined);
    assert.equal(parseSafeStyle("width: expression(alert(1))"), undefined);
    assert.deepEqual(parseSafeStyle("color: #1a1a1a; position: fixed; z-index: 9999"), {
      color: "#1a1a1a",
    });
  });

  it("allows only bitmap data URLs and rejects SVG or external image URLs", () => {
    assert.equal(isSafeDataImageUrl("data:image/png;base64,iVBORw0KGgo="), true);
    assert.equal(isSafeDataImageUrl("data:image/jpeg;base64,/9j/4AAQ"), true);
    assert.equal(isSafeDataImageUrl("data:image/svg+xml;base64,PHN2Zz4="), false);
    assert.equal(isSafeDataImageUrl("https://evil.com/tracker.png"), false);
    assert.equal(isSafeDataImageUrl("javascript:alert(1)"), false);
  });

  it("validates safe CSS colors", () => {
    assert.equal(safeCssColor("#2563eb"), "#2563eb");
    assert.equal(safeCssColor("rgba(37, 99, 235, 0.5)"), "rgba(37, 99, 235, 0.5)");
    assert.equal(safeCssColor("url(https://evil.com)"), undefined);
  });
});
