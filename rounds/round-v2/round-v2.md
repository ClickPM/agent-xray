# Round V2 — 整站前端 v2(spacexsi 设计系统)换肤

> 状态:已合并 main

## 所有者裁定

> 2026-12-02 所有者裁定原话:「将新版 v2 的设计稿写入项目内;替换整体前端为 v2 版本设计稿,含网页端和移动端」。

- 本轮是 `CLAUDE.md` 规则 7(样式零改动)的**授权例外**:样式 / 布局 / `className` / design token / 字体 / 图标允许按 v2 替换,仅限改到与 v2 对应画板一致,R-V2 收口后规则 7 对 v2 画板照常生效。
- 严格遵守 `CLAUDE.md` 规则 8:**不新增任何产品功能**,画板数量与编号不变(桌面 `1a–1g` + `2a–2v` 共 29 块、移动 `4a–4z` + `5a–5d` 共 30 块 + 可交互原型;v1 原稿存档于 git `fc18a63`)。
- `Agent X-Ray DS 01–03` 只是视觉规范参考(色彩/字体/组件/图像/动效/v1→v2 映射表),**不是**功能边界;Notes 首页(`2a` / `4k`)手工重做为图文块(不改后端、不加数据字段)。
- 不碰 `apps/api`、`deploy/`、`runner/`、`tools/` 及任何后端 / MCP / 安全相关代码;不新增 `package.json` 依赖;绝不触碰工作区未提交的 `.claude/cursor-review.ps1`、`docs/review-workflow.md`、`.claude/settings.local.json`。

## 目标

将 v2 设计稿(`13` 份 `.dc.html` + `assets/` + `_runtime/`)入库 `design/`,并将 `apps/web` 全站前端(桌面端 + 移动端)完整替换为 v2(spacexsi 设计系统)视觉表现,通过全量类型/单测/构建/全端验证与独立审查缺陷门禁。

## 前置

- 基于 `main` (`fc18a63`,已含 `R-NOTES-RICH` 与 `R-PI-UPGRADE`)开出分支 `round-v2`。
- v2 导出源(`v2-*.dc.html`、`v1-*.dc.html` 对照、`Main.dc.html`、`DS-Components.dc.html`、`DS-Imagery.dc.html`、`assets/`、`_runtime/`)已就位。

## Worker 分工与交付物

| Worker | 职责与画板范围 | 拥有文件 |
|---|---|---|
| `design` | `design/` 入库与四项校验 + 本轮文档(`round-v2.md` / `ROUNDS.md` / `CLAUDE.md` / `design/README.md`) | `design/*`、`CLAUDE.md`、`ROUNDS.md`、`rounds/round-v2/round-v2.md` |
| `tokens` | CSS 拆分(A1)+ 基础 tokens/字体(`Geist` + `Geist Mono` 自托管,删 `JetBrainsMono`)/ Logo(`XrayMark` + `icon.svg` + PNG)/ 共享基础组件(直角、字重 500、三语汇按钮、纯文字导航 tab) | `apps/web/app/globals.css`、`app/layout.tsx`、`app/error.tsx`、`app/(site)/{layout,error,not-found}.tsx`、`app/manifest.ts`、`app/icon.svg`、`app/apple-icon.png`、`app/fonts/*`、`public/icon-*.png`、`scripts/generate-icons.mjs`、`components/{ui,GlobalNav,XrayMark,SiteFooter,Skeleton,StatusScreen,NotFoundScreen,Markdown,CodeBlock,PlantUmlBlock}.tsx`、`lib/{styles,highlight}.ts` |
| `runtime` | 桌面 `1a–1g`、`2l–2m`、`2q–2r`、`2s–2v`;移动 `4y–4z` / `5a–5b` 卡片 CSS;R-PI-UPGRADE 无稿交互按 v2 token 收口 | `apps/web/components/workbench/*`、`components/{ChatFence,XrayCard,XrayHtml,Beacon,ComposerContext}.tsx`、`app/(site)/page.tsx`、`app/styles/runtime.css` |
| `content` | 桌面 `2a–2k`、`2n–2p`;移动版式 `4k–4u`、`4x`;Notes 首页(`2a` / `4k`)图文块重做与 15 张封面图落地、封面映射与回落单测 | `apps/web/app/(site)/{notes,skills,source,about}/**`、`components/{notes,skills,source}/*`、`components/ReadingProgress.tsx`、`app/styles/content.css`、`public/covers/*`、`lib/notes-cover.ts`、`lib/notes-cover.test.ts` |
| `mobile` | 移动外壳与移动 Runtime(`4a–4j`、`4v–4w`、`5c–5d` 及 `4k–4x` 外壳部分):保留材质/44 命中/玻璃、去圆角、黑实心主操作、直角白卡+发丝线分组列表 | `apps/web/components/mobile/*`、`lib/use-mobile.ts`、`lib/use-keyboard-inset.ts`、`app/styles/mobile-shell.css` |
| `verifier` | 全量门禁检验(`tsc`、`bun test`、`next build`、`dev.ps1 test`、v1 残留 grep、diff 范围审计)与独立代码审查(`cursor-review.ps1`)调度及结论收集 | 只检不改 |
| `visual` | 本地起服务(1440 / 390 宽)逐页截屏对照 v2 `.dc.html` 画板 | 只检不改 |

## 无稿推导项(已全部定稿)

1. **深色模式 token(已定稿,`apps/web/app/globals.css` `html.dark`)**
   - 设计稿仅含浅色画板,深色模式按 v2 原则推导并保留:
     - 中性色:`--bg` / `--bg-page`: `#121212`、`--bg-panel`: `#1c1c1c`、`--bg-hover`: `#272727`、`--bg-selected`: `#2f3440`、`--border`: `#2e2f31`、`--graphite`: `#3a3b3e`、`--text`: `#f4f5f6`、`--text-muted`: `#a0a3a8`、`--text-dim`: `#7d8187`
     - 强调与语义:`--accent`: `#4d88ff`、`--accent-hover`: `#7aa5ff`、`--signal`: `#ff1a1a`、`--user-bg`: `#182640`、`--bg-subtle`: `rgba(255,255,255,0.04)`、`--ok-text`: `#4ade80`、`--err-text`: `#f87171`
     - 事件模式与栏目色:`--ev-notify`: `#7d8187`、`--ev-veto`: `#f87171`、`--ev-chain`: `#4d88ff`、`--ev-takeover`: `#e7b008`;`--cat-pm`: `#4d88ff`、`--cat-deep-dive`: `#4ade80`、`--cat-engineering`: `#e7b008`、`--cat-frontier`: `#a78bfa`
   - 对比度实测(WCAG AA):`#f4f5f6` 15.6:1+、`#a0a3a8` 6.7:1+、`#4d88ff` 5.1:1+、`#7aa5ff` 7.0:1+。
2. **Notes 封面映射与确定性回落规则(已定稿,`apps/web/lib/notes-cover.ts`)**
   - `design/assets/` 15 张 PNG 已用 sharp 转为 `apps/web/public/covers/*.webp`(最大宽 1200,共 608.2 KB < 1.5 MB),含 `hero.webp`、`panel.webp` 及 13 张系列封面。
   - 精确表先按 `slug` 再按系列名匹配 `v2-Workbench` `2a` / `v2-Mobile` `4k` 的 `renderVals` 13 个系列(`pm-1..3` / `dd-1..5` / `eng-1..3` / `ft-1..2`)。
   - 表外新系列做确定性回落:栏目决定图族(`pm` 粒子波带、`deep-dive` 等轴线框、`engineering` 点阵地形、`frontier` 轨道与等高线;未知栏目默认 `pm`),同族索引取 `stableHash(slug || name) % family.length`(FNV-1a 32-bit)。
3. **Notes 首页形态与 `FEATURED` 选取规则(已定稿,`apps/web/lib/notes-cover.ts`)**
   - 桌面 `2a`:系列数 `>= 4` 的栏目将第 1 张卡渲染为 **B · 横版精选(FEATURED)**(占 2 列、`1.35fr:1fr`、左上黑底 `FEATURED`、底部黑底主按钮「从第 1 章开始读 ›」,仅 `deep-dive` 触发);`engineering` 深底图族渲染为 **C · 深图压标题**(黑底高亮条压图左下角);非深底且系列数 `=== 2` 的栏目渲染为 **两列 1:1 横版**(对齐画板 `2a` ④ `frontier` 板块);其余为 **A · 标准图文块**。
   - 移动 `4k`:每个栏目第 1 张渲染为 16:9 顶图大卡,第 2 张起渲染为 `96×54` 缩略图发丝线列表行(对齐 `4k` `notesGroupsV2`)。
   - 与画板完全一致,无偏差;`bun test lib/notes-cover.test.ts` 5/5 通过。

## 验收

| # | 检查 | 命令 / 期望 |
|---|---|---|
| 1 | `design/` 完整性与四项校验 | 13 份 `.dc.html` + `assets/`(15 张)+ `_runtime/`(3 个文件)齐全,`design/support.js` 已删除;字节数 / `</x-dc>` 与 `</html>` / `<div>` 开合 / 画板数全过(`Agent Runtime Workbench.dc.html` 269,228 B 超 256 KiB 线已记录) |
| 2 | 编译、单测与构建 | `cd apps/web; npx tsc --noEmit`、`bun test lib`、`cd apps/web; npx next build`、仓库根 `.\dev.ps1 test` 全通过 |
| 3 | v1 残留与视觉约束 grep | `apps/web` 中无 v1 残留 hex(`#2563eb` `#1d4ed8` `#f5f5f5` `#eeeeee` `#e8e8e8` `#e0e0e0` `#1a1a1a` `#6b7280` `#9ca3af` `#f9c22e` `#8b5cf6`,深色块与 `PptxPreview` pptx 自身颜色除外)、无 `JetBrains`、`fontWeight: 650/700` 仅限画板明确处、非零 `borderRadius` 仅限真圆(`50%` / `999`) |
| 4 | 改动范围门禁 | `git diff main...HEAD` 不含 `apps/api`、`deploy`、`runner`、`tools`、`.claude/cursor-review.ps1`、`docs/review-workflow.md`、`.claude/settings.local.json`,且 `package.json` 无新增依赖 |
| 5 | 独立代码审查 | 按 `docs/review-workflow.md` 跑 `powershell -File .claude\cursor-review.ps1 -Note "R-V2 前端整体换肤,规则 7 授权例外"`,high 级 findings 清零收口 |
| 6 | 文档与任务卡同步 | `rounds/round-v2/round-v2.md`、`ROUNDS.md`、`CLAUDE.md`、`design/README.md` 全部更新且一致 |

## 禁止

- 严禁实现设计稿没有的新功能(规则 8);不新增后端端点、数据库迁移、MCP 工具或修改后端数据契约。
- 严禁改动 `apps/api`、`deploy/`、`runner/`、`tools/` 及用户未提交的三份工作区文件(`.claude/cursor-review.ps1`、`docs/review-workflow.md`、`.claude/settings.local.json`)。
- 严禁向 `package.json` 新增依赖;自托管字体与图像处理均使用既有路径/临时解包。
- 严禁将 `v1-*.dc.html` 或 `canvas.json` 入库。

## 代码审查

- **审查方式与降级原因**:尝试运行 `powershell -File .claude\cursor-review.ps1 -Note "R-V2 前端整体换肤,规则 7 授权例外"` **硬失败**(报错:`找不到 cursor-agent(期望 %LOCALAPPDATA%/cursor-agent/cursor-agent.cmd 或 PATH 上);先装 Cursor CLI 并 cursor-agent login`),按 `CLAUDE.md` 降级为 `verifier` 逐文件独立审查(基线 `1921411`,范围 `main...HEAD` 全量 86 文件)。
- **审查器与模型**:`verifier` 逐文件审查(因 `cursor-agent` 未安装硬失败降级)
- **第 1 轮 findings(`findings: 2`,high 0 / P2 1 / P3 1)**:
  1. `[P2]` `apps/web/components/XrayHtml.tsx:66`:`parseTheme` 仅剥离 `theme.mono` 中的 `var(...)`,未同步剥离 `--font-ui` 中的 `var(--font-geist-sans)`,导致 `srcdoc` 独立文档 `var(--xh-sans)` 计算值无效(IACVT)回落默认字体。→ **已采纳整改(`bf4c304`,抽出共用 `stripFontVar`)**。
  2. `[P3]` `apps/web/components/notes/NotesIndex.tsx:686`:底部「最新」条查封面未传 `categorySlug`,表外新系列一律回落 `pm` 图族。→ **已采纳整改(`0f0eccb`,从 `categories` 建 `seriesInfo` 映射并传入 `categorySlug`)**。
- **第 2 轮复审(`1921411..HEAD` 整改 diff,`bf4c304` / `0f0eccb`)**:`findings: 0`(`tsc --noEmit` 0 错、`bun test lib` 182 pass / 0 fail)。
- **第 3 轮复审(`834fed2..HEAD` 整改 diff,`9cc4a60` / `6f1b536`,针对 `@visual` 报出的 `4t` 移动端 390px `StatusScreen.tsx` + `content.css` 按钮纵向堆叠偏差)**:`findings: 0`(移动端 44px 居中对齐 `4t`,桌面无影响)。
- **结论**:整改后 PASS(high 级与全部 findings 清零收口)。

## 失败处理

同一验收项针对性整改后连续 2 次验证仍不过 → 写 `rounds/round-v2/BLOCKED.md`,停下呼人。禁止放宽验收标准自我通过。

## 本轮实测

### `design/` v2 设计稿四项完整性校验(commit `c4456b0`)

| 文件 | 字节数 | `</x-dc>` / `</html>` | `<div` / `</div>` | 画板数(对比 v1) | 备注 |
|---|---|---|---|---|---|
| `Agent Runtime Workbench.dc.html` | 269,228 | 1 / 1 | 1148 / 1148 | 20 (`1a–1g`, `2a–2m`) | 超 256 KiB(`262,144` B)线;zip 导出完整保留,未拆;`2a` 重做为图文块 |
| `Agent X-Ray Source.dc.html` | 73,354 | 1 / 1 | 246 / 246 | 3 (`2n–2p`) | 与 v1 一致 |
| `Agent X-Ray Crosslink.dc.html` | 36,156 | 1 / 1 | 138 / 138 | 2 (`2q–2r`) | 与 v1 一致 |
| `Agent X-Ray Cards.dc.html` | 56,438 | 1 / 1 | 223 / 223 | 2 (`2s–2t`) | 与 v1 一致 |
| `Agent X-Ray Cards 2.dc.html` | 76,028 | 1 / 1 | 334 / 334 | 2 (`2u–2v`) | 与 v1 一致 |
| `Agent X-Ray Prototype.dc.html` | 112,966 | 1 / 1 | 304 / 304 | 可交互原型(7 屏) | 与 v1 一致(含 `ASSET` 封面表) |
| `Agent X-Ray Mobile - Notes Skills About.dc.html` | 204,314 | 1 / 1 | 730 / 730 | 12 (`4k–4u`, `4x`) | 与 v1 一致;`4k` 重做为图文块 |
| `Agent X-Ray Mobile - Runtime.dc.html` | 237,047 | 1 / 1 | 732 / 732 | 14 (`4a–4j`, `4v–4w`, `4y–4z`) | 与 v1 一致 |
| `Agent X-Ray Mobile - Runtime 2.dc.html` | 126,698 | 1 / 1 | 409 / 409 | 2 (`5a–5b`) | 与 v1 一致 |
| `Agent X-Ray Mobile - Shell.dc.html` | 53,867 | 1 / 1 | 196 / 196 | 2 (`5c–5d`) | 与 v1 一致 |
| `Agent X-Ray DS 01 - Foundations.dc.html` | 31,193 | 1 / 1 | 181 / 181 | DS 01 (§01–§03) | 新增设计系统参考稿 |
| `Agent X-Ray DS 02 - Components.dc.html` | 28,556 | 1 / 1 | 133 / 133 | DS 02 (§04–§05) | 新增设计系统参考稿 |
| `Agent X-Ray DS 03 - Imagery.dc.html` | 21,029 | 1 / 1 | 91 / 91 | DS 03 (§06–§08) | 新增设计系统参考稿 |

- `design/assets/`:15 张 PNG 全部落盘;`design/_runtime/`:`react.js`、`react-dom.js`、`support.js` 全部落盘;`design/support.js` 已删除。
