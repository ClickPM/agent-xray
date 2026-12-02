// R-TOOLS:Tools 面板的只读目录端点(设计稿 1f/1g;所有者裁定 2026-09-02,ROUNDS.md「R-TOOLS」)。
//
// 回答的是「这个 agent 具备什么能力」,与有没有正在运行的会话无关 —— 所以它不读会话、
// 不读 `tool_config`、不读任何配置表,是一个纯函数端点。目录**静态**:六个工具全列,
// `web_search` / `generate_image` 未配置或被关掉时照样列出(所有者待裁定项,见任务卡「待所有者裁定」)。
//
// **端点不得吐**(所有者裁定):`execute` 函数、`ActiveWebSearchConfig` 的任何字段
// (baseUrl / key / model / provider)、`dailySearchLimit` 与当日用量、`tool_config` 的 enabled。
// 落点是 `publicEntry` 的**白名单序列化**:只按名取字段,不 spread —— 将来 META 上多出什么,
// 这里不点名就出不去。catalog.test.ts 对响应做 grep 兜底。
import { api } from "encore.dev/api";
import { SUBAGENT_META } from "./subagent";
import {
  CODEMODE_META,
  GENERATE_IMAGE_META,
  MAX_RESULT_CHARS,
  SESSION_TOOL_REGISTRY,
  SKILL_LOAD_META,
  SKILL_RUN_META,
  TOOL_REGISTRY,
  WEB_SEARCH_META,
  type ToolMeta,
  type ToolParametersSchema,
} from "./tools";

/**
 * 工具分组 = 注册路径(docs/security.md §1「工具分四组」):
 *   pure     —— 在 `TOOL_REGISTRY`(纯函数组:只读 notes / source 表,不联网),或经 `makeSkillLoadTool` 构造
 *   outbound —— 经 `makeWebSearchTool` / `makeGenerateImageTool` 构造(外呼组:持服务端凭据打白名单域)
 *   session  —— 在 `SESSION_TOOL_REGISTRY`(会话绑定组:闭包绑定会话 id,只写本会话标题)
 *   sandbox  —— `skill_run`(独立执行容器)、`codemode`(QuickJS-WASM 沙箱)、`subagent`(隔离只读 researcher 子会话)
 * 前端按这个值挑分组文案与颜色,**不按工具名**。
 */
export type ToolGroup = "pure" | "outbound" | "session" | "sandbox";

/** 面板上一条工具的全部内容。字段集就是白名单:多一个要在 `publicEntry` 里点名。 */
export interface ToolCatalogEntry {
  name: string;
  label: string;
  description: string;
  group: ToolGroup;
  /** 入参 JSON Schema,与工具定义里的**同一份**(测试逐字段钉死) */
  parameters: ToolParametersSchema;
  /** 输出形态说明 */
  output: string;
  /** 输出形态的补充(上限 / 边界情形) */
  outputNote?: string;
  /** 执行期间会上报的阶段文案(按顺序);只有会上报进度的工具才有 */
  phases?: string[];
}

export interface ToolCatalogResponse {
  /** 按分组顺序:纯函数组 → 外呼组 → 会话绑定组 → 沙箱执行组;组内按注册顺序 */
  tools: ToolCatalogEntry[];
  /** 单个工具结果**正文**的字符上限(`capText` 的预算) */
  resultBodyCharLimit: number;
}

function publicEntry(meta: ToolMeta, group: ToolGroup): ToolCatalogEntry {
  return {
    name: meta.name,
    label: meta.label,
    description: meta.description,
    group,
    parameters: structuredClone(meta.parameters),
    output: meta.output,
    ...(meta.outputNote !== undefined && { outputNote: meta.outputNote }),
    ...(meta.phases !== undefined && { phases: [...meta.phases] }),
  };
}

export function toolCatalog(): ToolCatalogEntry[] {
  return [
    ...Object.values(TOOL_REGISTRY).map((definition) => publicEntry(definition, "pure")),
    publicEntry(SKILL_LOAD_META, "pure"),
    publicEntry(WEB_SEARCH_META, "outbound"),
    publicEntry(GENERATE_IMAGE_META, "outbound"),
    ...Object.values(SESSION_TOOL_REGISTRY).map((factory) => publicEntry(factory.meta, "session")),
    publicEntry(SKILL_RUN_META, "sandbox"),
    publicEntry(CODEMODE_META, "sandbox"),
    publicEntry(SUBAGENT_META, "sandbox"),
  ];
}

/**
 * `GET /agent/tools` —— 工具目录。公开、无需鉴权,与其它访客端点同口径。
 * 不碰库,所以没有 `sensitive`(响应里本来就没有任何凭据或访客数据可脱敏)。
 */
export const listTools = api(
  { expose: true, method: "GET", path: "/agent/tools" },
  async (): Promise<ToolCatalogResponse> => ({
    tools: toolCatalog(),
    resultBodyCharLimit: MAX_RESULT_CHARS,
  }),
);
