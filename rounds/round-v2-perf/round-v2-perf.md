# Round V2-PERF — Notes 封面重做与加载性能优化

> 状态:已合并 main

## 所有者三条要求原话

> 1. 优化下加载速度。
> 2. 现在的图片比较单一，请还用 dmit image 全部生成新的 每个主题不同 但风格一致的封面进行替换。
> 3. 我有两台日本的服务器 带宽比上海高，看下是否可以拿来做优化（**所有者裁定取消日本服务器评估，本轮完成后另行研究国内 CDN 方案**）。

## 根因实测数据(生产基线)

- 生产 `/notes` HTML（gzip 14 KB）：首字节 ~150ms、总耗时 ~190ms、load 0.25。
- 15 张旧封面共 608 KB（`622,840` B），3 次并行下载 0.77s / 2.50s / 2.94s（207–789 KB/s 波动）、串行 3.45s。
- 页面 39 个 `<img>` 均无 `loading="lazy"`。
- `/covers/*` 响应头为 `Cache-Control: public, max-age=0`。

## 目标

保持 v2 版式与功能边界不变，使用 `gpt-image-2.6`（`cliproxy-dmit`）按 `DS 03` 风格规范为全部 17 个 Notes 系列 + 1 张 Hero 生成主题各异、风格一致的新封面并做尺寸/双档 WebP 压缩（原图 ≤60 KB、缩略图 ≤12 KB、Hero ≤70 KB，总预算 ≤900 KB），配合首屏优先级加载、`loading="lazy"`、`width`/`height` + `decoding="async"` 及 `/covers/:path*` 永久缓存头优化 `/notes` 加载速度。

## 前置

- 基于 `main`（`4ccb5a3`，已合入并生产发布 `R-V2`）开出分支 `round-v2-perf`。
- 环境变量 `CLIPROXY_API_KEY`（User 级）已就绪，脚本运行时临时读取，绝不落盘或入日志。

## Worker 分工与交付物

| Worker | 职责 | 拥有文件 |
|---|---|---|
| `artist` | 编写提示词与生成脚本，调用 `gpt-image-2.6` 生成 18 张封面（17 系列 + 1 Hero）并裁剪/压制 WebP 双档，人工抽检与拼图留档 | `apps/web/scripts/generate-covers.mjs`、`apps/web/scripts/covers.prompts.json`、`apps/web/public/covers/*`（新图）、`apps/web/lib/covers.generated.ts` |
| `content` | 接入 `lib/covers.generated.ts` 改写 `notes-cover.ts` 与单测；`NotesIndex.tsx` 加尺寸/解码/懒加载与缩略图切换；`next.config.ts` 配 `/covers/:path*` immutable 缓存头；清理旧 15 张封面 | `apps/web/lib/notes-cover.ts`、`apps/web/lib/notes-cover.test.ts`、`apps/web/components/notes/NotesIndex.tsx`、`apps/web/next.config.ts`、删除旧 15 张 `apps/web/public/covers/*.webp` |
| `design` | 任务卡建档与同步 `ROUNDS.md`、`design/README.md` | `rounds/round-v2-perf/round-v2-perf.md`、`ROUNDS.md`、`design/README.md` |
| `verifier` | 全量编译/单测/构建与响应头验证、体积预算检查、泄密检查、diff 范围审计与独立代码审查 | 只检不改 |
| `visual` | 测算生产 `/notes` 首屏图片请求/字节/`loadEventEnd` 基线；构建收口后对比本地 `next start` + mock API 指标并逐张目视核对 18 张新封面风格一致性与 C 形态可读性 | 只检不改 |

## 验收

| # | 检查 | 命令 / 期望 |
|---|---|---|
| 1 | 编译、单测、构建与缓存头 | `cd apps/web; npx tsc --noEmit`、`bun test lib`、`npx next build` 全过；`npx next start -p 3100` 下 `curl -I /covers/<任一新文件>` 返回 `Cache-Control: public, max-age=31536000, immutable` |
| 2 | 封面体积预算 | `apps/web/public/covers` 合计 ≤ 900 KB；单张卡片图 ≤ 60 KB、缩略图 ≤ 12 KB、Hero ≤ 70 KB |
| 3 | 泄密检查 | 用 User 环境变量 `CLIPROXY_API_KEY` 对 `git diff main...HEAD` 与工作区做字符串包含比对输出 `false`，且 grep `Bearer sk-` 无命中 |
| 4 | 改动范围门禁 | `git diff main...HEAD` 不含 `apps/api`、`deploy/`、`runner/`、`tools/`、`package.json`、`package-lock.json` 及未提交的三份工作区文件（`.claude/cursor-review.ps1`、`docs/review-workflow.md`、`.claude/settings.local.json`） |
| 5 | 独立代码审查 | 按 `CLAUDE.md` 执行（脚本因缺 `cursor-agent` 硬失败则降级逐文件自审），结论回填下方「代码审查」段并清零 high 级 |
| 6 | 视觉与性能对照 | 生产基线与本地终态对比指标完整，18 张封面风格一致、无文字/字母/人物/照片感、`engineering` 深底 C 形态标题可读 |

## 禁止

- 严禁新增产品功能（规则 8）；不改版式与后端/API/数据库。
- 严禁改动 `apps/api/`、`deploy/`、`runner/`、`tools/`、`package.json`、`package-lock.json` 及用户未提交的三份文件。
- 严禁打印、记录、回显或提交 `CLIPROXY_API_KEY`；生图原图放仓库外 scratch 目录，不入库。

## 代码审查

- **审查方式与降级原因**:运行 `powershell -File .claude\cursor-review.ps1 -Note "R-V2-PERF Notes 封面重做与加载性能优化"` 硬失败（`找不到 cursor-agent(期望 %LOCALAPPDATA%/cursor-agent/cursor-agent.cmd 或 PATH 上);先装 Cursor CLI 并 cursor-agent login`），按 `CLAUDE.md` 降级为 `verifier` 逐文件独立审查（范围 `main...HEAD`，基线 `b86d023`）。
- **审查器与模型**:`verifier` 逐文件审查（因 `cursor-agent` 未安装硬失败降级）
- **第 1 轮审查（`main...HEAD`，基线 `b86d023`）**:实审 `apps/web/next.config.ts`、`apps/web/lib/notes-cover.ts`、`apps/web/lib/notes-cover.test.ts`、`apps/web/lib/covers.generated.ts`、`apps/web/components/notes/NotesIndex.tsx`、`apps/web/scripts/generate-covers.mjs`、`apps/web/scripts/covers.prompts.json`、`ROUNDS.md`、`design/README.md`、`rounds/round-v2-perf/round-v2-perf.md`，**`findings: 0`**。
- **第 2 轮复审（`bc8bbae..HEAD` 整改 diff，针对 `@visual` 报出的 `NotesIndex.tsx` `height={540}` 拉伸与 390px 隐藏桌面图预加载回归，`5ad811e`）**:实审 `apps/web/components/notes/NotesIndex.tsx`，**`findings: 0`**（`tsc --noEmit` 0 错、`bun test lib` 182 pass / 0 fail、`npx next build` 14 路由通过）。
- **结论**:PASS（两轮降级审查均 `findings: 0`，待 `@visual` 复测收口）。

## 失败处理

同一验收项针对性整改后连续 2 次验证仍不过 → 写 `rounds/round-v2-perf/BLOCKED.md`,停下呼人。禁止放宽验收标准自我通过。

## 本轮实测

<!-- 完成后回填 -->
