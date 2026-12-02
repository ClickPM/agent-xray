import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  escapeBareSessionReference,
  hasBoxDrawingChars,
  normalizeChatMarkdown,
  splitStreamingBlocks,
} from "./markdown-enhance";

describe("markdown-enhance", () => {
  it("清洗 ANSI 并保护裸 <session-reference>(行内代码与围栏不动)", () => {
    assert.equal(
      escapeBareSessionReference("提到 <session-reference> 和 `<session-reference>` 标签"),
      "提到 &lt;session-reference&gt; 和 `<session-reference>` 标签",
    );
    const out = normalizeChatMarkdown("\x1b[31m红字\x1b[0m <session-reference>\n```html\n<session-reference>\n```");
    assert.ok(out.includes("红字 &lt;session-reference&gt;"));
    assert.ok(out.includes("```html\n<session-reference>\n```"));
  });

  it("行内代码里的 <pre> 不破坏后续 $$ 块级公式规范化", () => {
    const src = "先说 `<pre>` 标签\n\n\\[a^2 + b^2 = c^2\\]";
    const out = normalizeChatMarkdown(src);
    assert.ok(out.includes("$$\na^2 + b^2 = c^2\n$$"));
  });

  it("检测树形框线字符", () => {
    assert.equal(hasBoxDrawingChars("├── src/\n└── index.ts"), true);
    assert.equal(hasBoxDrawingChars("plain paragraph"), false);
  });

  it("splitStreamingBlocks 仅在围栏外按空行切块,不把代码围栏拆开且无损拼接", () => {
    const doc = "第一段\n\n```ts\nconst a = 1;\n\nconst b = 2;\n```\n\n第三段";
    const blocks = splitStreamingBlocks(doc);
    assert.equal(blocks.length, 3);
    assert.equal(blocks.join(""), doc);
    assert.equal(blocks[0].trim(), "第一段");
    assert.ok(blocks[1].includes("const a = 1;\n\nconst b = 2;"));
    assert.equal(blocks[2].trim(), "第三段");
  });
});
