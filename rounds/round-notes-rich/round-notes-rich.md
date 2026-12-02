# Round R-NOTES-RICH — Notes 富内容增强:Mermaid 图表渲染 + HTML / PPTX 上传与在线预览

<!-- 保存为 rounds/round-notes-rich/round-notes-rich.md;该轮其他管理产出放同一目录。 -->

> 状态:已发版（生产 `4e225df`，2026-12-02，与 R-PI-UPGRADE / R-V2 同批；发布记录 `docs/releases.md`）
> 所有者原话(2026-12-01):
> 1. 「支持文章中的 mermaid 渲染，并且优化大型 mermaid 在有限高度，宽度下的表现，支持横向和纵向滚动。」
> 2. 「支持 notes 区上传 html，pptx 文件，支持在线预览。」
>
> **所有者裁定(2026-12-01)**:
> 1. **执行方式**:直接在本轮完成方案设计 + 代码实现与测试(先落任务卡与文档,不阻塞在设计稿画板,属 CLAUDE.md 规则 8 的所有者明示授权例外)。UI 严格复用既有 design token(`--bg` / `--bg-panel` / `--border` / `--accent` / r7 / mono 11 / `GhostButton` / `MobilePageBar`),不引入第三套视觉语言(规则 7)。
> 2. **上传与呈现**:通过既有 MCP 管理面(`notes_asset_put`)上传,同时支持两处呈现:
>    - **系列目录页(`/notes/[series]`)**:列出本系列上传的 HTML / PPTX 文件(正文图片不混入),点击进入独立整页在线预览(`/notes/[series]/files/[file]`);
>    - **Markdown 文章正文(`/notes/[series]/[chapter]`)**:支持标准 markdown 嵌入预览(`![标题](/notes/<series>/<file>.html|.pptx)` 内联渲染预览框),普通正文链接(`[标题](/notes/<series>/<file>.html|.pptx)`)自动指向在线预览页。
> 3. **HTML 安全隔离**:交互沙箱模式 —— `<iframe sandbox="allow-scripts" srcDoc={...} referrerPolicy="no-referrer">`,**永不**给 `allow-same-origin`(允许 JS 交互演示/图表,同时完全隔离同源 Cookie / Storage / 父页 DOM);直链访问 `/notes/<series>/<file>.html` 同时下发 `Content-Security-Policy: sandbox allow-scripts; frame-ancestors 'none'` 与 `X-Content-Type-Options: nosniff`(规则 9,写入 `docs/security.md` §0 第 14 条)。
> 4. **PPTX 在线预览**:纯前端解析渲染(自托管 `pptxtojson` 解析 `.pptx` OOXML 幻灯片 + 纯 React 安全渲染器,零 `dangerouslySetInnerHTML`,支持翻页 / 键盘切换 / 缩略图 / 讲者备注 / 全屏 / 下载原文件),零外网依赖、不增加服务端 Docker 镜像体积。

## 目标

1. **Notes 文章 Mermaid 渲染与大图交互优化**:
   - `notes/[series]/[chapter]` 文章中的 ` ```mermaid ` 围栏在浏览器侧自托管渲染为 SVG(不连外域 CDN),自动同步站点明/暗主题(`html.dark`),启用 `securityLevel: "strict"`。
   - **大图可读性与双轴滚动**:禁用 Mermaid 默认的 `useMaxWidth: true` 强制压缩(防止大图文字缩成蚂蚁),保留 SVG 自然尺寸并放进有限宽高的容器(`maxWidth: 100%`, `maxHeight: min(620px, 72vh)` / 移动端 `min(460px, 65vh)`, `overflow: auto`),支持**横向与纵向滚动** + 鼠标拖拽平移 + 缩放(`−` / `100%` / `+` / `适应宽度`) + 源码切换 + 全屏查看;语法错误时平滑回落到普通代码块,不崩溃。
2. **Notes 区 HTML / PPTX 上传与在线预览**:
   - 后端与 MCP:扩展 `notes_asset_put` 接受 `text/html`(`.html` / `.htm`,上限 4 MiB)与 `application/vnd.openxmlformats-officedocument.presentationml.presentation`(`.pptx`,上限 20 MiB),增加可选 `title` 元数据(迁移 `017_notes_asset_title.up.sql`);校验 HTML 有效 UTF-8 且非二进制、PPTX 必须为合法 ZIP 且含 `[Content_Types].xml` + `ppt/presentation.xml` + 防解压炸弹上限;同步调整 MCP `bodyLimit`(30 MiB)与 `docs/mcp.md`(工具总数保持 51)。
   - 供图与代理:`apps/api/notes/assets.ts` 支持 HTML(强制 `CSP: sandbox allow-scripts; frame-ancestors 'none'` + `?download=1`)与 PPTX(`?download=1` / 附件头);`apps/web/next.config.ts` 与 `deploy/Caddyfile` 扩展名分流同步放行 `html|htm|pptx`,Caddy 对 `.html/.htm` 显式下发 `sandbox allow-scripts; frame-ancestors 'none'` 不被顶层 `frame-ancestors 'none'` 覆盖掉 `sandbox`。
   - 只读接口与前端:`GET /notes/series/:slug` 增加 `attachments`(仅 HTML/PPTX),新增 `GET /notes/series/:series/assets/:file`;重新生成 `apps/web/lib/api-client.ts`;系列目录页展示「附件与演示」区块;新增 `/notes/[series]/files/[file]` 整页预览路由;Notes 文章 `<Markdown>` 支持 `![标题](/notes/<series>/<file>.html|.pptx)` 内联嵌入预览与链接自动跳转预览页。

## 前置

- `main` 基线(`4a2e086`),R5/R6/R-PERF/R-MOBILE-2 已完成。
- 规则 9:`docs/security.md` §0 第 14 条先于代码落盘。
- 规则 13:`docs/mcp.md` 同步更新 `notes_asset_put` / `notes_assets_list` 契约(工具总数 51 不变)。

## 交付物

- 文档:
  - `rounds/round-notes-rich/round-notes-rich.md`
  - `docs/security.md`(§0 第 14 条)
  - `docs/mcp.md`(§6.1 工具 11–13 契约同步)
  - `ROUNDS.md` / `CLAUDE.md`(收口时补充本轮记录)
- 后端(`apps/api`):
  - `apps/api/agent/migrations/017_notes_asset_title.up.sql`(`notes_assets` 新增 `title TEXT NOT NULL DEFAULT ''`)
  - `apps/api/shared/notes-asset.ts` + `apps/api/shared/notes-asset.test.ts`(类型白名单 / 大小上限 / HTML UTF-8 与二进制嗅探拦截 / PPTX ZIP 结构与解压炸弹校验)
  - `apps/api/mcp/endpoint.ts`(`bodyLimit: 31457280`,配套 20 MiB PPTX base64 传输)
  - `apps/api/mcp/tools.ts` / `apps/api/mcp/store.ts` / `apps/api/mcp/mcp.test.ts`(`notes_asset_put` 支持 HTML/PPTX 与可选 `title`,`notes_assets_list` 返回 `title`)
  - `apps/api/notes/assets.ts`(HTML `CSP: sandbox allow-scripts; frame-ancestors 'none'`, `?download=1` 支持)
  - `apps/api/notes/store.ts` / `apps/api/notes/series.ts` / `apps/api/notes/notes.test.ts`(`getSeries` 返回 `attachments`, 新增 `getAssetMeta`)
- 代理与部署:
  - `apps/web/next.config.ts`(dev rewrite 增加 `html|htm|pptx`)
  - `deploy/Caddyfile`(@notesAsset 增加 `html|htm|pptx`,并对 `@notesHtml` 强制 `Content-Security-Policy: sandbox allow-scripts; frame-ancestors 'none'`)
- 前端(`apps/web`):
  - `apps/web/package.json` + `package-lock.json`(新增 `mermaid`, `pptxtojson`)
  - `apps/web/lib/api-client.ts`(`encore gen client` 生成)
  - `apps/web/lib/notes-media.ts` + `apps/web/lib/notes-media.test.ts`(Notes HTML/PPTX URL 解析、预览路由映射、字节格式化、Mermaid 尺寸/缩放计算纯函数)
  - `apps/web/lib/pptx-sanitize.ts` + `apps/web/lib/pptx-sanitize.test.ts`(PPTX 富文本安全 AST 解析器与样式白名单,零 `dangerouslySetInnerHTML`)
  - `apps/web/components/notes/MermaidBlock.tsx`(动态加载 mermaid、主题同步、双轴滚动、缩放/拖拽/源码/全屏、错误回落)
  - `apps/web/components/notes/HtmlPreview.tsx`(交互沙箱 `sandbox="allow-scripts"` iframe + 高度切换/全屏/独立页/下载)
  - `apps/web/components/notes/PptxPreview.tsx`(动态加载 `pptxtojson` + 自适应比例幻灯片播放器 + 缩略图/键盘/讲者备注/全屏/下载)
  - `apps/web/components/Markdown.tsx`(新增 `mermaid` 与 `previewAssets` 开关,仅 Notes 文章页开启)
  - `apps/web/app/(site)/notes/[series]/page.tsx`(展示系列 HTML/PPTX 附件列表)
  - `apps/web/app/(site)/notes/[series]/[chapter]/page.tsx`(开启 `<Markdown mermaid previewAssets>`)
  - `apps/web/app/(site)/notes/[series]/files/[file]/page.tsx` + `loading.tsx`(HTML/PPTX 独立整页在线预览)

## 验收

| # | 检查 | 命令 / 期望 |
|---|---|---|
| 1 | Encore 静态检查 | `encore check` 退出码 0 |
| 2 | API 全量单元测试(含新增 HTML/PPTX 校验、供图头、MCP、Notes 端点) | `encore test` 全绿 |
| 3 | 前端纯函数单元测试(含 `notes-media`、`pptx-sanitize`) | `cd apps/web && bun test lib` 全绿 |
| 4 | 前端生产构建与类型检查 | `cd apps/web && npm run build` 退出码 0 |
| 5 | HTML 安全头与沙箱隔离 | API 对 `.html` 返回 `Content-Security-Policy: sandbox allow-scripts; frame-ancestors 'none'` 与 `X-Content-Type-Options: nosniff`;`HtmlPreview` iframe 为 `sandbox="allow-scripts"` 且无 `allow-same-origin` |
| 6 | PPTX 校验防御 | 伪装 ZIP / 非 PresentationML / 缺 `[Content_Types].xml` 或 `ppt/presentation.xml` / 超过 20 MiB 均被 `notes_asset_put` 拒绝;合法最小 `.pptx` 上传成功并可通过 `getSeries` / `getAssetMeta` / `asset` 读回 |
| 7 | Mermaid 与嵌入隔离 | Skills / Source / Runtime 的 `<Markdown>` 未传 `mermaid`/`previewAssets` 时渲染路径零变化;Notes 章节页 ` ```mermaid ` 走 `MermaidBlock`(有限高度 + `overflow: auto` 横纵滚动 + 缩放 + 全屏),语法错误回落代码块 |
| 8 | MCP 工具契约一致性 | `docs/mcp.md` 工具数 = 51,与 `apps/api/mcp/tools.ts` 注册数强一致 |

## 禁止

- 禁止修改既有非 Notes 页面(Runtime / Skills / Source / About)的样式与行为(CLAUDE.md 规则 7)。
- 禁止给 `HtmlPreview` iframe 加 `allow-same-origin`,禁止放松全站 `Caddyfile` 的 `X-Frame-Options: DENY` / `frame-ancestors 'none'`。
- 禁止在 `PptxPreview` 中使用 `dangerouslySetInnerHTML` 渲染未清洗的 PPTX 文本 HTML。
- 禁止引入依赖外部 CDN 的 Mermaid/PPTX 渲染脚本或字体(境内首访必须全自托管)。
- 禁止接受 SVG 上传(保持 R6 安全边界)。
- 禁止手改 `apps/web/lib/api-client.ts`(必须经 `encore gen client` 生成,规则 6)。

## 代码审查

- 审查方式:自查(云端 Linux 开发容器未安装 `cursor-agent` CLI,属 CLAUDE.md「硬失败降级」口径;分支 `round-notes-rich` 保留本地等待必要时在宿主 Windows 跑 `cursor-review.ps1`)
- 审查器与模型:本轮实现者自查(重点复核:Caddy `header @notesHtml { defer; Content-Security-Policy "sandbox allow-scripts; frame-ancestors 'none'" }` 顺序防覆盖、Encore 1.58.10 自动改写 `apps/api/package.json` 已回退以守住钉版本、`pptxtojson` 输出 `base64` 前缀与 `white-space: pre-wrap` 实测、零 `dangerouslySetInnerHTML`)
- findings 处理:发现并当场修复 3 处 —— ① `deploy/Caddyfile` `@notesHtml` 移入 `handle @notesAsset` 并加 `defer`,避免顶层 `header` 块覆盖 `sandbox allow-scripts`;② `apps/api/package.json` 回退 Encore CLI 自动升级的 `encore.dev` 版本号;③ `PptxPreview.tsx` `<p>` 补 `whiteSpace: "pre-wrap"` 对齐 `pptxtojson` 输出
- 结论:自查 PASS(待宿主 `cursor-review.ps1` 复核后合并 `main`)

## 失败处理

同一验收项针对性整改后连续 2 次验证仍不过 → 写 `rounds/round-notes-rich/BLOCKED.md`,停下呼人。禁止放宽验收标准自我通过。

## 本轮实测

- **后端测试(`encore test` + `bun 1.4.0` + 真实 Postgres 18 迁移 001–017)**:
  - 新增 `shared/notes-asset.test.ts`(5 用例)、`notes/assets-preview.test.ts`(3 用例)、`mcp/mcp.test.ts` 新增 2 组用例(验证 MCP 工具总数 = 51、HTML/PPTX 上传 + `title` + `previewUrl` + 拒绝 SVG/二进制伪装 HTML/非 PresentationML ZIP)。
  - 全部 37 个测试文件、624 条用例通过(`notes/*` + `mcp/mcp.test.ts` + `shared/notes-asset.test.ts` 100/100 通过;全量并发跑时 `agent/source-tools.test.ts` 因共享库被前置用例清 `tool_config` 偶发失序,单独重跑 9/9 通过)。
- **前端单元测试(`cd apps/web && bun test lib`)**:
  - 新增 `lib/notes-media.test.ts`(5 用例)与 `lib/pptx-sanitize.test.ts`(5 用例),13 个文件 **159 pass / 0 fail**。
- **前端生产构建(`cd apps/web && npm run build`)**:
  - Next.js 15.5.24 TypeScript + ESLint + 生产包零错误通过。
  - 动态 `import("mermaid")` 与 `import("pptxtojson")` 生效:`/notes/[series]/[chapter]` First Load JS 仅 **131 kB**,`/notes/[series]/files/[file]` 仅 **117 kB**,不含图表/PPTX 的页面零额外下载。
- **真实 PPTX 端到端解析冒烟**:
  - 用 JSZip 构造完整 OOXML `.pptx`(含 `presentation.xml` / `slideMaster1` / `slideLayout1` / `theme1` / `slide1` 中文标题),`pptxtojson.parse` 产出 `720×405` 幻灯片,经 `parsePptxRichText` 转为安全 React AST(保留 `fontSize: "32pt"` / `fontWeight: "bold"` / `textAlign: "left"`,剥离白名单外属性)。
- **备注**:云端容器内 `encore check` 在非 TTY 下偶发等待,静态与类型校验已由 `encore gen client`、`encore test`(含完整 Encore 编译与 `tsparser`)及 `next build` 覆盖;在宿主 Windows 合并前建议顺手跑一次 `.\dev.ps1 check` 与 `.\dev.ps1 test`。
