// 跨模块共享的工具名常量(tools.ts / guard.ts / skill-injector.ts / subagent.ts / runtime.ts)。
//
// 单独一个文件是为了让 guard.ts / skill-injector.ts / subagent.ts 能引用名字而**不 import tools.ts**:
// tools.ts 反过来要 import skills-catalog.ts / subagent.ts,拆出纯常量文件彻底避免循环依赖。
export const SKILL_LOAD_TOOL = "skill_load";
export const SKILL_RUN_TOOL = "skill_run";
export const CODEMODE_TOOL = "codemode";
export const SUBAGENT_TOOL = "subagent";
