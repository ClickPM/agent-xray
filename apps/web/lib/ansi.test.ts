import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { stripAnsi } from "./ansi";

describe("stripAnsi", () => {
  it("剥离 SGR 颜色、OSC 超链接与 pi-tui 光标标记", () => {
    assert.equal(stripAnsi("\x1b[32mhello\x1b[0m \x1b_pi:c\x07world"), "hello world");
    assert.equal(stripAnsi("\x1b]8;;https://example.com\x07link\x1b]8;;\x07"), "link");
  });

  it("纯文本零改动", () => {
    const s = "普通中文 + `code` + $x^2$";
    assert.equal(stripAnsi(s), s);
  });
});
