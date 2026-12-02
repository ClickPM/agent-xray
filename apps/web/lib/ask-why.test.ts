// R-CROSSLINK 验收 #2 / #3 / #11:追问文案的两种形状 + 预填的三条边界
// (长度上限 1000 整段丢弃 / 去控制字符 / `?ask=` 的解析)。
// 纯函数测试,不起 Next。经 `dev.ps1 test` → `bun test lib` 运行(node:test 写法,零新增依赖)。
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { askWhyText, readAskParam, sanitizePrefill, MAX_PREFILL } from "./ask-why";
import type { TraceRow } from "./types";

const row = (over: Partial<TraceRow>): TraceRow => ({
  key: "s12",
  seq: 12,
  eventType: "context",
  name: "context",
  ms: 12,
  dur: "12ms",
  color: "#0055ff",
  ...over,
});

describe("askWhyText", () => {
  it("工具行:带 Turn 标签 / 工具名 / 入参摘要", () => {
    const text = askWhyText(
      row({
        eventType: "tool_call",
        name: "tool_call · web_search",
        toolCallId: "call_1",
        toolName: "web_search",
        inputPreview: '{"query":"encore bun runtime"}',
      }),
      "Turn 2",
    );
    assert.equal(text, '在 Turn 2 里你调用了 web_search,入参是 {"query":"encore bun runtime"}。为什么要这么做?');
  });

  it("非工具行:只有 Turn 标签与事件名", () => {
    assert.equal(askWhyText(row({}), "Turn 2"), "在 Turn 2 里 context 这一步做了什么?为什么需要它?");
  });

  it("文案里不出现 seq / 行号 —— 访客与模型都看不到那个号", () => {
    const r = row({ seq: 987, key: "s987", eventType: "before_agent_start", name: "before_agent_start" });
    const text = askWhyText(r, "Turn 1");
    assert.ok(!text.includes("987"));
    assert.ok(!text.includes("s987"));
  });

  it("tool_call 但没有 toolName(理论上不会发生)退回非工具形状,不编工具名", () => {
    const text = askWhyText(row({ eventType: "tool_call", name: "tool_call" }), "Turn 1");
    assert.equal(text, "在 Turn 1 里 tool_call 这一步做了什么?为什么需要它?");
  });

  it("没有入参摘要时只问「为什么调用它」,不留一个空的「入参是 」", () => {
    const text = askWhyText(row({ eventType: "tool_call", toolName: "notes_search", inputPreview: "   " }), "Turn 3");
    assert.equal(text, "在 Turn 3 里你调用了 notes_search。为什么要这么做?");
  });

  it("入参摘要超长时收到 120 字并接 …(整句仍远在预填上限内)", () => {
    const long = "x".repeat(400);
    const text = askWhyText(row({ eventType: "tool_call", toolName: "bash", inputPreview: long }), "Turn 1");
    assert.ok(text.includes(`${"x".repeat(120)}…`));
    assert.ok(!text.includes("x".repeat(121)));
    assert.ok(text.length < MAX_PREFILL);
  });

  it("Turn 标签为空时退到「这一轮」,不生成「在  里」", () => {
    assert.equal(askWhyText(row({}), "  "), "在 这一轮 里 context 这一步做了什么?为什么需要它?");
  });
});

describe("sanitizePrefill", () => {
  it("正常文本原样返回(去首尾空白)", () => {
    assert.equal(sanitizePrefill("  为什么这么做?  "), "为什么这么做?");
  });

  it("超过 1000 字整段丢弃 —— 不截断(截断会产生一句被改过的话)", () => {
    assert.equal(sanitizePrefill("a".repeat(MAX_PREFILL)), "a".repeat(MAX_PREFILL));
    assert.equal(sanitizePrefill("a".repeat(MAX_PREFILL + 1)), null);
  });

  it("长度按清洗前的原文算:一段超长的不可见字符不因清洗后变短而放行", () => {
    assert.equal(sanitizePrefill("​".repeat(MAX_PREFILL + 1)), null);
  });

  it("U+2028 / U+2029 也要去掉 —— 它们是 Zl / Zp,不在 Cc / Cf 里,却当换行渲染", () => {
    // /?ask=safe%E2%80%A8hidden:看起来只有一行,后半句被推到框外(codex 第 2 轮 P2)
    assert.equal(sanitizePrefill("safe" + String.fromCharCode(0x2028) + "hidden"), "safehidden");
    assert.equal(sanitizePrefill("a" + String.fromCharCode(0x2029) + "b"), "ab");
    assert.equal(sanitizePrefill(String.fromCharCode(0x2028, 0x2029)), null);
  });

  it("控制字符与零宽 / bidi 一律去掉(输入框看得见才是兜底)", () => {
    assert.equal(sanitizePrefill("前\n中\t后\u0000\u007f"), "前中后");
    assert.equal(sanitizePrefill("看​不‮见"), "看不见");
  });

  it("空、纯空白、纯控制字符、非字符串都判为没有预填", () => {
    assert.equal(sanitizePrefill(""), null);
    assert.equal(sanitizePrefill("   "), null);
    assert.equal(sanitizePrefill("\n\n"), null);
    assert.equal(sanitizePrefill(null), null);
    assert.equal(sanitizePrefill(undefined), null);
    assert.equal(sanitizePrefill(42 as unknown as string), null);
  });
});

describe("readAskParam", () => {
  it("读 ?ask= 并过同一条边界", () => {
    assert.equal(readAskParam("?ask=%E4%B8%BA%E4%BB%80%E4%B9%88"), "为什么");
    assert.equal(readAskParam("?foo=1&ask=hello%20world"), "hello world");
  });

  it("没有 ask / 空 ask / 超长 ask 都回 null", () => {
    assert.equal(readAskParam(""), null);
    assert.equal(readAskParam("?foo=1"), null);
    assert.equal(readAskParam("?ask="), null);
    assert.equal(readAskParam(`?ask=${"a".repeat(MAX_PREFILL + 1)}`), null);
  });

  it("同名参数出现多次时取第一个(URLSearchParams 的既定语义)", () => {
    assert.equal(readAskParam("?ask=one&ask=two"), "one");
  });
});
