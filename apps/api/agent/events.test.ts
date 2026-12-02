// 脱敏自测 fixtures + 41 事件清单 + 高频事件采样测试(R-PI-UPGRADE,docs/security.md §2)。
import { describe, expect, it } from "vitest";
import {
  ALL_EVENTS,
  createEventSampler,
  modeCounts,
  PI_SDK_VERSION,
  runSanitizeSelfTests,
  sanitizeEvent,
} from "./events";

describe("事件脱敏(docs/security.md §2)", () => {
  it("七组凭据/超大对象 fixtures 全部 PASS", () => {
    const results = runSanitizeSelfTests();
    expect(results).toHaveLength(7);
    for (const r of results) {
      expect(r.pass, `${r.name} — ${r.detail}`).toBe(true);
    }
  });

  it("41 事件 × 四模式计数与 pi 1.7.0 / docs/architecture.md 一致", () => {
    expect(PI_SDK_VERSION).toBe("1.7.0");
    expect(ALL_EVENTS).toHaveLength(41);
    expect(modeCounts()).toEqual({ notify: 22, veto: 7, chain: 10, takeover: 2, total: 41 });
  });
});

describe("R-PI-UPGRADE 新增 7 种事件白名单脱敏", () => {
  it("provider_stream_event 不泄 provider / api / model / data 原文,仅派生安全 streamType", () => {
    const out = sanitizeEvent("provider_stream_event", {
      type: "provider_stream_event",
      provider: "LEAK-PROVIDER-99",
      api: "openai-responses",
      model: "LEAK-MODEL-99",
      data: {
        type: "response.output_text.delta",
        delta: "SECRET-STREAM-TOKEN-sk-1234567890abcdef",
        apiKey: "LEAK-KEY-99",
      },
    }, undefined, 12) as Record<string, unknown>;

    expect(out).toEqual({
      type: "provider_stream_event",
      streamType: "response.output_text.delta",
      sampledOmitted: 12,
    });
    const s = JSON.stringify(out);
    for (const leaked of ["LEAK-PROVIDER-99", "LEAK-MODEL-99", "openai-responses", "SECRET-STREAM-TOKEN", "LEAK-KEY-99"]) {
      expect(s).not.toContain(leaked);
    }
  });

  it("cache_warming_decision 只透出 action,不泄 warmCost / missCost / continuationProbability", () => {
    const out = sanitizeEvent("cache_warming_decision", {
      type: "cache_warming_decision",
      action: "skip",
      warmCost: 0.00123,
      missCost: 0.04567,
      continuationProbability: 0.42,
    }) as Record<string, unknown>;
    expect(out).toEqual({ type: "cache_warming_decision", action: "skip" });
  });

  it("mcp_servers_change 只派生 serverCount,不透出 server 名称 / command / env / url", () => {
    const out = sanitizeEvent("mcp_servers_change", {
      type: "mcp_servers_change",
      servers: [{ name: "secret-srv", url: "https://secret.internal", env: { TOKEN: "SECRET" } }],
    }) as Record<string, unknown>;
    expect(out).toEqual({ type: "mcp_servers_change", serverCount: 1 });
    expect(JSON.stringify(out)).not.toContain("secret");
  });

  it("context_with_system 只派生 messageCount,不透出 systemPrompt 与 messages 正文", () => {
    const out = sanitizeEvent("context_with_system", {
      type: "context_with_system",
      systemPrompt: "TOP-SECRET-PROMPT",
      messages: [{ role: "user", content: "PRIVATE-MSG" }],
    }) as Record<string, unknown>;
    expect(out).toEqual({ type: "context_with_system", messageCount: 1 });
    expect(JSON.stringify(out)).not.toContain("TOP-SECRET-PROMPT");
    expect(JSON.stringify(out)).not.toContain("PRIVATE-MSG");
  });

  it("agent_before_settle / ui_prompt_start / ui_prompt_end 严格按白名单脱敏", () => {
    const settle = sanitizeEvent("agent_before_settle", {
      type: "agent_before_settle",
      continue: false,
      entries: [{ secret: "X" }],
      context: { secret: "Y" },
    }) as Record<string, unknown>;
    expect(settle).toEqual({ type: "agent_before_settle", continue: false });

    const uiStart = sanitizeEvent("ui_prompt_start", {
      type: "ui_prompt_start",
      reason: "ui_prompt",
      kind: "confirm",
      title: "SECRET-DIALOG-TITLE",
    }) as Record<string, unknown>;
    expect(uiStart).toEqual({ type: "ui_prompt_start", reason: "ui_prompt", kind: "confirm" });
    expect(JSON.stringify(uiStart)).not.toContain("SECRET-DIALOG-TITLE");
  });
});

describe("R-PI-UPGRADE 高频事件采样(createEventSampler)", () => {
  it("provider_stream_event 在时间窗内降采样并累计 sampledOmitted,终态/错误帧必直通", () => {
    const sampler = createEventSampler({ provider_stream_event: 250 });
    expect(sampler.shouldEmit("provider_stream_event", { data: { type: "chunk" } }, 1000)).toEqual({ emit: true });
    expect(sampler.shouldEmit("provider_stream_event", { data: { type: "chunk" } }, 1050)).toEqual({ emit: false });
    expect(sampler.shouldEmit("provider_stream_event", { data: { type: "chunk" } }, 1100)).toEqual({ emit: false });
    // 窗口到期放行,带上紧邻跳过的 2 条
    expect(sampler.shouldEmit("provider_stream_event", { data: { type: "chunk" } }, 1250)).toEqual({
      emit: true,
      sampledOmitted: 2,
    });
    // 窗口内遇到错误/结束帧必须立即放行
    expect(sampler.shouldEmit("provider_stream_event", { data: { type: "chunk" } }, 1260)).toEqual({ emit: false });
    expect(sampler.shouldEmit("provider_stream_event", { data: { type: "response.completed" } }, 1270)).toEqual({
      emit: true,
      sampledOmitted: 1,
    });
  });

  it("message_update 仅节流 *_delta,非 delta 边界帧必直通", () => {
    const sampler = createEventSampler({ message_update: 150 });
    expect(
      sampler.shouldEmit("message_update", { assistantMessageEvent: { type: "text_delta", delta: "a" } }, 100),
    ).toEqual({ emit: true });
    expect(
      sampler.shouldEmit("message_update", { assistantMessageEvent: { type: "text_delta", delta: "b" } }, 120),
    ).toEqual({ emit: false });
    expect(
      sampler.shouldEmit("message_update", { assistantMessageEvent: { type: "text_end" } }, 130),
    ).toEqual({ emit: true, sampledOmitted: 1 });
  });

  it("非高频事件永远直通", () => {
    const sampler = createEventSampler();
    for (let t = 0; t < 10; t++) {
      expect(sampler.shouldEmit("tool_call", { toolName: "notes_search" }, t)).toEqual({ emit: true });
    }
  });
});

describe("派生字段 handlers(R-SKILLS-2:谁裁决谁记录)", () => {
  const block = [{ extension: "xray-guard", returned: { block: true, reason: "脚本 rm.py 不在清单里" } }];

  it("tool_call / before_agent_start 透出 handlers 摘要;其它事件即使传了也不透出;不传就没有这个字段", () => {
    const tc = sanitizeEvent("tool_call", { type: "tool_call", toolCallId: "c1", toolName: "skill_run", input: { skill: "x" } }, block) as Record<string, unknown>;
    expect(tc.handlers).toEqual(block);
    expect(tc.inputPreview).toBeDefined();
    const bas = sanitizeEvent(
      "before_agent_start",
      { type: "before_agent_start", prompt: "hi", systemPrompt: "SECRET-SYSTEM-PROMPT-9" },
      [{ extension: "xray-skills", returned: { systemPromptDelta: 12, skills: ["a"] } }],
    ) as Record<string, unknown>;
    expect(bas.handlers).toEqual([{ extension: "xray-skills", returned: { systemPromptDelta: 12, skills: ["a"] } }]);
    expect(JSON.stringify(bas)).not.toContain("SECRET-SYSTEM-PROMPT-9");
    const other = sanitizeEvent("agent_start", { type: "agent_start" }, block) as Record<string, unknown>;
    expect(other).not.toHaveProperty("handlers");
    const none = sanitizeEvent("tool_call", { type: "tool_call", toolName: "x" }) as Record<string, unknown>;
    expect(none).not.toHaveProperty("handlers");
  });

  it("returned 为 undefined 时不出现 returned 键(放行 / 未注入),扩展名截到 64", () => {
    const tc = sanitizeEvent("tool_call", { type: "tool_call", toolName: "x" }, [{ extension: "e".repeat(100), returned: undefined }]) as {
      handlers: Array<Record<string, unknown>>;
    };
    expect(tc.handlers[0]).toEqual({ extension: "e".repeat(64) });
    expect(tc.handlers[0]).not.toHaveProperty("returned");
  });

  it("returned 仍过 sanitizeValue:凭据键置 [redacted]、长串截断;整体仍受 MAX_EVENT_BYTES", () => {
    const tc = sanitizeEvent("tool_call", { type: "tool_call", toolName: "x" }, [
      { extension: "g", returned: { block: true, reason: "r".repeat(1000), apiKey: "sk-should-not-leak-0123456789" } },
    ]) as { handlers: Array<{ returned: Record<string, unknown> }> };
    expect(tc.handlers[0].returned.apiKey).toBe("[redacted]");
    expect(String(tc.handlers[0].returned.reason).length).toBeLessThan(1000);
    expect(JSON.stringify(tc).length).toBeLessThanOrEqual(8_192);
  });
});

describe("R-LEAK · model_select 不带 provider / model(docs/security.md §2 R-LEAK 补记)", () => {
  const model = {
    provider: "LEAK-PROVIDER-1",
    id: "LEAK-MODEL-ID-2",
    name: "LEAK-MODEL-NAME-3",
    baseUrl: "https://LEAK-HOST-4.example",
    apiKey: "sk-LEAK-KEY-5-0123456789",
  };

  it("键集合恰为 {type, source};四个配置值深度都找不到", () => {
    const out = sanitizeEvent("model_select", {
      type: "model_select",
      model,
      previousModel: { ...model, id: "LEAK-PREV-ID-6" },
      source: "set",
    }) as Record<string, unknown>;

    expect(Object.keys(out).sort()).toEqual(["source", "type"]);
    expect(out.source).toBe("set");
    const s = JSON.stringify(out);
    for (const leaked of [...Object.values(model), "LEAK-PREV-ID-6"]) {
      expect(s, `泄了 ${leaked}`).not.toContain(leaked);
    }
  });

  it("source 是闭集(set / cycle / restore),仍照原样透出 —— 事件行本身没被删掉", () => {
    for (const source of ["set", "cycle", "restore"]) {
      const out = sanitizeEvent("model_select", { type: "model_select", model, source }) as Record<string, unknown>;
      expect(out).toEqual({ type: "model_select", source });
    }
  });
});
