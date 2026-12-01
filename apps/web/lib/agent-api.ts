// R3 前端数据层:工作台的会话列表 / 历史回放 / 对话流。
//
// 类型化 RPC 走 `encore gen client` 生成的 api-client.ts(docs/architecture.md
// 「前后端协议」决策);对话流是 `api.raw` SSE,生成客户端不覆盖,这里用 fetch +
// ReadableStream 自己解帧。两者共用同一个 `/api` 前缀:dev 由 next.config.ts 的
// rewrite 转发到 encore :4000,生产由 Caddy 截走(deploy/Caddyfile)。
import Client, { ErrCode, isAPIError } from "./api-client";

const API_BASE = "/api";

const client = new Client(API_BASE);

// 类型从**列表**端点的元素派生,不从 createSession 派生:R-VISITOR 之后
// createSession 的响应是 `{session, visitorCookie}`,不再是一个裸的 SessionSummary。
export type SessionSummary = Awaited<
  ReturnType<typeof client.agent.listSessions>
>["sessions"][number];
export type ChatMessage = Awaited<ReturnType<typeof client.agent.getSession>>["messages"][number];

// Tools 面板(R-TOOLS)的类型同样只从生成物派生:`group` 是后端的字面量联合,
// 前端按它挑分组文案与颜色,不按工具名(任务卡「禁止」段)。
export type ToolCatalog = Awaited<ReturnType<typeof client.agent.listTools>>;
export type ToolCatalogEntry = ToolCatalog["tools"][number];
export type ToolGroup = ToolCatalogEntry["group"];
export type ToolParamSchema = ToolCatalogEntry["parameters"]["properties"][string];

/**
 * 会话列表。R-VISITOR 起服务端只回**本访客**的会话(身份是一个 HttpOnly cookie,
 * 由服务端发放与续期);没有身份时回空列表,不是错误 —— 站点没有登录这个概念。
 * cookie 是同源请求自动带的,这里不需要也不应该碰它。
 */
export async function listSessions(limit = 50): Promise<SessionSummary[]> {
  return (await client.agent.listSessions({ limit })).sessions;
}

/**
 * 单会话 + 历史回放。返回类型**手写**而不是 `Awaited<ReturnType<...>>`,所以服务端新增
 * 字段时必须在这里显式加一行 —— R-USAGE 的 `ctxPercent` 漏了这一行,`next dev` 照跑、
 * 生产 `next build` 直接 TS2339(codex 第 1 轮 P1)。**这里是 web 侧类型检查的必经之路,
 * 改服务端响应形状后要跑 `npx tsc --noEmit`**:`dev.ps1 check` 只覆盖 api,查不到这类错。
 */
export async function getSession(
  id: string,
): Promise<{ session: SessionSummary; messages: ChatMessage[]; ctxPercent?: number }> {
  return client.agent.getSession(id);
}

/**
 * 删除一个会话(R-VISITOR,所有者裁定新增)。硬删:消息与轨迹一并清掉。
 * 不是本访客的会话回 404 —— 与「不存在」同一个回答。
 */
export async function deleteSession(id: string): Promise<void> {
  try {
    await client.agent.deleteSession(id);
  } catch (err) {
    // 404 = 它已经不在了(别的标签页删过 / cookie 过期换了身份)。删除想要的结果已经达成,
    // 按成功处理 —— 把「已经没有的东西」报成失败,只会让调用方继续把它当成还在。
    // 其余错误(409 正在回复 / 5xx / 断网)必须抛出去:那些情况下会话**还在**。
    if (isAPIError(err) && err.code === ErrCode.NotFound) return;
    throw err;
  }
}

/**
 * 工具目录(R-TOOLS):这个 agent 具备哪些工具、各吃什么参数、吐什么结果。
 * **静态、与会话无关**,空会话下也有内容;服务端按白名单序列化,不含启停 / 限额 / provider。
 */
export async function listTools(): Promise<ToolCatalog> {
  return client.agent.listTools();
}

/**
 * `/agent/ask` 的非 2xx 响应(409 并发 / 429 容量或限额 / 400 校验 / 5xx)。
 *
 * `code` 是服务端给的机器可读标识(R7):同为 429,「并发会话数满」与「今日额度用完」
 * 对访客是两句不同的话。`message` 只用于调试,展示文案一律由前端按 status/code 决定。
 */
export class AskError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "AskError";
    this.status = status;
    this.code = code;
  }
}

/** 收尾帧(done / error)带的两个数(R-TOOLCARDS):折叠行的「N 次模型往返 · 总耗时」。 */
export interface TurnSummary {
  modelRoundTrips: number;
  turnMs: number;
}

/**
 * 顶栏统计条的两个数(R-USAGE),随收尾帧回来。
 *
 * 与 `TurnSummary` **刻意分开**:那是「这一轮的处理过程」(往返数 / 耗时,会被写进折叠行的
 * turn 记录),这里是会话级聚合。混成一个类型会让会话尺度的数跟着 turn 记录到处流。
 *
 * `ctxPercent` 可缺席 —— 服务端拿不到当前上下文占用时不带这个字段(见 lib/stats-bar.ts)。
 */
export interface SessionUsage {
  totalTokens: number;
  ctxPercent?: number;
}

export interface AskHandlers {
  /** 首帧:服务端确定的会话 id(新会话由此得到 id) */
  onSession?: (sessionId: string) => void;
  /** 助手文本增量 */
  onDelta?: (text: string) => void;
  /** 工具开始执行(R-TOOLCARDS):`at` = 此刻正文已累积的长度,卡片插在这个偏移处;摘要已脱敏、已截断 */
  onToolStart?: (call: { toolCallId: string; name: string; at: number; inputPreview: string }) => void;
  /** 工具执行结束(R-TOOLCARDS + R-PI-UPGRADE codemode 嵌套调用摘要) */
  onToolEnd?: (end: {
    toolCallId: string;
    resultPreview: string;
    isError: boolean;
    durationMs: number;
    codemodeCalls?: Array<{
      name: string;
      args: string;
      status: "running" | "ok" | "error" | "cancelled";
      durationMs?: number;
      error?: string;
    }>;
  }) => void;
  /** 服务端以固定文案收尾的异常(内容已脱敏,可直接展示);summary 在旧服务端上缺省 */
  onError?: (message: string, summary?: TurnSummary) => void;
  /** 本轮正常收尾;summary 在旧服务端上缺省 */
  onDone?: (summary?: TurnSummary) => void;
  /** 顶栏统计条的会话累计(R-USAGE);`done` 与 `error` 两种收尾都会给,旧服务端上不触发 */
  onUsage?: (usage: SessionUsage) => void;
}

/** 收尾帧里的两个数:缺一个就当没有(帧契约是加法改动,旧服务端不带它们)。 */
function summaryOf(d: Record<string, unknown>): TurnSummary | undefined {
  return typeof d.modelRoundTrips === "number" && typeof d.turnMs === "number"
    ? { modelRoundTrips: d.modelRoundTrips, turnMs: d.turnMs }
    : undefined;
}

/**
 * 收尾帧里的用量(R-USAGE)。与 `summaryOf` 同一套加法契约:`totalTokens` 不是数字就当整帧
 * 没带用量;`ctxPercent` 单独缺席是**正常情形**(服务端拿不到当前上下文占用),不因此丢掉 tokens。
 */
function usageOf(d: Record<string, unknown>): SessionUsage | undefined {
  if (typeof d.totalTokens !== "number") return undefined;
  return {
    totalTokens: d.totalTokens,
    ...(typeof d.ctxPercent === "number" ? { ctxPercent: d.ctxPercent } : {}),
  };
}

interface SseFrame {
  event: string;
  data: string;
}

/** 把 SSE 文本切成帧;注释帧(`: hb` 心跳)与无 event 的帧直接丢弃。 */
function parseFrames(block: string): SseFrame | null {
  let event = "";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith(":")) continue;
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trim());
  }
  return event ? { event, data: data.join("\n") } : null;
}

/**
 * 发起一轮对话并消费 SSE 直到服务端收尾。
 * 正常结束(`done`)时 resolve;服务端异常经 `onError` 回调后同样 resolve
 * ——异常已被服务端翻译成固定文案,调用方按普通结果展示即可。
 * 非 2xx 与网络中断抛 `AskError` / 原始错误。
 */
export async function askStream(
  params: { prompt: string; sessionId?: string; signal?: AbortSignal },
  handlers: AskHandlers = {},
): Promise<void> {
  const resp = await fetch(`${API_BASE}/agent/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: params.prompt, sessionId: params.sessionId }),
    signal: params.signal,
  });

  if (!resp.ok || !resp.body) {
    let detail = `request failed (${resp.status})`;
    let code: string | undefined;
    try {
      const body = (await resp.json()) as { error?: string; code?: string };
      if (body?.error) detail = body.error;
      if (typeof body?.code === "string") code = body.code;
    } catch {
      /* 非 JSON 响应体,用默认文案 */
    }
    throw new AskError(resp.status, detail, code);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const frame = parseFrames(buffer.slice(0, sep));
      buffer = buffer.slice(sep + 2);
      if (!frame) continue;
      switch (frame.event) {
        case "session":
          handlers.onSession?.((JSON.parse(frame.data) as { sessionId: string }).sessionId);
          break;
        case "delta":
          handlers.onDelta?.((JSON.parse(frame.data) as { text: string }).text);
          break;
        case "tool_start":
          handlers.onToolStart?.(
            JSON.parse(frame.data) as { toolCallId: string; name: string; at: number; inputPreview: string },
          );
          break;
        case "tool_end":
          handlers.onToolEnd?.(
            JSON.parse(frame.data) as {
              toolCallId: string;
              resultPreview: string;
              isError: boolean;
              durationMs: number;
            },
          );
          break;
        case "error": {
          const d = JSON.parse(frame.data) as { message: string } & Record<string, unknown>;
          const usage = usageOf(d);
          if (usage) handlers.onUsage?.(usage);
          handlers.onError?.(d.message, summaryOf(d));
          break;
        }
        case "done": {
          const d = JSON.parse(frame.data) as Record<string, unknown>;
          const usage = usageOf(d);
          if (usage) handlers.onUsage?.(usage);
          handlers.onDone?.(summaryOf(d));
          return;
        }
      }
    }
  }
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** 会话列表的相对时间,词汇与 design 画板 1a 的会话列表一致。 */
export function relativeTime(iso: string, now = Date.now()): string {
  const delta = now - new Date(iso).getTime();
  if (!Number.isFinite(delta) || delta < MINUTE) return "刚刚";
  if (delta < HOUR) return `${Math.floor(delta / MINUTE)}m ago`;
  if (delta < DAY) return `${Math.floor(delta / HOUR)}h ago`;
  const days = Math.floor(delta / DAY);
  if (days === 1) return "昨天";
  if (days < 7) return `${days}d ago`;
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
