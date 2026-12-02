import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseSlashAction, resolveSlashCompletion } from "./slash-commands";

describe("slash-commands", () => {
  it("键入 `/` 时列出命令并支持前缀过滤", () => {
    const all = resolveSlashCompletion("/");
    assert.equal(all.kind, "command");
    assert.ok(all.items.length >= 6);

    const filtered = resolveSlashCompletion("/re");
    assert.equal(filtered.kind, "command");
    assert.deepEqual(filtered.items.map((c) => c.name), ["research"]);
  });

  it("键入 `/research ` 时提供参数补全", () => {
    const args = resolveSlashCompletion("/research sec");
    assert.equal(args.kind, "argument");
    assert.equal(args.command.name, "research");
    assert.equal(args.items[0].value, "security");
  });

  it("多行内容或非 `/` 开头不触发补全", () => {
    assert.equal(resolveSlashCompletion("hello /research").kind, "none");
    assert.equal(resolveSlashCompletion("/research\nsecond line").kind, "none");
  });

  it("parseSlashAction 正确分发本地命令与提示词命令", () => {
    assert.deepEqual(parseSlashAction("/new"), { kind: "new" });
    assert.deepEqual(parseSlashAction("/tools"), { kind: "panel", panel: "tools" });
    assert.deepEqual(parseSlashAction("/density compact"), { kind: "density", density: "compact" });

    const r = parseSlashAction("/research security");
    assert.equal(r?.kind, "prompt");
    if (r?.kind === "prompt") assert.ok(r.text.includes("researcher") && r.text.includes("security"));

    assert.equal(parseSlashAction("/unknown-cmd"), null);
    assert.equal(parseSlashAction("普通问题"), null);
  });
});
