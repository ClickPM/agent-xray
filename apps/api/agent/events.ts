// pi SDK 41 种扩展事件 × 四模式清单 + 事件流脱敏 + 高频事件降采样(docs/security.md §2 强约束)。
// R1 在 spike/ 建立(34 事件),R3 迁入 agent 服务,R-PI-UPGRADE(2026-12-01)随
// `@earendil-works/pi-coding-agent@1.7.0` 扩至 41 种扩展事件,并对高频流事件施加采样。
//
// 事件名以 @earendil-works/pi-coding-agent@1.7.0 dist/core/extensions/types.d.ts
// 的 41 个 `pi.on()` 重载为准;模式按 handler result 语义划分:
//   veto     = result 可取消/拦截(cancel / block / trust / stop 裁决)
//   chain    = result(或就地改写)沿链传递、影响后续处理
//   takeover = result 可完全接管处理(handled / 替换执行)
//   notify   = 纯通知,无影响流程的 result
// 实测计数 notify 22 / veto 7 / chain 10 / takeover 2 = 41。
//
// 【provider 名 / model id / model name / 费用字段不进轨迹流】(R-LEAK & R-PI-UPGRADE)——
// 与 R-TOOLS「配置面不公开」、R-TOOLCARDS「会话区不显示模型名」同一口径:白名单不放行它们,
// 派生项(EVENT_DERIVED)也不许把它们并回来。轨迹流是公开的(/trace/stream 无鉴权)。

import { previewText, sanitizeValue } from "../shared/redact";

// R3 的调用点(agent/ask.ts、agent/runtime.ts)从本模块取脱敏工具,R4 迁移后
// 保持同一入口,避免调用点为一次搬家而全量改写。
export { previewText, safeErrorText, sanitizeValue } from "../shared/redact";

export const PI_SDK_VERSION = "1.7.0";

export type EventMode = "notify" | "veto" | "chain" | "takeover";

export const EVENT_MODES: Record<string, EventMode> = {
  // veto(7)
  project_trust: "veto",
  session_before_switch: "veto",
  session_before_fork: "veto",
  session_before_compact: "veto",
  session_before_tree: "veto",
  tool_call: "veto",
  cache_warming_decision: "veto",
  // chain(10)
  resources_discover: "chain",
  context: "chain",
  context_with_system: "chain",
  before_provider_request: "chain",
  before_provider_headers: "chain",
  before_agent_start: "chain",
  agent_before_settle: "chain",
  turn_end: "chain",
  message_end: "chain",
  tool_result: "chain",
  // takeover(2)
  input: "takeover",
  user_bash: "takeover",
  // notify(22)
  session_start: "notify",
  session_info_changed: "notify",
  session_compact: "notify",
  session_compact_failed: "notify",
  session_shutdown: "notify",
  mcp_servers_change: "notify",
  session_tree: "notify",
  after_provider_response: "notify",
  provider_stream_event: "notify",
  agent_start: "notify",
  agent_end: "notify",
  agent_settled: "notify",
  ui_prompt_start: "notify",
  ui_prompt_end: "notify",
  turn_start: "notify",
  message_start: "notify",
  message_update: "notify",
  tool_execution_start: "notify",
  tool_execution_update: "notify",
  tool_execution_end: "notify",
  model_select: "notify",
  thinking_level_select: "notify",
};

export const ALL_EVENTS = Object.keys(EVENT_MODES);

export function modeCounts(): Record<EventMode, number> & { total: number } {
  const counts = { notify: 0, veto: 0, chain: 0, takeover: 0, total: 0 };
  for (const mode of Object.values(EVENT_MODES)) {
    counts[mode]++;
    counts.total++;
  }
  return counts;
}

// —— 高频事件采样(R-PI-UPGRADE,docs/security.md §2)——
//
// `provider_stream_event` / `message_update` / `tool_execution_update` 在单次回复期间
// 可达每秒上百次;逐条落库与推 SSE 会冲垮缓冲队列与前端渲染。这里按会话做最小间隔采样:
//   - 窗口首帧与关键边界帧(终态 / 错误 / 工具首次 update / 非 delta 的 message_update)必放行;
//   - 窗口内的连续流帧跳过并累加计数,挂在下一条放行事件的 `sampledOmitted` 派生字段上;
//   - 非高频事件不受影响(always emit)。

/** 高频事件的默认最小采样间隔(ms)。 */
export const HIGH_FREQ_SAMPLE_INTERVAL_MS: Readonly<Record<string, number>> = {
  provider_stream_event: 250,
  message_update: 150,
  tool_execution_update: 200,
};

const SAFE_STREAM_TYPE_RE = /^[a-zA-Z0-9._:-]{1,48}$/;
const IMPORTANT_STREAM_TYPE_RE = /(?:error|fail|done|stop|complete|start|end|finish)/i;
const DELTA_ASSISTANT_EVENT_RE = /_delta$/;

function extractSafeStreamType(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const rec = data as Record<string, unknown>;
  const raw = typeof rec.type === "string" ? rec.type : typeof rec.event === "string" ? rec.event : undefined;
  if (!raw || !SAFE_STREAM_TYPE_RE.test(raw)) return undefined;
  return raw;
}

/** 单个工具调用允许直通的离散阶段更新数(web_search 4 / skill_run 4 / generate_image 6);超出再节流 */
const TOOL_UPDATE_BURST_ALLOW = 6;

function isAlwaysEmitHighFreq(
  eventType: string,
  event: unknown,
  toolUpdateCounts: Map<string, number>,
): boolean {
  if (typeof event !== "object" || event === null) return false;
  const rec = event as Record<string, unknown>;
  if (eventType === "message_update") {
    const sub = rec.assistantMessageEvent;
    const subType = typeof sub === "object" && sub !== null ? (sub as { type?: unknown }).type : undefined;
    // 只对 *_delta 节流;start / end / done / error 全部直通
    return typeof subType === "string" && !DELTA_ASSISTANT_EVENT_RE.test(subType);
  }
  if (eventType === "provider_stream_event") {
    const st = extractSafeStreamType(rec.data);
    return st !== undefined && IMPORTANT_STREAM_TYPE_RE.test(st);
  }
  if (eventType === "tool_execution_update") {
    const id = typeof rec.toolCallId === "string" && rec.toolCallId ? rec.toolCallId : "_default";
    const count = (toolUpdateCounts.get(id) ?? 0) + 1;
    toolUpdateCounts.set(id, count);
    return count <= TOOL_UPDATE_BURST_ALLOW;
  }
  return false;
}

export interface SampleDecision {
  emit: boolean;
  /** 本次放行之前紧邻被采样跳过的同类型事件条数(仅 emit=true 且 >0 时有值) */
  sampledOmitted?: number;
}

export interface EventSampler {
  /** 判定一条事件是否放行。高频事件按间隔节流,其余事件永远 `{ emit: true }`。 */
  shouldEmit(eventType: string, event: unknown, now?: number): SampleDecision;
  /** 轮次结束或需要重置时清空窗口计数 */
  reset(): void;
}

export function createEventSampler(
  intervals: Readonly<Record<string, number>> = HIGH_FREQ_SAMPLE_INTERVAL_MS,
): EventSampler {
  const lastEmitAt = new Map<string, number>();
  const omitted = new Map<string, number>();
  const toolUpdateCounts = new Map<string, number>();

  return {
    shouldEmit(eventType, event, now = Date.now()) {
      const interval = intervals[eventType];
      if (interval === undefined) return { emit: true };

      const prev = lastEmitAt.get(eventType);
      const force = prev === undefined || isAlwaysEmitHighFreq(eventType, event, toolUpdateCounts);
      if (force || now - prev >= interval) {
        lastEmitAt.set(eventType, now);
        const skipped = omitted.get(eventType) ?? 0;
        if (skipped > 0) omitted.set(eventType, 0);
        return skipped > 0 ? { emit: true, sampledOmitted: skipped } : { emit: true };
      }

      omitted.set(eventType, (omitted.get(eventType) ?? 0) + 1);
      return { emit: false };
    },

    reset() {
      lastEmitAt.clear();
      omitted.clear();
      toolUpdateCounts.clear();
    },
  };
}

// —— 事件脱敏:逐事件字段白名单(docs/security.md §2 强制)——
// 只有白名单里的顶层字段会被复制,未知字段(含未来 SDK 新增的任何凭据字段)一律丢弃。
// 富对象字段分两类处理(adversarial review 整改):
//   - payload / headers / preparation / 完整 message / provider_stream_event.data:永不放行,派生摘要替代;
//   - 工具入参/出参(args/result/input/content/partialResult):不复制结构,压成
//     单条截断文本预览(previewText),序列化时凭据键置 [redacted]、字符串值过
//     凭据模式清洗——未知嵌套字段不可能以结构形式存活。
// 放行的值仍经 sanitizeValue(截断 + 键数上限 + 凭据键/值兜底);单事件序列化超
// MAX_EVENT_BYTES 整体降级为 {type, oversized}。
const MAX_EVENT_BYTES = 8_192;

/** 每个事件允许透出的顶层字段(值仍经 sanitizeValue)。未列出的事件只透出 type。 */
const EVENT_FIELD_WHITELIST: Record<string, string[]> = {
  project_trust: ["type", "cwd"],
  resources_discover: ["type", "cwd", "reason"],
  session_start: ["type", "reason", "previousSessionFile"],
  session_info_changed: ["type", "name"],
  session_before_switch: ["type", "reason", "targetSessionFile"],
  session_before_fork: ["type", "entryId", "position"],
  session_before_compact: ["type", "reason", "willRetry"],
  session_compact: ["type", "reason", "willRetry", "fromExtension"],
  session_compact_failed: ["type", "reason", "errorMessage", "aborted", "willRetry", "fromExtension"],
  session_shutdown: ["type", "reason"],
  mcp_servers_change: ["type"], // servers 永不放行原结构,只派生 serverCount
  session_before_tree: ["type"],
  session_tree: ["type", "newLeafId", "oldLeafId", "fromExtension"],
  context: ["type"],
  context_with_system: ["type"], // systemPrompt / messages 永不放行
  cache_warming_decision: ["type", "action"], // warmCost / missCost / continuationProbability 永不放行
  before_provider_request: ["type"], // payload: unknown,永不放行
  before_provider_headers: ["type"], // headers 永不放行
  after_provider_response: ["type", "status"], // headers 永不放行
  provider_stream_event: ["type"], // provider / api / model / raw data 永不放行
  before_agent_start: ["type", "prompt"],
  agent_start: ["type"],
  agent_end: ["type"],
  agent_before_settle: ["type", "continue"], // entries / context / outcome 永不放行
  agent_settled: ["type"],
  ui_prompt_start: ["type", "reason", "kind"], // title 不放行
  ui_prompt_end: ["type", "reason", "kind"], // title 不放行
  turn_start: ["type", "turnIndex", "timestamp"],
  turn_end: ["type", "turnIndex"],
  message_start: ["type"],
  message_update: ["type"],
  message_end: ["type"],
  // 工具入参/出参不放行原对象,一律派生为截断文本预览(见 EVENT_DERIVED)
  tool_execution_start: ["type", "toolCallId", "toolName"],
  tool_execution_update: ["type", "toolCallId", "toolName"],
  tool_execution_end: ["type", "toolCallId", "toolName", "isError"],
  model_select: ["type", "source"],
  thinking_level_select: ["type", "level", "previousLevel"],
  tool_call: ["type", "toolCallId", "toolName"],
  tool_result: ["type", "toolCallId", "toolName", "isError"],
  user_bash: ["type", "command", "excludeFromContext", "cwd"],
  input: ["type", "text", "source", "streamingBehavior"],
};

/**
 * 对话消息(AgentMessage)只透出角色 + 文本预览,不复制完整结构。
 * 预览必须过 previewText(codex review P1):正文可能出现凭据形态的串。
 */
function summarizeMessage(m: unknown): unknown {
  if (typeof m !== "object" || m === null) return undefined;
  const msg = m as { role?: unknown; content?: unknown };
  let preview = "";
  if (typeof msg.content === "string") {
    preview = msg.content;
  } else if (Array.isArray(msg.content)) {
    preview = msg.content
      .map((b) => (typeof b === "object" && b !== null && "text" in b ? String((b as { text: unknown }).text) : ""))
      .join("");
  }
  return {
    role: typeof msg.role === "string" ? msg.role : undefined,
    preview: previewText(preview, 200),
  };
}

/** 流式增量事件只透出 type/contentIndex/delta(delta 过 previewText)。 */
function summarizeAssistantEvent(v: unknown): unknown {
  if (typeof v !== "object" || v === null) return undefined;
  const a = v as { type?: unknown; contentIndex?: unknown; delta?: unknown };
  return {
    type: typeof a.type === "string" ? a.type : undefined,
    contentIndex: typeof a.contentIndex === "number" ? a.contentIndex : undefined,
    delta: a.delta === undefined ? undefined : previewText(a.delta),
  };
}

/** 富对象字段的派生摘要(替代原值,不复制未知结构)。 */
const EVENT_DERIVED: Record<string, (e: Record<string, unknown>) => Record<string, unknown>> = {
  mcp_servers_change: (e) => ({ serverCount: Array.isArray(e.servers) ? e.servers.length : 0 }),
  context: (e) => ({ messageCount: Array.isArray(e.messages) ? e.messages.length : 0 }),
  context_with_system: (e) => ({ messageCount: Array.isArray(e.messages) ? e.messages.length : 0 }),
  provider_stream_event: (e) => {
    const streamType = extractSafeStreamType(e.data);
    return streamType !== undefined ? { streamType } : {};
  },
  agent_end: (e) => ({ messageCount: Array.isArray(e.messages) ? e.messages.length : 0 }),
  turn_end: (e) => ({
    message: summarizeMessage(e.message),
    toolResultCount: Array.isArray(e.toolResults) ? e.toolResults.length : 0,
  }),
  message_start: (e) => ({ message: summarizeMessage(e.message) }),
  message_end: (e) => ({ message: summarizeMessage(e.message) }),
  message_update: (e) => ({ assistantMessageEvent: summarizeAssistantEvent(e.assistantMessageEvent) }),
  // model_select 【没有派生项】(R-LEAK):`model` / `previousModel` 是 `{provider, id, name, …}`,
  // 事件本身仍记录,`data` 只剩白名单的 `{type, source}`。
  tool_execution_start: (e) => ({ argsPreview: previewText(e.args) }),
  tool_execution_update: (e) => ({ partialResultPreview: previewText(e.partialResult) }),
  tool_execution_end: (e) => ({ resultPreview: previewText(e.result) }),
  tool_call: (e) => ({ inputPreview: previewText(e.input) }),
  tool_result: (e) => ({ contentPreview: previewText(e.content) }),
};

/**
 * 带派生字段 `handlers` 的事件(R-SKILLS-2):`tool_call` 由守卫扩展落笔、`before_agent_start` 由注入扩展落笔。
 * 其它事件即使传了 handlers 也不透出 —— 白名单的意义就是不认识的不放行。
 */
const HANDLER_EVENTS = new Set(["tool_call", "before_agent_start"]);

export interface EventHandlerRecord {
  extension: string;
  returned?: unknown;
}

export function sanitizeEvent(
  eventType: string,
  event: unknown,
  handlers?: EventHandlerRecord[],
  sampledOmitted?: number,
): unknown {
  if (typeof event !== "object" || event === null) return { type: eventType };
  const src = event as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const field of EVENT_FIELD_WHITELIST[eventType] ?? ["type"]) {
    if (field in src) out[field] = sanitizeValue(src[field]);
  }
  const derive = EVENT_DERIVED[eventType];
  if (derive) Object.assign(out, derive(src));
  if (typeof sampledOmitted === "number" && Number.isInteger(sampledOmitted) && sampledOmitted > 0) {
    out.sampledOmitted = sampledOmitted;
  }
  if (handlers !== undefined && HANDLER_EVENTS.has(eventType)) {
    // 只按名取两个字段,不 spread:将来 HandlerRecord 上多出什么,这里不点名就出不去
    out.handlers = handlers.map((h) => ({
      extension: typeof h.extension === "string" ? h.extension.slice(0, 64) : "?",
      ...(h.returned !== undefined && { returned: sanitizeValue(h.returned) }),
    }));
  }
  // 单事件总量上限:进内存队列 / SSE 前的最终断言(adversarial review 整改)
  try {
    if (JSON.stringify(out).length > MAX_EVENT_BYTES) return { type: eventType, oversized: true };
  } catch {
    return { type: eventType, unserializable: true };
  }
  return out;
}

// —— 脱敏自测 fixtures(agent/events.test.ts 断言)——
export interface SanitizeSelfTest {
  name: string;
  pass: boolean;
  detail: string;
}

export function runSanitizeSelfTests(): SanitizeSelfTest[] {
  const results: SanitizeSelfTest[] = [];
  const leakCheck = (name: string, eventType: string, event: unknown, secrets: string[]) => {
    const s = JSON.stringify(sanitizeEvent(eventType, event));
    const leaked = secrets.filter((x) => s.includes(x));
    results.push({
      name,
      pass: leaked.length === 0,
      detail: leaked.length === 0 ? `clean, ${s.length}B` : `LEAKED: ${leaked.join(",")}`,
    });
  };

  leakCheck(
    "tool_result 凭据键变体",
    "tool_execution_end",
    {
      type: "tool_execution_end",
      toolCallId: "t1",
      toolName: "demo",
      isError: false,
      result: {
        access_token: "SECRET-AT-1",
        refreshToken: "SECRET-RT-2",
        client_secret: "SECRET-CS-3",
        password: "SECRET-PW-4",
        private_key: "SECRET-PK-5",
      },
    },
    ["SECRET-AT-1", "SECRET-RT-2", "SECRET-CS-3", "SECRET-PW-4", "SECRET-PK-5"],
  );
  leakCheck(
    "tool_args 深层嵌套凭据键",
    "tool_execution_start",
    { type: "tool_execution_start", toolCallId: "t2", toolName: "demo", args: { cfg: { nested: { apiKey: "SECRET-NESTED-6" } } } },
    ["SECRET-NESTED-6"],
  );
  leakCheck(
    "字符串值内 Bearer/sk- 串",
    "tool_execution_start",
    {
      type: "tool_execution_start",
      toolCallId: "t3",
      toolName: "demo",
      args: { cmd: "curl -H 'Authorization: Bearer abcdef1234567890' https://x", note: "key=sk-abcdefghij0123456789" },
    },
    ["abcdef1234567890", "sk-abcdefghij0123456789"],
  );
  leakCheck(
    "provider headers 不透出",
    "before_provider_headers",
    { type: "before_provider_headers", headers: { Authorization: "SECRET-AUTH-7" } },
    ["SECRET-AUTH-7"],
  );
  leakCheck(
    "未知顶层字段丢弃",
    "agent_start",
    { type: "agent_start", futureCredentialField: "SECRET-FUT-8" },
    ["SECRET-FUT-8"],
  );

  leakCheck(
    "消息正文里的凭据串(公开 SSE 的出口)",
    "message_end",
    {
      type: "message_end",
      message: {
        role: "user",
        content: "帮我看看这个 key 对不对:sk-abcdefghij0123456789,还有 Bearer abcdef1234567890",
      },
    },
    ["sk-abcdefghij0123456789", "abcdef1234567890"],
  );

  const big: Record<string, string> = {};
  for (let i = 0; i < 2000; i++) big[`k${i}`] = "x".repeat(40);
  const bigOut = JSON.stringify(sanitizeEvent("tool_execution_end", { type: "tool_execution_end", toolCallId: "t4", toolName: "demo", isError: false, result: big }));
  results.push({
    name: "超大对象受限于 MAX_EVENT_BYTES",
    pass: bigOut.length <= MAX_EVENT_BYTES,
    detail: `${bigOut.length}B (cap ${MAX_EVENT_BYTES}B)`,
  });

  return results;
}
