// R-TOOLCARDS + R-PI-UPGRADE:一轮对话的「记录员」—— 喂 pi 会话事件,吐对话流帧与落库 payload。
//
// 脱敏口径不新造(docs/security.md §2):inputPreview / resultPreview 一律经 shared/redact.ts 的 previewText,
// 帧与 payload 里只有摘要字符串与受控嵌套调用摘要(codemodeCalls,不含 cost / model / provider)。
import { previewText } from "../shared/redact";

export type CodemodeNestedStatus = "running" | "ok" | "error" | "cancelled";

/** R-PI-UPGRADE:codemode 脚本内单次嵌套工具调用的脱敏摘要(永不透出 cost / provider / model)。 */
export interface CodemodeCallSummary {
  name: string;
  args: string;
  status: CodemodeNestedStatus;
  durationMs?: number;
  error?: string;
}

/** 一次工具调用在会话区的记录(落库 payload 的元素,也是历史回放端点透出的形状)。 */
export interface ToolCallRecord {
  /** 与轨迹流同一 id,用于双向定位 */
  toolCallId: string;
  name: string;
  /** 工具开始执行时 content 已累积的 JS 字符串长度 —— 卡片插在这个偏移处 */
  at: number;
  /** previewText(args):单行、截断、凭据脱敏 */
  inputPreview: string;
  /** previewText(result 的文本);无 end 事件(provider 中途 abort)时为空串 */
  resultPreview: string;
  isError: boolean;
  /** 无 end 事件时缺省 —— 前端显示为错误态、耗时留空 */
  durationMs?: number;
  /** R-PI-UPGRADE:codemode 脚本的嵌套调用列表(脱敏、有界 ≤ 30 条) */
  codemodeCalls?: CodemodeCallSummary[];
}

/** 一轮的处理过程摘要:折叠行(画板 2l)要的四项里的三项,第四项(有无失败)由 toolCalls 派生。 */
export interface TurnRecord {
  /** 本轮助手 message_end 计数(= Timeline 的 Turn 数) */
  modelRoundTrips: number;
  /** 访客消息落库 → 收尾的总耗时 */
  turnMs: number;
  toolCalls: ToolCallRecord[];
}

/** 落库形态(`messages.payload`;只在本轮有工具调用时写)。 */
export interface TurnPayload extends TurnRecord {
  v: 1;
}

/** 收尾帧(done / error)追加的两个数。**不带** model / provider / token / 费用(规则 8 / 9)。 */
export interface TurnSummary {
  modelRoundTrips: number;
  turnMs: number;
}

/** 对话流帧(`ask.ts` 原样发出;契约见 ask.ts 文件头与 apps/api/agent/README.md)。 */
export type TurnFrame =
  | { event: "delta"; data: { text: string } }
  | { event: "tool_start"; data: { toolCallId: string; name: string; at: number; inputPreview: string } }
  | {
      event: "tool_end";
      data: {
        toolCallId: string;
        resultPreview: string;
        isError: boolean;
        durationMs: number;
        codemodeCalls?: CodemodeCallSummary[];
      };
    };

export interface TurnRecorder {
  /** 喂一个 pi 会话事件;返回要发给客户端的帧(可能为空)。不认识的事件一律忽略。 */
  feed(event: unknown): TurnFrame[];
  /** 到目前为止累积的助手正文(= 落库的 content) */
  readonly text: string;
  /**
   * 收尾:把没等到 end 的工具调用按错误态兜底,算出总耗时。
   * `payload` 只在有工具调用时存在 —— 没有就是 undefined,落库写 NULL。
   */
  finish(): { summary: TurnSummary; payload?: TurnPayload };
}

/** 画板 2m:截断由服务端在切断处接 `…(已截断)`;previewText 的截断位置与长度照旧。 */
const TRUNCATED_MARK = /…\[\+\d+ chars\]$/;

export function preview(value: unknown): string {
  if (value === undefined) return "";
  return previewText(value).replace(TRUNCATED_MARK, "…(已截断)");
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

const MAX_CODEMODE_CALLS = 30;
const VALID_NESTED_STATUS = new Set<CodemodeNestedStatus>(["running", "ok", "error", "cancelled"]);

function extractCodemodeCalls(raw: unknown): CodemodeCallSummary[] | undefined {
  if (!isRecord(raw) || !isRecord(raw.details) || !Array.isArray(raw.details.calls)) return undefined;
  return sanitizeCodemodeCalls(raw.details.calls);
}

function sanitizeCodemodeCalls(items: unknown[]): CodemodeCallSummary[] | undefined {
  const out: CodemodeCallSummary[] = [];
  for (const item of items) {
    if (out.length >= MAX_CODEMODE_CALLS) break;
    if (!isRecord(item) || typeof item.name !== "string" || !item.name) continue;
    const status = typeof item.status === "string" && VALID_NESTED_STATUS.has(item.status as CodemodeNestedStatus)
      ? (item.status as CodemodeNestedStatus)
      : "ok";
    const entry: CodemodeCallSummary = {
      name: item.name.slice(0, 64),
      args: typeof item.args === "string" ? preview(item.args) : "",
      status,
    };
    if (typeof item.durationMs === "number" && Number.isFinite(item.durationMs) && item.durationMs >= 0) {
      entry.durationMs = Math.round(item.durationMs);
    }
    if (typeof item.error === "string" && item.error.trim() !== "") {
      entry.error = preview(item.error);
    }
    // 刻意不取 cost 字段(R-USAGE / R-LEAK:费用永不出服务端)
    out.push(entry);
  }
  return out.length > 0 ? out : undefined;
}

export function resultText(result: unknown): unknown {
  if (isRecord(result) && Array.isArray(result.content)) {
    const parts = result.content
      .filter((b): b is Record<string, unknown> => isRecord(b) && typeof b.text === "string")
      .map((b) => b.text as string);
    if (parts.length > 0) return parts.join("\n");
  }
  return result;
}

export function createTurnRecorder(now: () => number = Date.now): TurnRecorder {
  const startedAt = now();
  let text = "";
  let modelRoundTrips = 0;
  const calls: ToolCallRecord[] = [];
  const open = new Map<string, { index: number; startedAt: number }>();

  return {
    get text() {
      return text;
    },

    feed(event) {
      if (!isRecord(event) || typeof event.type !== "string") return [];
      switch (event.type) {
        case "message_update": {
          const e = event.assistantMessageEvent;
          if (isRecord(e) && e.type === "text_delta" && typeof e.delta === "string") {
            text += e.delta;
            return [{ event: "delta", data: { text: e.delta } }];
          }
          return [];
        }
        case "message_end": {
          const m = event.message;
          if (isRecord(m) && m.role === "assistant") modelRoundTrips++;
          return [];
        }
        case "tool_execution_start": {
          const toolCallId =
            typeof event.toolCallId === "string" && event.toolCallId !== ""
              ? event.toolCallId
              : `tool-${calls.length}`;
          const rec: ToolCallRecord = {
            toolCallId,
            name: typeof event.toolName === "string" ? event.toolName : "",
            at: text.length,
            inputPreview: preview(event.args),
            resultPreview: "",
            isError: false,
          };
          open.set(toolCallId, { index: calls.length, startedAt: now() });
          calls.push(rec);
          return [
            {
              event: "tool_start",
              data: { toolCallId, name: rec.name, at: rec.at, inputPreview: rec.inputPreview },
            },
          ];
        }
        case "tool_execution_end": {
          const toolCallId = typeof event.toolCallId === "string" ? event.toolCallId : "";
          const o = open.get(toolCallId);
          if (!o) return [];
          open.delete(toolCallId);
          const rec = calls[o.index];
          rec.resultPreview = preview(resultText(event.result));
          rec.isError = event.isError === true;
          rec.durationMs = Math.max(0, now() - o.startedAt);
          const codemodeCalls = rec.name === "codemode" ? extractCodemodeCalls(event.result) : undefined;
          if (codemodeCalls) rec.codemodeCalls = codemodeCalls;
          return [
            {
              event: "tool_end",
              data: {
                toolCallId,
                resultPreview: rec.resultPreview,
                isError: rec.isError,
                durationMs: rec.durationMs,
                ...(codemodeCalls ? { codemodeCalls } : {}),
              },
            },
          ];
        }
        default:
          return [];
      }
    },

    finish() {
      for (const { index } of open.values()) {
        calls[index].isError = true;
        calls[index].resultPreview = "";
      }
      open.clear();
      const summary: TurnSummary = { modelRoundTrips, turnMs: Math.max(0, now() - startedAt) };
      if (calls.length === 0) return { summary };
      return {
        summary,
        payload: {
          v: 1,
          ...summary,
          toolCalls: calls.map((c) => ({
            ...c,
            ...(c.codemodeCalls ? { codemodeCalls: c.codemodeCalls.map((n) => ({ ...n })) } : {}),
          })),
        },
      };
    },
  };
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);

/**
 * `messages.payload` → 历史回放端点透出的 `turn`(**字段白名单**,不透传整个 JSONB)。
 */
export function turnFromPayload(payload: unknown): TurnRecord | undefined {
  if (!isRecord(payload) || !Array.isArray(payload.toolCalls)) return undefined;
  const toolCalls: ToolCallRecord[] = [];
  for (const c of payload.toolCalls) {
    if (!isRecord(c) || typeof c.name !== "string" || typeof c.at !== "number") continue;
    const rec: ToolCallRecord = {
      toolCallId: typeof c.toolCallId === "string" ? c.toolCallId : "",
      name: c.name,
      at: num(c.at),
      inputPreview: typeof c.inputPreview === "string" ? c.inputPreview : "",
      resultPreview: typeof c.resultPreview === "string" ? c.resultPreview : "",
      isError: c.isError === true,
    };
    if (typeof c.durationMs === "number" && Number.isFinite(c.durationMs)) rec.durationMs = c.durationMs;
    if (Array.isArray(c.codemodeCalls)) {
      const calls = sanitizeCodemodeCalls(c.codemodeCalls);
      if (calls) rec.codemodeCalls = calls;
    }
    toolCalls.push(rec);
  }
  if (toolCalls.length === 0) return undefined;
  return { modelRoundTrips: num(payload.modelRoundTrips), turnMs: num(payload.turnMs), toolCalls };
}
