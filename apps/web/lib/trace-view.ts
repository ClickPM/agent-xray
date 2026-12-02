// R4:轨迹事件流 → 右栏三视图的投影(纯函数)。
//
// `docs/architecture.md` 的原话:「前端右栏三视图 = 同一事件流的三种投影」。
// 组件只负责渲染,所有"事件长什么样 → 界面显示什么"的推导都集中在这里,
// 便于单测,也保证三个视图对同一份数据的解读是一致的。
//
// 事件在服务端采集时就已按白名单脱敏(apps/api/agent/events.ts),这里拿到的
// `data` 不可能含凭据字段,故不再做第二遍清洗——脱敏只有一个口径,免得两处漂移。
import type { ChainViewModel, LifeNode, TraceEvent, TraceRow, TraceTurn } from "./types";

/** 事件模式配色,与 design/README.md「事件模式」token 一致。 */
export const EV = {
  chain: "#0055ff",
  notify: "#7d8187",
  veto: "#ef4343",
  takeover: "#e7b008",
} as const;

/** Timeline 色条宽度:与设计稿同款算法(design/README.md)。 */
export const barWidth = (ms: number) =>
  Math.min(198, Math.max(4, Math.round(Math.sqrt(ms) * 11)));

/**
 * R-MOBILE:移动端的耗时色条宽度(画板 4e 裁定)。
 *
 * 桌面 `barWidth` 是像素式 `min(198, max(4, √ms×11))`,198 的上限对应 **ms ≈ 324**。
 * 移动端的轨道是一列 32% 的弹性列,像素上限没有意义 —— 改写成同一条 √ 曲线的比例式:
 *
 *   条宽 = min(100%, max(3px, √(ms/324) × 轨道宽))
 *
 * **曲线与满格点都与桌面一致**,只把「198px 满格」换成「轨道 100% 满格」。
 * 于是 310ms 那行在 320 / 390 / 430 三种宽度下都是 ≈98% 轨道宽 ——
 * 比例不变,读者跨机型看到的相对长短一致(这正是换公式的目的,不是为了省地方)。
 *
 * 返回 CSS 长度字符串而不是数字:`max()` 里要混用 px 与 %,只能交给 CSS 算。
 */
export const barWidthPct = (ms: number) => {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const pct = Math.min(100, Math.round(Math.sqrt(safe / 324) * 100));
  return `max(3px, ${pct}%)`;
};

const MAX_PREVIEW = 400;

/** 毫秒 → 设计稿口径的时长文本(`12ms` / `1.2s`)。 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "0ms";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/**
 * 脱敏后的事件数据 → 单行摘要,排版沿用设计稿 1b 的 `{ k: v, … }` 写法。
 * `type` 字段与行名重复,不再展示。
 */
export function formatEventData(data: unknown): string {
  if (data === null || data === undefined) return "—";
  if (typeof data !== "object") return String(data);
  const entries = Object.entries(data as Record<string, unknown>).filter(([k]) => k !== "type");
  if (entries.length === 0) return "(无附加字段)";
  const body = entries.map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ");
  const text = `{ ${body} }`;
  return text.length > MAX_PREVIEW ? `${text.slice(0, MAX_PREVIEW)}…` : text;
}

/** 脱敏后的事件数据里的字符串字段;不是字符串(或没有)一律当没有。 */
function str(data: unknown, key: string): string | undefined {
  const v = (data as Record<string, unknown> | null)?.[key];
  return typeof v === "string" ? v : undefined;
}

/** 事件行名:有工具名时按设计稿 `tool_call · read_file` 的写法补上;带高频采样省略数时一并标出。 */
function rowName(event: TraceEvent, count: number, sampledOmitted = 0): string {
  const toolName = str(event.data, "toolName");
  const base = toolName !== undefined ? `${event.eventType} · ${toolName}` : event.eventType;
  const countPart = count > 1 ? `${base} ×${count}` : base;
  return sampledOmitted > 0 ? `${countPart} (+${sampledOmitted} sampled)` : countPart;
}

/**
 * 事件数据里的派生字段 `handlers`(R-SKILLS-2):`tool_call` 由守卫扩展落笔、`before_agent_start` 由注入扩展落笔,
 * 每条是 `{extension, returned?}` 的摘要(服务端 events.ts 白名单)。没有这个字段的事件 = 观测者记录的,
 * 沿用「观测者只读」的文案。
 */
export interface EventHandler {
  extension: string;
  returned?: unknown;
}

export function handlersOf(data: unknown): EventHandler[] {
  const raw = (data as { handlers?: unknown } | null)?.handlers;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((h): h is { extension: string; returned?: unknown } => typeof h === "object" && h !== null && typeof (h as { extension?: unknown }).extension === "string")
    .map((h) => ({ extension: h.extension, ...("returned" in h && { returned: h.returned }) }));
}

/** 守卫拦截了这次调用:handlers 里有一条 `returned.block === true` */
function blockedBy(handlers: EventHandler[]): string | undefined {
  return handlers.find((h) => (h.returned as { block?: unknown } | undefined)?.block === true)?.extension;
}

/** `returned` 的展示文本:与 formatEventData 同一套 JSON 写法;undefined 如实显示为 undefined */
function formatReturned(returned: unknown): string {
  if (returned === undefined) return "undefined";
  const text = JSON.stringify(returned);
  return text.length > MAX_PREVIEW ? `${text.slice(0, MAX_PREVIEW)}…` : text;
}

/** 详情卡的 EXTENSION RETURNED / DIFF 两段:优先展示真的返回了东西的那个扩展 */
function detailOf(handlers: EventHandler[]): { extension: string; returned: string; diff: string } {
  const decisive = handlers.find((h) => h.returned !== undefined) ?? handlers[0];
  if (!decisive) {
    // 本站只挂了一个观测者扩展在这类事件上:它订阅但从不改写任何值
    // (`noTools:'all'` + handler 一律返回 undefined)。如实呈现,不编造链式修改。
    return { extension: "xray-observer", returned: "undefined", diff: "(无变更 — 观测者只读)" };
  }
  const r = decisive.returned as { block?: unknown; systemPromptDelta?: unknown } | undefined;
  let diff = "(无变更 — 扩展未改写)";
  if (r?.block === true) diff = "(已拦截 — 工具未执行)";
  else if (typeof r?.systemPromptDelta === "number") diff = `systemPrompt: +${r.systemPromptDelta} chars`;
  return { extension: decisive.extension, returned: formatReturned(decisive.returned), diff };
}

interface EventRun {
  events: TraceEvent[];
}

/**
 * 「新一轮 agent run 开场」的标志事件。`input` 是每次提问的第一个事件;
 * 运行时会话被回收后重建时,`session_start` 会排在 `input` 之前,所以两个都要认。
 * 认漏了不会出错,只是那几个开场事件退回到挂在上一个 Turn 末尾。
 */
const RUN_START_EVENTS = new Set(["session_start", "input"]);

/**
 * 折叠连续的同类型事件。
 *
 * **不折叠就没法看**:实测一轮普通对话里 `message_update` 有 97 条(每个 token 一条),
 * 逐条铺开会把瀑布冲成 97 行一模一样的东西,设计稿 1a 的一行 `message_update` 才是
 * 本意。折叠只合并**相邻**的同类型事件,不打乱时序。
 */
function collapseRuns(events: TraceEvent[]): EventRun[] {
  const runs: EventRun[] = [];
  for (const event of events) {
    const last = runs[runs.length - 1];
    if (last && last.events[0].eventType === event.eventType) last.events.push(event);
    else runs.push({ events: [event] });
  }
  return runs;
}

function toRow(run: EventRun, nextStart: number | undefined, streaming: boolean): TraceRow {
  const first = run.events[0];
  const last = run.events[run.events.length - 1];
  // 行时长 = 本行第一个事件 → 下一行第一个事件。对折叠行就是这段流式的跨度,
  // 对单事件行就是"到下一件事发生"的间隔,两者口径一致。
  const ms = Math.max(0, (nextStart ?? last.timestamp) - first.timestamp);
  // R-SKILLS-2:tool_call / before_agent_start 带派生字段 handlers(谁裁决谁记录);其它事件没有,走观测者文案
  const handlers = handlersOf(first.data);
  const blocker = blockedBy(handlers);
  // R-CROSSLINK:双向定位与追问文案要的派生字段。`toolCallId` 有两道限制,少一道就会指错行:
  //   ① **只给 `tool_call` 行**。同一次调用的 id 出现在四种事件上(tool_execution_start /
  //      tool_call / tool_result / tool_execution_end),画板 2q 定的定位目标是 `tool_call` 那一行;
  //      不限制的话「id → 行」的表会被后面几行覆盖,从卡片点过来落在 tool_execution_end 上(本机实测踩到)。
  //   ② **只给单事件行**。折叠成 `×N` 的 tool_call 行代表多次调用,拿第一个 id 去定位等于说
  //      「那一张卡就是这一行」,而它其实只是其中一次;对不上就整条链接不渲染,比指错好。
  const single = run.events.length === 1;
  const toolCallId = single && first.eventType === "tool_call" ? str(first.data, "toolCallId") : undefined;
  let sampledOmitted = 0;
  for (const ev of run.events) {
    const n = (ev.data as { sampledOmitted?: unknown } | null)?.sampledOmitted;
    if (typeof n === "number" && Number.isFinite(n) && n > 0) sampledOmitted += n;
  }
  return {
    key: `s${first.seq}`,
    seq: first.seq,
    eventType: first.eventType,
    ...(toolCallId !== undefined && { toolCallId }),
    ...(str(first.data, "toolName") !== undefined && { toolName: str(first.data, "toolName") }),
    ...(str(first.data, "inputPreview") !== undefined && { inputPreview: str(first.data, "inputPreview") }),
    name: rowName(first, run.events.length, sampledOmitted),
    ms,
    dur: streaming ? "…" : formatDuration(ms),
    color: EV[first.mode] ?? EV.notify,
    streaming,
    ...(blocker !== undefined && { hasBadge: true, hasNote: true, blockedBy: blocker }),
    expandable: true,
    detail: {
      input: formatEventData(first.data),
      ...detailOf(handlers),
    },
  };
}

/**
 * 事件流 → Timeline 的 turn 分组。
 */
export function toTimelineTurns(events: TraceEvent[], streaming = false): TraceTurn[] {
  if (events.length === 0) return [];

  const groups: TraceEvent[][] = [];
  let prelude: TraceEvent[] = [];
  let buffering = true;
  for (const event of events) {
    if (event.eventType === "turn_start") {
      groups.push([...prelude, event]);
      prelude = [];
      buffering = false;
      continue;
    }
    if (RUN_START_EVENTS.has(event.eventType)) buffering = true;
    if (buffering || groups.length === 0) prelude.push(event);
    else groups[groups.length - 1].push(event);
  }
  if (prelude.length > 0) groups.push(prelude);

  const lastSeq = events[events.length - 1].seq;
  return groups.map((group, i) => {
    const runs = collapseRuns(group);
    return {
      label: `Turn ${i + 1}`,
      rows: runs.map((run, j) => {
        const nextStart = runs[j + 1]?.events[0].timestamp;
        const isTail = run.events[run.events.length - 1].seq === lastSeq;
        return toRow(run, nextStart, streaming && isTail);
      }),
    };
  });
}

/**
 * 事件流 → Chain View(设计稿 1c):取会话内**最近一个 chain 模式事件**,
 * 展示它沿扩展链传递的过程。
 */
export function toChainView(events: TraceEvent[]): ChainViewModel {
  let latest: TraceEvent | undefined;
  for (const event of events) if (event.mode === "chain") latest = event;

  if (!latest) {
    return {
      event: "—",
      subtitle: "等待链式事件…",
      raw: "—",
      steps: [],
    };
  }

  const handlers = handlersOf(latest.data);
  const steps =
    handlers.length > 0
      ? handlers.map((h) => {
          const r = h.returned as { systemPromptDelta?: unknown; skills?: unknown; block?: unknown } | undefined;
          if (typeof r?.systemPromptDelta === "number") {
            const skills = Array.isArray(r.skills) ? r.skills.map(String).join(", ") : "";
            return {
              name: h.extension,
              badge: "追加",
              badgeColor: EV.takeover,
              lines: [
                { text: `systemPrompt += ${r.systemPromptDelta} chars` },
                ...(skills ? [{ text: `skills: [${skills}]`, muted: true }] : []),
              ],
            };
          }
          if (r?.block === true) {
            return { name: h.extension, badge: "拦截", badgeColor: EV.veto, lines: [{ text: formatReturned(r) }] };
          }
          return {
            name: h.extension,
            badge: "未修改",
            badgeColor: EV.notify,
            lines: [{ text: "(原样沿链传递 — 本轮没有可注入的内容)", muted: true }],
          };
        })
      : [
          {
            name: "xray-observer",
            badge: "未修改",
            badgeColor: EV.notify,
            lines: [{ text: "(原样沿链传递 — 观测者只订阅,不改写)", muted: true }],
          },
        ];
  return {
    event: latest.eventType,
    subtitle: `链式传递 · ${steps.length} 个扩展参与`,
    raw: formatEventData(latest.data),
    steps,
  };
}

/**
 * 生命周期图(pi 1.7.0 关键节点骨架;涵盖新增的 context_with_system / provider_stream_event / agent_before_settle)。
 */
const LIFE_NODES: Array<{ name: string; event?: string }> = [
  { name: "session_start", event: "session_start" },
  { name: "before_agent_start", event: "before_agent_start" },
  { name: "context", event: "context" },
  { name: "context_with_system", event: "context_with_system" },
  { name: "before_provider_request", event: "before_provider_request" },
  { name: "LLM" },
  { name: "provider_stream_event", event: "provider_stream_event" },
  { name: "tool_call", event: "tool_call" },
  { name: "tool_execution", event: "tool_execution_start" },
  { name: "tool_result", event: "tool_result" },
  { name: "message_update", event: "message_update" },
  { name: "turn_end", event: "turn_end" },
  { name: "agent_before_settle", event: "agent_before_settle" },
  { name: "agent_end", event: "agent_end" },
  { name: "session_shutdown", event: "session_shutdown" },
];

export const LIFE_GROUPS: readonly { title: string; count: number }[] = [
  { title: "会话级 · 一次会话一次", count: 2 },
  { title: "每轮", count: 5 },
  { title: "工具", count: 3 },
  { title: "收尾", count: 5 },
];

export function toLifecycleNodes(events: TraceEvent[], streaming = false): LifeNode[] {
  const counts = new Map<string, number>();
  for (const event of events) counts.set(event.eventType, (counts.get(event.eventType) ?? 0) + 1);
  const lastType = events[events.length - 1]?.eventType;

  return LIFE_NODES.map(({ name, event }) => {
    if (!event) {
      // LLM 节点没有对应事件:有轨迹就是"接过活的",空会话是待命态
      return { name, state: events.length > 0 ? "llm" : "llmIdle", count: "" };
    }
    if (streaming && event === lastType) return { name, state: "active", count: "" };
    const n = counts.get(event) ?? 0;
    return n > 0
      ? { name, state: "fired", count: `×${n}` }
      : { name, state: "pending", count: "" };
  });
}
