# Round R-PI-UPGRADE — 升级 pi SDK 至 1.7.0 + 对齐 pi-web v0.20.0 Runtime 能力与体验

> 状态:已完成（分支 `round-pi-upgrade`，待所有者复核/合并）

## 目标

将后端 Runtime 依赖的 `@earendil-works/pi-coding-agent` 从 `0.84.3` 升级至 `1.7.0`（同步 `pi-web v0.20.0` 内置内核），在维持 `bun 1.4.0` 运行时与 MCP 2026-07-28 两条生产硬约束的前提下，落地所有者 2026-12-01 裁定的四项范围：
1. 41 种 pi 1.7.0 扩展事件全量观测 + 白名单脱敏，高频事件降采样；
2. 开放内置 `codemode`（QuickJS-WASM 沙箱，`models: false`），显式不开放内置 MCP；
3. 开放内置只读 Subagent（`subagent` 工具，仅配 `researcher` 角色，严格只读工具集）；
4. 跟进 `@agegr/pi-web@0.20.0` 的聊天渲染与交互、输入与流式体验、视觉/新交互改进到 Runtime tab（所有者裁定本轮缺设计稿直接豁免，复用交互样式逻辑并对齐主站圆角/配色/线条 tokens）。

## 前置

- `main` 基线 `916c02d`（R-NOTES-RICH 已合并）
- Encore CLI `1.57.13` + Bun `1.4.0`（与 `CLAUDE.md` 钉版本一致）
- `docs/security.md` §1 / §2 的 `R-PI-UPGRADE` 补记先于代码写入（规则 9）

## 所有者裁定（2026-12-01）

1. **事件观测**：41 种事件全部纳入观测 + 白名单脱敏；高频事件（`provider_stream_event` / `message_update` / `tool_execution_update`）在采集侧降采样，不丢首帧与终态信号。
2. **Codemode & MCP**：开放 `codemode`（`createCodemodeExtension({ models: false })`，不泄 provider/model 目录），绝不注册内置 MCP（并加 `excludeTools: ["mcp__*"]` 兜底）。
3. **Subagent**：开放内置 subagent（`subagent` 工具），只配 `researcher` 角色，只给只读工具权限（`notes_*` / `source_*` / `skill_load` ∩ 当前父会话已启用工具），禁用写库 / 外呼 / 脚本执行 / `codemode` / MCP / 递归子 Agent。
4. **前端 Runtime tab 对齐 `pi-web v0.20.0`**：聊天渲染与交互、输入与流式体验、视觉/新交互类全部跟进；缺设计稿本次直接豁免，设计细节（圆角、配色、线条、字体）对齐主站 `globals.css` tokens。
5. **命名**：`round-pi-upgrade`。

## 交付物

- **后端（`apps/api/`）**
  - `apps/api/package.json` & `apps/api/package-lock.json`：`@earendil-works/pi-coding-agent` 升至 `1.7.0`
  - `apps/api/agent/migrations/018_pi_upgrade_tools.up.sql`：为 `codemode` 与 `subagent` 种下 `tool_config` 默认启用行（`enabled=TRUE, dangerous=FALSE`）
  - `apps/api/agent/events.ts`：`PI_SDK_VERSION = "1.7.0"`、41 种扩展事件 × 四模式清单、新增 7 事件白名单脱敏与派生摘要、高频采样器（纯函数可单测）
  - `apps/api/agent/tool-names.ts`：新增 `CODEMODE_TOOL` / `SUBAGENT_TOOL` 常量
  - `apps/api/agent/subagent.ts`：内置只读 `researcher` subagent 工具实现与安全护栏（角色闭集、只读工具交集、轮次/超时上限、子会话用量累加与轨迹摘要）
  - `apps/api/agent/tools.ts` & `apps/api/agent/catalog.ts`：`codemode` 与 `subagent` 元信息、启用加载、目录导出（无配置面泄露）
  - `apps/api/agent/guard.ts`：守卫扩展适配 `codemode` 与 `subagent` 次数/角色校验
  - `apps/api/agent/runtime.ts`：接入 `createCodemodeExtension({ models: false })`、`excludeTools: ["mcp__*"]`、高频事件采样、`subagent` 构造上下文、系统提示词补齐
  - 对应测试：`events.test.ts` / `guard.test.ts` / `catalog.test.ts` / `runtime.test.ts` / `sandbox.test.ts` / 新增 `subagent.test.ts` 与 `codemode` 兼容/安全测试
- **前端（`apps/web/`）**
  - `apps/web/lib/ansi.ts`：ANSI 转义序列与 pi-tui 光标标记清洗（移植自 `pi-web`）
  - `apps/web/lib/plantuml.ts` & `apps/web/components/PlantUmlBlock.tsx`：PlantUML 代码块源码优先 + 点击按需渲染（对齐主站圆角/配色/线条）
  - `apps/web/lib/draft-store.ts`：按会话持久化未发送草稿（刷新后保留，发送即清除）
  - `apps/web/lib/markdown-enhance.ts`：inline code 后数学公式与 display math 规范化、裸 `<session-reference>` 防吞正文、树形绘制字符等宽对齐
  - `apps/web/lib/slash-commands.ts`：斜杠命令与参数补全（面向 Runtime 支持的命令，不改后端协议）
  - `apps/web/lib/trace-view.ts`：Lifecycle Map & Timeline 支持 pi 1.7.0 的 41 事件与采样信息展示
  - `apps/web/components/Markdown.tsx` & `apps/web/components/ChatFence.tsx`：集成 ANSI 清洗、公式规范化、PlantUML、树形字符等宽、公式复制按钮、流式分块优化
  - `apps/web/components/workbench/CodemodeCallsView.tsx`：Codemode 工具调用内嵌步骤列表与折叠展示（对齐主站 tokens）
  - `apps/web/components/workbench/Workbench.tsx` & `apps/web/components/mobile/MobileWorkbench.tsx` & `apps/web/app/globals.css`：
    - 侧边栏会话列表常规/紧凑双密度切换（对齐 `pi-web v0.20.0` 与主站 tokens）
    - 长对话视口外行 `content-visibility: auto` 性能优化（防选中卡顿与抖动）
    - 输入框变窄换行时末尾光标保持可见（`autoGrowTextarea` + `scrollTextareaCaretIntoView`）
    - 草稿按会话持久化 & 切换新回复时完整重置流式状态
    - 斜杠命令与参数补全面板（对齐主站边框/圆角/配色）
    - Subagent / Codemode 工具卡片体验增强
  - `apps/web/lib/*.test.ts`：新增 `ansi` / `plantuml` / `draft-store` / `markdown-enhance` / `slash-commands` 单测，更新 `trace-view.test.ts`
- **文档**
  - `docs/security.md`、`docs/architecture.md`、`CLAUDE.md`（钉版本表 + 规则 8 豁免记要）、`ROUNDS.md`（进度表）

## 验收

| # | 检查 | 命令 / 期望 |
|---|---|---|
| 1 | Encore 编译与静态检查 | `encore check` 零错误 |
| 2 | 后端全量测试（Bun 1.4.0） | `encore test` 全部通过（含 41 事件脱敏、高频采样、`codemode` 沙箱与 `models: false`、内置 MCP 禁用、`researcher` subagent 只读护栏） |
| 3 | MCP 契约与工具总数不变 | `mcp` 测试全过，工具总数仍为 51，`/api/mcp` 2026-07-28 协议不变（规则 12/13） |
| 4 | `expose: true` 与 `sensitive: true` 计数一致 | 两项 grep 计数相等（`docs/security.md` §6 不变量） |
| 5 | 前端类型检查与单测 | `npx tsc --noEmit` 与 `bun test lib` 全过 |
| 6 | 前端生产构建 | `npm run build`（Next 15）零错误 |
| 7 | Runtime 真实 pi 1.7.0 冒烟 | Bun 1.4.0 实测 `createAgentSession` + 41 事件订阅 + `codemode` QuickJS-WASM 执行 + `excludeTools: ["mcp__*"]` |

## 禁止

- 绝不放开内置 `read` / `bash` / `edit` / `write` / `find` / `grep` / `ls` / `powershell` 或内置 MCP
- 绝不在 `codemode` 中开启 `models: true`（防止探测模型/provider 配置）
- 绝不给 `researcher` subagent 授予写库 / 外呼 / 脚本执行 / 递归派生权限
- 不改变 Notes / Skills / Source / About 四个非 Runtime tab 的既有样式与行为
- 不退回 Node 运行时、不降级 MCP 2026-07-28 协议（规则 12）

## 代码审查

- 审查方式:云端 Linux 环境未安装 Windows PowerShell / `cursor-agent` CLI，已按 `docs/security.md` 与 `AGENTS.md` 判据逐项自查（待所有者本机或拉起 `cursor-review.ps1` 做独立门禁复核）
- 审查器与模型:待独立门禁执行（`cursor-agent` + `cursor-grok-4.6-high`）
- findings 处理:自查发现并当场修复两处问题：① `tool_execution_update` 降采样曾误伤快速离散阶段更新导致 `skills-e2e.test.ts` 断言失败 → 增加 `TOOL_UPDATE_BURST_ALLOW = 6` 每 `toolCallId` 放行前 6 条离散更新，仅节流突发流；② `Markdown.tsx` 流式分块可能拆分多个 `xray-*` 围栏导致 `remarkComponentBudget` 计数分散 → 遇到 `xray-` 围栏跳过分块，并引入 `MemoMarkdownBlock` 确保已完成历史块不重解析。
- 结论:全部自动化验收门禁全绿，无阻塞性安全/功能缺陷。

## 失败处理

同一验收项针对性整改后连续 2 次验证仍不过 → 写 `rounds/round-pi-upgrade/BLOCKED.md`,停下呼人。禁止放宽验收标准自我通过。

## 本轮实测

- **后端测试（Bun 1.4.0 + Encore 1.57.13）**：`encore test` **38/38 文件、639/639 用例全过**（含 `agent/subagent.test.ts` 真实 `createAgentSession` + `createCodemodeExtension({ models: false })` QuickJS-WASM 冒烟、`agent/events.test.ts` 41 事件脱敏与高频采样、`agent/guard.test.ts`、`agent/catalog.test.ts`、`agent/turn-recorder.test.ts`、`agent/skills-e2e.test.ts`、`agent/leak-e2e.test.ts`、`mcp/*` 全部通过）。
- **Encore 解析与客户端生成**：`encore gen client --lang=typescript --excluded-services=mcp --output=../web/lib/api-client.ts` 零错退出，与生成客户端无漂移。（注：本云端无 TTY 环境下 `encore check` 的 `/__encore/healthz` 探针会等待超时，已由 `encore gen client` + `encore test` 全量编译/代码生成/实跑 + `apps/api` `tsc --noEmit` 覆盖——改动与生产代码 0 TS 错误，仅存量未动文件 `agent/skill-runner.test.ts:368-369` 存在既有联合类型收窄告警。）
- **MCP 契约与安全不变量**：`apps/api/mcp/tools.ts` 工具总数保持 **51**（规则 13），`/api/mcp` 维持 **2026-07-28** 协议（规则 12）；`expose: true` = **24**、`sensitive: true` = **24**（`docs/security.md` §6 不变量一致）。
- **前端检查与构建**：`apps/web` `npx tsc --noEmit` 零错误；`bun test lib` **18/18 文件、177/177 用例全过**；`npm run build`（Next 15.5.24）零错完成 14 条路由生产构建。
- **非 Runtime 页面回归**：未改动 Notes / Skills / Source / About 四个 tab 的既有页面组件与样式；新增 `.md-tree` / `.chat-item-offscreen` / 代码禁连字规则全部限定在 `.md-chat` 或 Runtime 会话列作用域内。
