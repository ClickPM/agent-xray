// 移植自 @agegr/pi-web@0.20.0 斜杠命令与参数补全(#1829):
// 支持在 Runtime 输入框键入 `/` 过滤命令,并在键入 `/<cmd> <prefix>` 时通过
// `getArgumentCompletions(prefix)` 提供参数候选补全。

export interface SlashArgumentCompletion {
  value: string;
  label: string;
  description?: string;
}

export interface SlashCommandDef {
  name: string;
  description: string;
  /** 若提供,输入 `/<name> <prefix>` 时展示参数候选 */
  getArgumentCompletions?: (prefix: string) => SlashArgumentCompletion[];
  /** true = 执行后转化为发给 agent 的提示词;false = 本地 UI 快捷指令 */
  isPrompt?: boolean;
}

export const SLASH_COMMANDS: readonly SlashCommandDef[] = [
  {
    name: "research",
    description: "派发只读 researcher 子 Agent 独立调研本站教程或源码",
    isPrompt: true,
    getArgumentCompletions: (prefix) => {
      const candidates: SlashArgumentCompletion[] = [
        { value: "architecture", label: "architecture", description: "调研 Agent X-Ray 整体架构与数据流" },
        { value: "security", label: "security", description: "调研四层沙箱与脱敏边界实现" },
        { value: "events", label: "events", description: "调研 pi 1.7.0 的 41 种扩展事件与采样机制" },
        { value: "codemode", label: "codemode", description: "调研 codemode QuickJS-WASM 沙箱接入方式" },
        { value: "notes", label: "notes", description: "检索本站 Notes 教程库核心主题" },
      ];
      const q = prefix.trim().toLowerCase();
      return q ? candidates.filter((c) => c.value.includes(q) || (c.description ?? "").toLowerCase().includes(q)) : candidates;
    },
  },
  {
    name: "codemode",
    description: "用 codemode 沙箱脚本批量调用只读工具并汇总结果",
    isPrompt: true,
    getArgumentCompletions: (prefix) => {
      const candidates: SlashArgumentCompletion[] = [
        { value: "source-overview", label: "source-overview", description: "批量列出并汇总核心源码模块" },
        { value: "notes-index", label: "notes-index", description: "汇总 Notes 教程库全系列目录" },
      ];
      const q = prefix.trim().toLowerCase();
      return q ? candidates.filter((c) => c.value.includes(q) || (c.description ?? "").toLowerCase().includes(q)) : candidates;
    },
  },
  {
    name: "new",
    description: "新建一段空白对话",
  },
  {
    name: "tools",
    description: "打开右栏 Tools 面板查看全部可用工具与 Schema",
  },
  {
    name: "timeline",
    description: "切换右栏至 Timeline 内核时序瀑布视图",
  },
  {
    name: "chain",
    description: "切换右栏至 Chain View 链式修改视图",
  },
  {
    name: "lifecycle",
    description: "切换右栏至 Lifecycle Map 生命周期视图",
  },
  {
    name: "density",
    description: "切换左侧会话列表行高密度（regular / compact）",
    getArgumentCompletions: (prefix) => {
      const opts: SlashArgumentCompletion[] = [
        { value: "regular", label: "regular", description: "常规行高（标题 + 时间两行）" },
        { value: "compact", label: "compact", description: "紧凑行高（单行显示，容纳更多会话）" },
      ];
      const q = prefix.trim().toLowerCase();
      return q ? opts.filter((o) => o.value.startsWith(q)) : opts;
    },
  },
];

export type SlashCompletionState =
  | { kind: "none" }
  | { kind: "command"; query: string; items: SlashCommandDef[] }
  | { kind: "argument"; command: SlashCommandDef; prefix: string; items: SlashArgumentCompletion[] };

/** 根据当前输入框全文与光标位置计算斜杠补全状态(仅在首行以 `/` 开头时触发) */
export function resolveSlashCompletion(value: string, cursor: number = value.length): SlashCompletionState {
  if (!value.startsWith("/")) return { kind: "none" };
  const uptoCursor = value.slice(0, Math.max(0, Math.min(cursor, value.length)));
  if (uptoCursor.includes("\n")) return { kind: "none" };

  const spaceIdx = uptoCursor.indexOf(" ");
  if (spaceIdx === -1) {
    const query = uptoCursor.slice(1).toLowerCase();
    const items = SLASH_COMMANDS.filter((c) => c.name.startsWith(query));
    return items.length > 0 ? { kind: "command", query, items } : { kind: "none" };
  }

  const cmdName = uptoCursor.slice(1, spaceIdx).toLowerCase();
  const command = SLASH_COMMANDS.find((c) => c.name === cmdName);
  if (!command?.getArgumentCompletions) return { kind: "none" };
  const prefix = uptoCursor.slice(spaceIdx + 1);
  const items = command.getArgumentCompletions(prefix);
  return items.length > 0 ? { kind: "argument", command, prefix, items } : { kind: "none" };
}

export type ParsedSlashAction =
  | { kind: "new" }
  | { kind: "panel"; panel: "timeline" | "chain" | "lifecycle" | "tools" }
  | { kind: "density"; density: "regular" | "compact" }
  | { kind: "prompt"; text: string }
  | null;

/** 解析提交时的斜杠指令;无法识别则返回 null,按普通访客消息发送 */
export function parseSlashAction(raw: string): ParsedSlashAction {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  const match = trimmed.match(/^\/([a-z0-9_-]+)(?:\s+([\s\S]*))?$/i);
  if (!match) return null;
  const cmd = match[1].toLowerCase();
  const arg = (match[2] ?? "").trim();

  if (cmd === "new") return { kind: "new" };
  if (cmd === "tools" || cmd === "timeline" || cmd === "chain" || cmd === "lifecycle") {
    return { kind: "panel", panel: cmd };
  }
  if (cmd === "density") {
    const density = arg === "compact" ? "compact" : "regular";
    return { kind: "density", density };
  }
  if (cmd === "research") {
    const topic = arg || "本站的整体架构与安全沙箱设计";
    return {
      kind: "prompt",
      text: `请调用 subagent(role: "researcher") 帮我只读调研以下主题，并附上具体的章节或源码路径引用：${topic}`,
    };
  }
  if (cmd === "codemode") {
    const goal = arg || "批量列出核心源码模块与 Notes 教程系列并做精炼汇总";
    return {
      kind: "prompt",
      text: `请优先使用 codemode 沙箱脚本批量调用已授权的只读工具完成以下汇总任务：${goal}`,
    };
  }
  return null;
}
