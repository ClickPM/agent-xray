// R-SKILLS-2 + R-PI-UPGRADE:pi 侧守卫扩展 `xray-guard`(docs/security.md §1)。
//
// 【它是第二道,不是第一道】工具体与沙箱各自还会校验一遍;
// 守卫的价值在**策略与可见性**:裁决作为派生字段 `handlers` 写进 `tool_call` 事件,右栏 Timeline 因此能画出
// 红色 `blocked` 徽标与「└ xray-guard returned {block: true}」注记。它不承担隔离。
//
// 【规则按序判,首条命中即 {block:true, reason}】
//   1. toolName 不在本会话白名单 → 拦(并硬拒任何 mcp__* 工具);
//   2. codemode:校验 code 非空字符串且 ≤ 32768 字符,每轮/每会话调用次数上限;
//   3. subagent:角色闭集仅允许 "researcher",每轮/每会话调用次数上限;
//   4. skill_load / skill_run:skill 在可用集合、script / input 过 schema、每轮/每会话次数上限;
//   5. 守卫自身抛异常 = 拦截(fail closed)。
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { safeErrorText } from "../shared/redact";
import { findScript, findSkill, validateSkillInput, type AvailableSkills } from "./skills-catalog";
import { CODEMODE_TOOL, SKILL_LOAD_TOOL, SKILL_RUN_TOOL, SUBAGENT_TOOL } from "./tool-names";

export const GUARD_EXTENSION = "xray-guard";

/** 每个 turn 里 skill_run 的上限(代码常量,不进配置面) */
export const MAX_RUNS_PER_TURN = 3;
/** 每个会话里 skill_run 的上限 */
export const MAX_RUNS_PER_SESSION = 12;
/** 每个 turn / 会话里 codemode 的上限 */
export const MAX_CODEMODE_PER_TURN = 4;
export const MAX_CODEMODE_PER_SESSION = 16;
export const MAX_CODEMODE_CHARS = 32_768;
/** 每个 turn / 会话里 subagent(researcher) 的上限 */
export const MAX_SUBAGENT_PER_TURN = 2;
export const MAX_SUBAGENT_PER_SESSION = 6;

/** 守卫自身异常时的固定 reason:不带异常原文 */
const GUARD_FAILURE_REASON = "守卫检查失败,本次调用已被拦截;请不要重试同一调用,改用其它方式回答。";

/** 事件里的一条裁决记录(派生字段 `handlers` 的元素;events.ts 只放行这个形状) */
export interface HandlerRecord {
  extension: string;
  /** 该扩展返回了什么(摘要);undefined = 放行 / 未改写 */
  returned?: unknown;
}

/** 由 runtime.ts 提供:把事件 + 裁决落进轨迹(脱敏 → 待落库队列 → 总线) */
export type CaptureFn = (eventType: string, event: unknown, handlers: HandlerRecord[]) => void;

export interface NamedExtension {
  name: string;
  factory: (pi: ExtensionAPI) => void;
}

export interface GuardContext {
  /** 本会话注册的工具名(createAgentSession 的 `tools` 白名单) */
  toolNames: readonly string[];
  skills: AvailableSkills;
}

/** 会话内计数;`turn_start` 归零 turn 计数,会话重建即全部归零(不跨会话) */
export interface GuardCounters {
  turnRuns: number;
  sessionRuns: number;
  turnCodemodes?: number;
  sessionCodemodes?: number;
  turnSubagents?: number;
  sessionSubagents?: number;
}

export interface GuardDecision {
  block: true;
  reason: string;
}

/** 最多写进事件的 reason 长度(摘要,不放原文) */
const MAX_REASON_CHARS = 200;

/**
 * 纯函数的裁决。返回 undefined = 放行。
 * 单独导出是为了让 guard.test.ts 逐条打,不用起 pi。
 */
export function decideToolCall(
  event: { toolName: unknown; input: unknown },
  ctx: GuardContext,
  counters: GuardCounters,
): GuardDecision | undefined {
  const toolName = typeof event.toolName === "string" ? event.toolName : "";
  // 0. 显式封死内置 MCP 工具前缀(所有者裁定:不开放内置 MCP)
  if (toolName.startsWith("mcp__")) {
    return { block: true, reason: `内置 MCP 工具 ${toolName.slice(0, 64)} 已禁用。` };
  }
  // 1. 白名单
  if (!ctx.toolNames.includes(toolName)) {
    return { block: true, reason: `工具 ${toolName || "(未命名)"} 不在本会话的工具白名单里。` };
  }

  const input = (typeof event.input === "object" && event.input !== null ? event.input : {}) as Record<string, unknown>;

  // 2. codemode 校验与计数
  if (toolName === CODEMODE_TOOL) {
    const code = typeof input.code === "string" ? input.code : "";
    if (!code.trim()) {
      return { block: true, reason: "codemode 脚本 code 不能为空。" };
    }
    if (code.length > MAX_CODEMODE_CHARS) {
      return { block: true, reason: `codemode 脚本长度超过 ${MAX_CODEMODE_CHARS} 字符上限。` };
    }
    const turnN = counters.turnCodemodes ?? 0;
    const sessionN = counters.sessionCodemodes ?? 0;
    if (turnN >= MAX_CODEMODE_PER_TURN) {
      return { block: true, reason: `本轮已运行 ${MAX_CODEMODE_PER_TURN} 次 codemode,达到上限;不必重试,请基于已有结果回答。` };
    }
    if (sessionN >= MAX_CODEMODE_PER_SESSION) {
      return { block: true, reason: `本会话已运行 ${MAX_CODEMODE_PER_SESSION} 次 codemode,达到上限;不必重试,请基于已有结果回答。` };
    }
    counters.turnCodemodes = turnN + 1;
    counters.sessionCodemodes = sessionN + 1;
    return undefined;
  }

  // 3. subagent 角色闭集(仅 researcher)与计数
  if (toolName === SUBAGENT_TOOL) {
    const role = typeof input.role === "string" ? input.role.trim() : "";
    if (role !== "researcher") {
      const shown = role ? role.slice(0, 32) : "(未指定)";
      return { block: true, reason: `subagent 角色 ${shown} 未开放;当前仅允许只读角色 researcher。` };
    }
    const turnN = counters.turnSubagents ?? 0;
    const sessionN = counters.sessionSubagents ?? 0;
    if (turnN >= MAX_SUBAGENT_PER_TURN) {
      return { block: true, reason: `本轮已调用 ${MAX_SUBAGENT_PER_TURN} 次 researcher 子 Agent,达到上限;不必重试,请基于已有结果回答。` };
    }
    if (sessionN >= MAX_SUBAGENT_PER_SESSION) {
      return { block: true, reason: `本会话已调用 ${MAX_SUBAGENT_PER_SESSION} 次 researcher 子 Agent,达到上限;不必重试,请基于已有结果回答。` };
    }
    counters.turnSubagents = turnN + 1;
    counters.sessionSubagents = sessionN + 1;
    return undefined;
  }

  if (toolName !== SKILL_LOAD_TOOL && toolName !== SKILL_RUN_TOOL) return undefined;

  // 4. skill 在可用集合里
  const skillName = toolName === SKILL_LOAD_TOOL ? input.name : input.skill;
  const skill = findSkill(ctx.skills, skillName);
  if (!skill) {
    const shown = typeof skillName === "string" ? skillName.slice(0, 64) : "(未指定)";
    const list = ctx.skills.skills.map((s) => s.name).join(" / ") || "(无)";
    return { block: true, reason: `skill ${shown} 未对 agent 开放;当前可用:${list}。` };
  }
  if (toolName === SKILL_LOAD_TOOL) return undefined;

  // 5. script 在 xray.json 里、input 过 schema
  const script = findScript(skill, input.script);
  if (!script) {
    const shown = typeof input.script === "string" ? input.script.slice(0, 64) : "(未指定)";
    const list = skill.scripts.map((s) => s.file).join(" / ") || "(该 skill 没有可运行脚本)";
    return { block: true, reason: `脚本 ${shown} 不在 ${skill.name} 的可运行清单里;可运行:${list}。` };
  }
  const checked = validateSkillInput(script.input, input.input);
  if (!checked.ok) return { block: true, reason: checked.reason };

  // 6. 会话内计数(只数通过了前几条的 skill_run)
  if (counters.turnRuns >= MAX_RUNS_PER_TURN) {
    return { block: true, reason: `本轮已运行 ${MAX_RUNS_PER_TURN} 次脚本,达到上限;不必重试,请基于已有结果回答。` };
  }
  if (counters.sessionRuns >= MAX_RUNS_PER_SESSION) {
    return { block: true, reason: `本会话已运行 ${MAX_RUNS_PER_SESSION} 次脚本,达到上限;不必重试,请基于已有结果回答。` };
  }
  counters.turnRuns += 1;
  counters.sessionRuns += 1;
  return undefined;
}

function summarize(decision: GuardDecision | undefined): unknown {
  if (!decision) return undefined;
  return { block: true, reason: decision.reason.slice(0, MAX_REASON_CHARS) };
}

/**
 * 守卫扩展。与 `makeObserver` 同款的 InlineExtension,拿着本会话的上下文闭包;永远注册(不随 skills 开关)。
 */
export function makeGuard(ctx: GuardContext, capture: CaptureFn): NamedExtension {
  const counters: GuardCounters = {
    turnRuns: 0,
    sessionRuns: 0,
    turnCodemodes: 0,
    sessionCodemodes: 0,
    turnSubagents: 0,
    sessionSubagents: 0,
  };
  return {
    name: GUARD_EXTENSION,
    factory: (pi: ExtensionAPI) => {
      pi.on("turn_start", () => {
        counters.turnRuns = 0;
        counters.turnCodemodes = 0;
        counters.turnSubagents = 0;
        return undefined;
      });
      pi.on("tool_call", (event) => {
        let decision: GuardDecision | undefined;
        try {
          decision = decideToolCall(event, ctx, counters);
        } catch (err) {
          console.error(`${GUARD_EXTENSION} failed, blocking ${String(event.toolName)}: ${safeErrorText(err)}`);
          decision = { block: true, reason: GUARD_FAILURE_REASON };
        }
        try {
          capture("tool_call", event, [{ extension: GUARD_EXTENSION, returned: summarize(decision) }]);
        } catch (err) {
          console.error(`${GUARD_EXTENSION} capture failed: ${safeErrorText(err)}`);
        }
        return decision;
      });
    },
  };
}
