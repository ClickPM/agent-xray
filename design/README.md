# 设计稿存档(v2 · spacexsi 设计系统)

来源:Claude Design 项目导出(2026-12-02 R-V2 整站视觉升级为 **v2 · spacexsi 设计系统**,**v1 原稿存档于 git 提交 `fc18a63`**)。

> **边界说明**:站点访客功能唯一边界 = **桌面**画板 `1a–1g` + `2a–2v`(29 块)+ **移动端**画板 `4a–4z` + `5a–5d`(30 块)+ 可交互原型。**DS 01–03 三份文件只是视觉系统与规范参考,不是功能边界**;v2 保留 v1 全部结构、尺寸与交互状态,仅替换视觉层并将 Notes 首页(`2a` / `4k`)重做为图文块。

## 文件清单与页面分组

(`canvas.json` 不入库,页面 / 画板分组如下表;既有文件保持 v1 原文件名不变,以保证仓库内所有既有引用有效。)

### 设计系统(DS 01–03 · 视觉规范参考,非功能边界)

| 文件 | 角色 |
|---|---|
| `Agent X-Ray DS 01 - Foundations.dc.html` | **DS 01 · 基础**(§01 六条设计原则 / §02 色彩系统 / §03 字体排版) |
| `Agent X-Ray DS 02 - Components.dc.html` | **DS 02 · 布局与组件**(§04 间距·发丝线网格·容器 / §05 按钮·Eyebrow·Chip·导航·图文块 A/B/C·统计格·内核·移动外壳·骨架) |
| `Agent X-Ray DS 03 - Imagery.dc.html` | **DS 03 · 图像 / 动效 / v1→v2 映射**(§06 四个生成式图族 / §07 动效 / §08 v1→v2 token 逐项映射表) |

### v2 · 桌面(`1a–1g` + `2a–2v` 共 29 块 + 可交互原型)

| 文件 | 角色 |
|---|---|
| `Agent Runtime Workbench.dc.html` | **静态画板集(v2,20 块,269,228 B)**:`1a–1e` Runtime 工作台 / `1f–1g` Tools 工具面板 / `2a–2e` Notes/About(**`2a` 重做为图文块**)/ `2f–2h` Skills 技能库 / `2i–2k` 加载态与错误态 / `2l–2m` 会话区一轮完成态 |
| `Agent X-Ray Source.dc.html` | **桌面画板集 · Source 源码 tab(v2,3 块,73,354 B)**:`2n` Source 首页(`/source` · README 态)/ `2o` 代码文件态 / `2p` 文件加载态 |
| `Agent X-Ray Crosslink.dc.html` | **桌面画板集 · 跨栏跨页联动(v2,2 块,36,156 B)**:`2q` 追问预填 + 卡片 ↔ Timeline 双向定位 / `2r` Notes 章节页「在 Runtime 里聊这一章」入口 |
| `Agent X-Ray Cards.dc.html` | **桌面画板集 · 会话区信息卡片(v2,2 块,56,438 B)**:`2s` 六种信息卡片 / `2t` 流式骨架 · 回落代码块 · 交互态三连 |
| `Agent X-Ray Cards 2.dc.html` | **桌面画板集 · 会话区 UI 组件 2.0(v2,2 块,76,028 B)**:`2u` 可回传卡 `choice` / `form` / `2v` 静态 HTML 沙箱帧 |
| `Agent X-Ray Prototype.dc.html` | **可交互原型(v2,112,966 B)**:单页状态机(Runtime/Notes/Series/Article/Skills/Skill/About 七屏 + RSS 弹层 + 右栏四 tab 切换 + Tools 展开 + Skill 目录树预览),`data-dc-script` 含全部演示数据(含 `ASSET` 封面表)与交互逻辑 |

### v2 · 移动(`4a–4z` + `5a–5d` 共 30 块)

| 文件 | 角色 |
|---|---|
| `Agent X-Ray Mobile - Runtime.dc.html` | **移动端画板集 · Runtime(v2,14 块,237,047 B)**:`4a–4j` 空状态至会话列表 / `4v–4w` 追问预填与双向定位 / `4y–4z` 移动端六种信息卡片与骨架回落 |
| `Agent X-Ray Mobile - Notes Skills About.dc.html` | **移动端画板集 · 其余(v2,12 块,204,314 B)**:`4k` Notes 首页(**重做为图文块**)/ `4l–4u` 系列·章节·目录·Skills·About·骨架·错误·载体适配 / `4x` 章节页「在 Runtime 里聊这一章」 |
| `Agent X-Ray Mobile - Runtime 2.dc.html` | **移动端画板集 · Runtime 2(v2,2 块,126,698 B)**:`5a` 可回传卡 / `5b` 静态 HTML 沙箱帧 |
| `Agent X-Ray Mobile - Shell.dc.html` | **移动端画板集 · 壳层(v2,2 块,53,867 B)**:`5c` 一级页顶部两态 / `5d` 屏底 Tab Bar 两态 + About 页尾备案行 |

### 运行时与图像资源

| 路径 | 角色 |
|---|---|
| `_runtime/` | Claude Design 导出运行时(`react.js`、`react-dom.js`、`support.js`)。所有 13 份 `.dc.html` 已改为通过 `./_runtime/*` 本地引用,替代原根目录 `support.js`(原 `design/support.js` 已删除);仅本地预览时需要,主站实现不依赖它 |
| `assets/` | 15 张生成式点阵 / 线框 / 轨道封面与头图 PNG(用于 DS 01–03、Workbench `2a`、Mobile `4k` 与 Prototype)。**注(2026-12-02 R-V2-PERF)**:生产封面已按所有者裁定用 `gpt-image-2.6` 按系列重做,`design/assets/` 里的 PNG 只作风格参考 |

### 开场宣传动画(`intro/`)

| 路径 | 角色 |
|---|---|
| `intro/index.html` | **首页开场视差动画原稿(v2,2026-12-02 归档)**:5 幕 × 2.6s 共 13s 三层视差横带(总说明 → Runtime → Notes → Skills → Source),收起 0.8s;含「跳过」「开始对话 ›」与导航栏「重播开场」按钮,支持 `prefers-reduced-motion`;生产实现按每用户每日首次打开首页播放 1 次,优化 WebP 素材放 `apps/web/public/intro/` |
| `intro/README.md` | 动画原稿说明与接入要点 |
| `intro/assets/` | 14 张原图 PNG(远景 `panel.png` 1600×600 + 13 张封面图 1200×675) |

> **v1 历史画板增删记录(2026-08-28 – 2026-09-10 留档;v1 原稿完整存档于 git `fc18a63`)**:
> _(以下记录的是 v1 阶段历次扩充画板时的产品裁定与几何/交互细节;v2 沿用全部功能边界、编号与交互裁定,视觉 token 与 Notes 首页图文块按 DS 01–03 及 v2 画板覆盖)_
> - `3a–3e`(管理后台 /admin 五页)于 2026-08-31 裁定废弃(管理功能改由无前端界面的 MCP 管理服务承担,见 ROUNDS.md R6),**2026-09-02 从画布删除**;`3x` 号段作废,不再复用。
> - `1f–1g`(Tools 工具面板)于 2026-09-02 新增:访客在 Timeline 里看得到 `tool_call`,却无处得知这个 agent 有哪些工具、吃什么参数、吐什么结果。面板是**只读**的能力说明(名称 / 中文标签 / 描述 / 入参 JSON Schema / 输出形态 / 工具分组),不含启停开关、日限额与 provider 名——那些是服务端配置,不对访客公开。
> - **`2f–2h`(Skills 技能库)于 2026-09-03 新增**:所有者裁定加**第四个顶部 tab「Skills」**,分享自己写的与精选的第三方 skill(Claude Code / Codex 通用的 `SKILL.md` 目录包)。三块画板:`2f` 首页(按用途四分类的卡片列表;卡片 = 等宽 skill 名 + 「自研 / 精选」描边微徽标 + 一句话中文描述 + 出处与文件数的元信息行;页脚两行:统计 + 「skill = 一个目录」的解释),`2g` 详情页(面包屑 / 等宽 22px 大标题 + 徽标 / 右上 `GitHub ↗` 与 `下载 zip` 两枚 ghost 按钮 / `INSTALL` 面板一行 `npx skills add <owner>/<repo> --skill <name>` + copy / 下半左栏 240px 粘性目录树 + 「本页目录」/ 右栏文件预览卡,默认打开 `SKILL.md`:frontmatter 键值块 + 按 2c 排版的 markdown 正文),`2h` 同一页点选 `scripts/review.py` 的状态(带行号列的代码视图,「本页目录」消失,安装命令 copy 处于 `copied` 态)。既有 12 块画板的导航条同步改成**四格**(Runtime · Notes · Skills · About),每格样式不变。**范围说明**:整个 tab 只读——没有搜索 / 筛选、没有点赞评论、不显示安装量;卡片上不放按钮(复制 / 下载都在详情页)。实现轮次:ROUNDS.md R-SKILLS。

> - **`2i–2k`(加载态与错误态)于 2026-09-03 新增**:站点投产后所有者报障 —— 点 Skills 卡片「经常没反应」、点 Notes 有时候也会,以及 `/skills/ppt-master` 白屏报 `Application error`。定位发现站点**没有任何加载态与错误边界**:软导航在服务端 RSC 返回之前 UI 一动不动(点 `diagram` 实测 4.0 秒静止),渲染失败则掉到 Next 的默认英文白屏。三块画板:`2i` Skill 详情页加载态(照 2g 逐项对位的骨架 + 面包屑右侧 `omSpin`「正在取…」)、`2j` Notes 章节页加载态(照 2c;**阅读进度线裁定为「不出现」**——正文没到就不存在「读到哪」)、`2k` 错误态(A 页面出错 / B 找不到,同一版式 460px 单列,A 带可复制的 `err_ + UTC` 标识、B 回显访问路径)。**骨架不新造视觉语言**:填充 `#eeeeee`、压在灰面上降一档 `#e0e0e0`,圆角走现有 4/5/6/7 档,动效只复用 `omPulseBg` 与 `omSpin`。**唯一的新语汇是 2k 的品牌色实心主按钮**(既有按钮语汇只有 ghost),由画板明确定为出口层级。每块画板下方带一块「裁定」面板,记录取舍与理由。实现轮次:ROUNDS.md R-PERF。
> - **`2l–2m`(会话区 · 一轮完成态)于 2026-09-03 新增**:核对发现会话区的工具调用卡**丢了**——画板 1a–1d / 1f–1g 一直画着两张(`read_file` / `bash`),首版 `bdc1ca4` 实现过,R3 `88dc2ae` 切真实数据源时断了来源,`ToolChip` 留成死代码。恢复卡片本身不涉及设计稿;**缺的是两个没画过的态**:`2l` 一轮已完成(处理过程收成一行「处理详情 · 2 次模型往返 · 2 次工具调用 · 0.4s」,13px/1.7 `#6b7280` 导航行、行尾 6px `#ef4444` 圆点提示「里面有一次没成功」,发送按钮回常态、Timeline 末行不再扫光;板上三条规则:无工具调用不出折叠行 / 进行中不折叠 / 最终回答为空只剩折叠行)、`2m` 折叠行展开 + `bash` 卡展开(边界 = 左侧 1px `#e0e0e0` 竖线 + 左内边距 14;卡片展开体紧贴卡下 4px、r6 + `rgba(0,0,0,.03)` 底 + 卡片同色描边、`INPUT` / `RESULT` 小标题、mono 11/1.6 每段最多 6 行 `max-height:106px` 超出接 `…(已截断)`;折叠行箭头 › / ˅,卡片箭头 ˅ / ˄;展开不做动画)。参考 pi-web 的折叠行为,但**不带**模型名 / provider 名 / 分段 token 与费用 / 「思考」块。**这两块不带 44px 站点导航条**(照抄 1a,1a 的工作台主屏本来就没有)。`support.js` 两边 md5 一致未动;本次拉稿 `diff | grep -c '^<'` 为 0,直接覆盖。提示词 `rounds/round-toolcards/design-prompt.md`;实现轮次:ROUNDS.md R-TOOLCARDS(2026-09-03 开工,分支 `round-toolcards`)。
>
> - **`4a–4u`(移动端,21 块)于 2026-09-07 新增**:所有者裁定做移动端,**主要目标场景是微信等社交 webview**。
>   放在**两份新文件**里(`- Runtime` = `4a–4j`、`- Notes Skills About` = `4k–4u`),桌面两份一个字节没碰 ——
>   所以这次拉稿**没有合并动作**,是纯新增文件。核心裁定是**两层语言**:外壳(顶部功能条 / 底部 Tab Bar /
>   Sheet / 胶囊按钮 / inset grouped 列表)按 **iOS 26** 重画;**内核**(Timeline 耗时色条 / Chain / Lifecycle /
>   工具卡解剖 / 代码视图行号与三色高亮 / markdown 排版)**照搬桌面 token,只做触控与换行适配**。
>   载体裁定见 CLAUDE.md 规则 8 的 R-MOBILE 修订段(PWA 只取 manifest + standalone + theme-color,
>   不做 SW、不做安装引导;竖屏靠 CSS 降级因为网页锁不了方向;禁双指要 JS 拦 `gesturestart`)。
>   微信带来的三条画法约束都画进去了:**每屏顶部画出微信导航栏 44pt 占位**(不可隐藏,所以我们自己的顶条
>   是**功能条不是标题栏**、不重复标题)、**内容安全高度 708**(845 − 59 状态栏 − 44 微信栏 − 34 Home Indicator)、
>   **玻璃材质给 `backdrop-filter` 降级两套值**(Android 微信内核支持不确定)。
>   提示词 `rounds/round-mobile/design-prompt.md`;实现轮次:ROUNDS.md R-MOBILE。
>
> - **`2n–2p`(Source 源码 tab,3 块)于 2026-09-08 新增**:所有者裁定加**第五个顶部 tab「Source」**(站点自身源码的只读浏览,
>   快照随每次生产发版发布、页面标 git SHA)并让 agent 读同一份快照。三块画板放**新文件** `Agent X-Ray Source.dc.html`
>   (`Workbench` 离 256 KiB 截断线只剩十几 KB);既有 20 块桌面画板的导航条同步改成**五格**(`Runtime · Notes · Skills · Source · About`,
>   `2l` / `2m` 本来没有导航条、照旧);原型 `navTabs` 五格 + Source 两屏(首页 README 态 / 点目录树切换文件、目录行展开收起、copy 回落、`GitHub ↗` 外链),
>   演示数据含一条 `apps/web/app/(site)/notes/[series]/page.tsx`。画板上的裁定:目录树宽 **264**(2g 是 240;树最深 8 层、末层要留得下 `[chapter]/`),
>   默认只展开**当前文件所在的那条路径**、其余目录收起(直达 `/source` 时六个根目录全收起);**不要**「本页目录」(README 只有四个小节而目录树有 294 个文件);
>   meta 行顺序 = 快照 SHA(短 7 位)→ 发布日期 → 文件数 → 总字节,描述的是仓库快照不是当前文件;`GitHub ↗` 首页指 `/tree/<40 位 sha>`、文件页指 `/blob/<sha>/<path>`,
>   不带行号锚点;**长行只在代码列一个 `overflow-x:auto` 容器里横滚**(行号列钉住,行高写死 20.4px);copy 的 `copied` 态 1.5s 回落(同 2h);
>   加载态照 2i 规则(`omPulseBg` 只给 22px 标题条与代码区第一行,「正在取 <path>…」压在面包屑右侧);**不画空态**(没有快照走 `2k`-B)。
>   **拉稿判据**:Source 72,151 B / 3 块;`Workbench` 250,586 B(仍在上限内)/ 20 块;Prototype 107,457 B;`support.js` md5 未变;
>   三份 `</x-dc>` / `</html>` / `<div>` 开合全过。**合并口径**:`Workbench` 相对本地的 11 处差异**全部是导航行**(`About` → `Source` + `About`);
>   Prototype 的 17 处差异 = `hint-placeholder-count` 4 → 5、`navTabs` 五格、Source 两屏,以及会话区从静态 HTML 改成**数据驱动**
>   (`sessTitle` / `sessRunning` / `sessDone` / 折叠行 / 卡片展开体 —— 把 2l / 2m 的态补进了原型);本地 `design/` 自 2026-09-03 写回云端后**没有任何本地改动**
>   (`git log -- design/` 最近一次是 R-MOBILE 的纯新增),所以三份直接覆盖,没有三方合并。
>   提示词 `rounds/round-source/design-prompt.md`;实现轮次:ROUNDS.md R-SOURCE。
>
> - **`2q`–`2r`(桌面 · 跨栏跨页联动,2 块)+ `4v`–`4x`(移动端,3 块)于 2026-09-08 新增**:所有者裁定把画板 `1b` / `4f` 上一直是死按钮的
>   `Ask why ↗` 做实,并加两条联动 —— 会话区工具卡 ↔ Timeline 行**双向定位**、Notes 章节页 →  Runtime 的「在 Runtime 里聊这一章」入口。
>   三件事共用**一个原语**:「把一句预设文本放进输入框,**永不自动发送**」。桌面两块放**新文件** `Agent X-Ray Crosslink.dc.html`
>   (`Workbench` 离 256 KiB 上限只剩十几 KB);移动 `4v` / `4w` 追加进 `- Runtime`、`4x` 追加进 `- Notes Skills About`;`1b` / `4f` **只加注释面板、图形不动**。
>   画板上的裁定:两条新链接**照抄 `Ask why ↗` 的画法**(11px 品牌色 + r5 + padding 2/6 + hover 露 `#eeeeee` 底 + 尾部 `↗`;详情卡右上并排、间距 6、
>   **Ask why 永远在最右**),会话区那条在**卡片展开体之内**、`RESULT` 段下 10、mono 11 品牌色左对齐;**「定位」= 既有展开态 + 滚入视野**,
>   不新增高亮色 / 不加「已定位」徽标 / 滚动不画动效;**对不上(`toolCallId` 找不到)就整条不渲染**,不画禁用态、不弹「定位失败」;
>   追问文案**两种形状**(工具行带工具名与入参摘要,非工具行只有 Turn 标签 + 事件名),只用 Timeline 行上拿得到的字段(无行号 / 模型名 / provider 名);
>   `2r` / `4x` 的入口**取方案 A**(meta 行末尾文本链接,与「原文」同一语汇)而非 h1 右侧 ghost 按钮 —— 理由是同类信息同行、它不是本页主动作、A 不新增组件;
>   Runtime tab 被隐藏时整条链接不渲染(连同前面那个「·」)。移动端两处增量:`4x` 的 meta 行行高提到 **1.9** 并允许自然换行(命中区与「原文」同一取舍,不单独升 44);
>   `4w` 定案**只留 Ask why 胶囊**,「查看卡片」下沉成详情块底部一行链接(详情块内宽约 308,两枚胶囊会把 INPUT 挤到 148),与①屏的「在 Timeline 里查看 ↗」互为镜像。
>   **拉稿判据**:Crosslink 35,473 B / 2 块;`Mobile - Runtime` 169,125 B / 12 块;`- Notes Skills About` 198,838 B / 12 块;`Workbench` 252,962 B / 20 块(只多了 1b 那块注释);
>   四份 `</x-dc>` / `</html>` / `<div>` / `<sc-for>` / `<sc-if>` 开合全过;`support.js` md5 未变。**合并口径**:`Workbench` 与 `- Notes Skills About` 的 `diff | grep -c '^<'` 为 0,
>   `- Runtime` 唯一一处 `<` 是 `renderVals` 返回行被**就地改写**(补 `w2before, w2after` 两个数据源),不是本地行被删,所以四份直接覆盖、没有三方合并。
>   提示词 `rounds/round-crosslink/design-prompt.md`;实现轮次:ROUNDS.md R-CROSSLINK。
>
> - **`2s`–`2t`(桌面 · 会话区信息卡片,2 块)+ `4y`–`4z`(移动端,2 块)于 2026-09-09 新增**:所有者裁定让 agent 在回复里嵌**信息卡片**(2026-09-08 圈定 2-A 内容级:
>   模型在正文里写 ` ```xray-card` ` + JSON 围栏,渲染器识别 `language-xray-card` 画卡,**不是 pi 工具**)。桌面两块放**新文件** `Agent X-Ray Cards.dc.html`
>   (`Workbench` 离 256 KiB 只剩 9 KB);移动两块追加进 `- Runtime`。画板上的裁定:**这是第二种卡,不是第三种视觉语言** —— 工具卡 = 「agent 做了什么」,
>   信息卡 = 「agent 给你看什么」,外框一律照 `2m` 展开体(r6 + `rgba(0,0,0,.03)` 底 + 1px `#e0e0e0`),与工具卡的唯一区别是描边用中性色、不用状态色,**卡里一处不用语义色**;
>   标题行可选(mono 10/600 `#9ca3af` 0.08em,与 INPUT / RESULT 同一枚),**collapsed 卡的标题行不可省**(收起态唯一的把手,行首 12px 箭头 › / ˅ 与 `2l` 同一枚);
>   六种主体:`stat` 2–4 格一排(mono 22/650 tabular 大数字 + 12 单位 + 12 标签 + 11 note,格间 1px 竖分隔)/ `kv` ≤ 20 行(键列定宽 150 次级色)/ `table` ≤ 6 列 × 20 行
>   (照 `2c` 表格,**全出血、靠卡片描边当外边线**,数字列 mono tabular;`sortable` 时表头 10px 箭头 ˅ / ˄、当前排序列整格品牌色,列宽不随排序变)/ `list` 序号 mono 13 定宽 22 + 13/1.7 正文 + 可选 11 note /
>   `compare` 3 列 ≤ 20 行(首列次级色)/ `tabs` ≤ 5 页、每页装其它五种之一、不能再套 tabs,**形状定案胶囊单选组**(取 `2c` 顶栏导航那一枚,唯一改动 = 选中文字换品牌色;不做下划线 tab,
>   免得被读成第二个面板)。卡底可选:≤ 5 条 13px 品牌色文本链接(`↗` 只给站外)+ 至多一枚 ghost 32/r7 动作按钮(文案由模型给,点了只把那句话放进输入框、不发送);
>   所有值都是字符串 ≤ 200 字、**不解析 markdown**。**回落规则**:JSON 解析失败 / 超限 / 未知 kind 一律渲染成普通代码块(`2c` 画法,语言标签 `xray-card`,连 copy 一起继承),
>   **没有错误提示**。**流式骨架**:围栏已开、未闭合期间显示,卡框先立住 + 一条标题条(r6)+ 三条正文条(r4),不预测行数,骨架色叠在灰面上降一档 `#e0e0e0`,`omPulseBg` 只挂标题条;
>   闭合即整块换成卡或回落代码块。交互只有四种(tabs 切换 / 折叠 / 表头排序 / 单选切面板),**三种都不做动画**;**卡片留在最终回答里、不进折叠行**;卡片级没有「查看轨迹」入口。
>   **移动端(`4y` / `4z`)**:内核 token 一字未改,只动触控 / 换行 / 横滚 —— 横滚只有 `table` 一处(内容定宽 480,超出卡片右缘直接裁切,不加渐隐);`compare` 在 A / B 列各 < 160
>   (卡内宽 < 480)时**上下堆叠**(列名降级成行内 mono 10 小标题),≥ 480 走横滚;`stat` 改两列网格(第 2 格左分隔、第 3 格上分隔);`tabs` → `SegmentedControl`(`4e` 那一枚,
>   **选中态不套品牌色**);卡底动作按钮改胶囊(44 命中)并换到链接下方独占一行;collapsed 标题行 min-height 44;回落代码块正文 `overflow-x:auto + white-space:pre`。
>   **拉稿判据**:Cards 55,339 B / 2 块;`Mobile - Runtime` **234,371 B** / 14 块(**离上限只剩 27 KB**);`Prototype` 与 `support.js` md5 未变(原型本次未加卡片屏);
>   两份 `</x-dc>` / `</html>` / `<div>` / `<sc-for>` / `<sc-if>` 开合全过。**合并口径**:`- Runtime` 的 `diff | grep -c '^<'` 为 0(466 行纯新增),Cards 是新文件,直接覆盖、无三方合并。
>   提示词 `rounds/round-cards/design-prompt.md`;实现轮次:ROUNDS.md R-CARDS(2026-09-09 开工,分支 `round-cards`)。
>
> - **`2u`–`2v`(桌面 · 会话区 UI 组件 2.0,2 块)+ `5a`–`5b`(移动端,2 块)于 2026-09-09 新增**:所有者裁定做 UI 组件 2.0(A = `xray-card` 加 `choice` / `form` 两种**可回传** kind,回传 = 发送;
>   B = ` ```xray-html ` 围栏 → `sandbox=""` 静态帧;C / D 两档暂不考虑)。四块画板**全部放新文件**(桌面 `Agent X-Ray Cards 2.dc.html`,移动 `Agent X-Ray Mobile - Runtime 2.dc.html`):
>   `Workbench` 只剩 9 KB、`Mobile - Runtime` 只剩 27 KB,都放不下。画板上的裁定:**「这不是第三种卡」** —— 两种新 kind 长在 2s / 2t 的信息卡语汇上一处未改,
>   唯一新增的两个形状是选择指示(单选 15px 圆点 / 多选 15px r4 方框,常态 1px `#e0e0e0` + 白底,选中态描边与填充换 `#2563eb`,多选内嵌 9px 白色对勾);单选**没有按钮**、点任一选项即刻发出并锁定,
>   多选与 form 靠卡底一枚 submit(ghost 32 高 r7,缺省「提交」;多选至少选中一项 / form 必填填满前禁用,禁用 = 文字 `#9ca3af`、描边底色不变、无 hover);发出的就是一条普通访客气泡、**没有任何「来自卡片」的标记**,
>   文本组成 = choice「题干: label」(多选以「、」相连)/ form「题干 字段: 值; 字段: 值」,**title / note / placeholder / 按钮文案一律不进消息**;锁定态已选高亮保留、未选 label 降到 `#9ca3af`、文案不变(不改成「已提交」);
>   busy 态与底部发送按钮同一副禁用视觉;两种态都不做动画;选中与锁定都是本地状态,刷新回初始态。帧:**外框照代码块 / 工具卡展开体**(r7 + 1px `#e0e0e0`,帧内容不另画外框),**没有标题栏与任何工具栏**,
>   宽 = 正文宽(桌面 640 / 移动 358)、高由开围栏行声明夹到 160–480(移动 ≤ 360)缺省 320、超高帧内滚;帧内配色 = 站点主题变量;流式先按声明高度立骨架(三条 r4 骨架条,`omPulseBg` 一处锚点)、闭合原位换成帧、不做渐进渲染、不做动画;
>   写坏 / 超 16 KB → 普通代码块(语言标签 `xray-html`)无错误提示。移动端(`5a` / `5b`)只做三处触控适配:选项行整行 min-height 44、submit 换成胶囊独占一行 44 高(`rgba(120,120,128,.12)` 底 + 品牌色字)、
>   输入框取站内胶囊语汇(44 高、r10、15px,聚焦白底 + 品牌色描边);帧内比 358 宽的内容在帧内横滚、页面不横滚;键盘弹起时被聚焦字段整条落在可见区(⑨屏)。
>   **拉稿判据**:Cards 2 75,355 B / 2 块;Mobile - Runtime 2 125,528 B / 14 屏 2 块;两份 `</x-dc>` / `</html>` / `<div>` 开合全过;`support.js` md5 未变。**合并口径**:两份都是新文件,直接落盘、无三方合并;既有七份一个字节没碰。
>   提示词 `rounds/round-cards2/design-prompt.md`;实现轮次:ROUNDS.md R-CARDS-2(2026-09-09 开工,分支 `round-cards2`)。
>
> - **`5c`–`5d`(移动端 · 壳层,2 块)于 2026-09-10 新增**:所有者在真机 **standalone(添加到主屏幕)**下报障四条 ——
>   非 Runtime 页头部一条空白、Tab Bar 下方一条白带、备案号占屏底高度、Tab Bar 收起后剩一条只有图标的残条。
>   根因是**移动端 21 块画板以微信 webview 为主场景画**:每屏顶部画着「微信导航栏 44 · 不可控」占位,一级页那条两侧全空的
>   功能条在微信里读起来是宿主标题栏的延续,而 standalone / 普通浏览器里宿主那条**不存在**,它就成了一条什么都不装的 44 白边;
>   屏底三条则是同一件事 —— 备案底栏(画板从来没画过它,是 `docs/deploy-cn-lightweight.md` 的部署约束)占着屏底,
>   Tab Bar 于是贴的是「内容区的底」。两块画板定的是同一件事的两端:**这两个载体下一屏的顶部与底部各留多少、各长什么样**;
>   内容区(列表 / 卡片 / 内核层 / markdown 排版)一律不动。放**一份新文件**(`- Notes Skills About` 198,838 字节,离上限只剩 63 KB,不追加)。
>   画板上的裁定:一级页(Notes / Skills / About)**到顶整条不画**、大标题贴安全区下 8,滚过大标题后玻璃条淡入、条内 **17/600 页名左对齐**
>   (`4k` 附早已定过的收起规则,首版没实现);**二级页(`4m` / `4p`–`4q`)不变** —— 它们的条里有带文字的返回,本来就不是空条;
>   Notes 的 RSS 到顶时**原尺寸平移**回大标题行右端(位置照桌面 `2a`,视觉仍是 `4k` 那枚 30 圆 + `rgba(120,120,128,0.12)` 底、命中 44);
>   Tab Bar 贴**真正的屏底**、玻璃盒子高 = 49 + 安全区、收起时位移量 = **条整高**(现状那条 26 高残条正是量成 49 的结果);
>   备案两号进 **About 页尾**,各占一行居中、命中 390×44 相接、公安图标 18×20 在号码左侧、mono 11 `#9ca3af`,
>   **是页尾小字不是分组卡**(不加卡、不加分隔线、不加「备案信息」标题),不用 ellipsis;
>   `4r` 里「外观」上移到技术栈之前,让技术栈 + 导流句 + 页尾连成收尾(**本轮唯一一处内容顺序调整**)。**一个新 token 都不加**。
>   **拉稿判据**:Shell 53,144 B / 2 块 6 屏;`</x-dc>` / `</html>` 各 1、`<div>` 开合 196/196、无控制字符、LF。
>   **合并口径**:纯新增文件,直接落盘、无三方合并;既有九份一个字节没碰(`support.js` 本轮未重拉 —— 前两次拉稿 md5 均一致,且新增文件不依赖新的运行时特性)。
>   提示词 `rounds/round-mobile2/design-prompt.md`;实现轮次:ROUNDS.md R-MOBILE-2(2026-09-10 开工,分支 `round-mobile2`)。
>
> **⚠️ 单文件 256 KiB 硬上限(2026-09-07 实测撞线;2026-12-02 R-V2 复核)**:DesignSync `get_file` 的上限是
> 262,144 字节,**超了静默截断、不报错**。
> **v2 的 `Agent Runtime Workbench.dc.html` 为 269,228 字节**,已超过 256 KiB 截断线——本次通过 Claude Design **zip 导出**获得完整文件(`</x-dc>`=1、`</html>`=1、`<div>` 1148/1148 全配平),保持原样入库、不拆分;后续若经 DesignSync 回写/重拉前必须先由所有者拆分文件。其余 12 份 `.dc.html` 均在 256 KiB 以内(`Mobile - Runtime` 237,047 B / `Mobile - Notes Skills About` 204,314 B)。拉稿/导入后一律先验四项判据:字节数 / `</x-dc>` 与 `</html>` / `<div>` 开合 / 画板数。

## 本地预览

所有 `.dc.html` 已从 `./_runtime/` 加载本地运行时(`react.js`、`react-dom.js`、`support.js`)与 `./assets/*` 图像资源(原根目录 `support.js` 已删除)。请起本地静态服务器通过 HTTP 打开(例如 `cd design; python -m http.server 8765`,需联网加载 Google Fonts 中的 `Geist` / `Geist Mono`)。**注意别用 IDE 预览面板或 `file://` 直接打开**:`data:` URL 或部分浏览器的本地安全策略会阻断 `./_runtime/*` 脚本执行。

## v2 设计 token 速查(以 DS 01 / DS 02 / DS 03 为准)

- **中性色 (Neutrals)**:
  - `#F4F5F6` (`paper`: 页面底 · 侧栏底 · 导航条底)
  - `#FFFFFF` (`white`: 卡片 · 输入框 · 弹层 · 外链按钮底)
  - `#EAEBEB` (`mist`: hover · 数值 chip · 骨架填充)
  - `#E0E1E2` (`slate`: 发丝线 1px 边框/网格缝 · 次按钮底 · 选中导航 tab 底)
  - `#D2D4D5` (`graphite`: 次按钮 hover · 虚线注释)
  - `#D5D9E2` (`dove`: 列表选中行)
  - `#7D8187` (`fog`: 三级文字 · mono meta · 禁用按钮文字 · 代码注释)
  - `#626366` (`secondary`: 二级文字 = 黑 60%)
  - `#000000` (`primary`: 正文 · 主按钮实底)
- **强调色与深色面 (Accent)**:
  - `#0055FF` (`cobalt`: eyebrow · 链接 · 选中 · `chain` 模式 · 关键字高亮;hover `#0044CC` `cobalt-hover`)
  - `#FF1A1A` (`signal`: 分区标题发丝线起点 10×2 刻度 · 「最新」标记 · Logo 角标)
  - `#0A1626` (`midnight`: 深色面板冷底)/ `#272727` (`charcoal`: 深色高亮条 · 深底次按钮)/ `#121212` (`codeblock`: 深色代码块)
- **语义 · 栏目 · 事件模式**:
  - 成功 `#16A34A` (`success`,兼 `deep-dive` 栏目 · 代码字符串高亮)+ `rgba(34,197,94,.04/.25)` 淡染
  - 错误 `#EF4343` (`error`,兼 `veto` / 拦截)+ `rgba(248,113,113,.05/.3)` 淡染
  - 警告 `#E7B008` (`warning`,兼 `takeover` · `engineering` 栏目)
  - 暮紫 `#6C28D9` (`dusk`,兼 `frontier` 栏目)
  - 点阵辅助 `#9CB8DD` (`breeze` 冷色点阵)/ `#FFD085` (`dawn` 暖色点阵高光)
  - 栏目色 (Notes / Skills):`pm=#0055FF` · `deep-dive=#16A34A` · `engineering=#E7B008` · `frontier=#6C28D9`
  - 事件模式 (Timeline):`notify=#7D8187` · `veto=#EF4343` · `chain=#0055FF` · `takeover=#E7B008`
  - 工具分组 (1f–1g):纯函数组=`#626366`/`#7D8187` · 外呼组=`#0055FF` · 会话绑定组=`#E7B008` · 沙箱执行组=`#6C28D9`
- **字体与字重 (Typography,DS 01 §03)**:
  - 无衬线:`'Geist', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif`
  - 等宽:`'Geist Mono', ui-monospace, monospace`(替代 v1 JetBrains Mono)
  - 标题字重:**500**(Display XL 56/64 · Display 32/40 · Heading 24/32 · Title 16/24 · UI 14/20 均用 500;仅 `NEW` 徽标等微小计数用 600;不再使用 650/700)
  - Markdown 正文 `15px / 1.8` 保留
- **圆角与按钮语汇 (DS 01 §01 · DS 02 §05)**:
  - **全站零圆角**(`border-radius: 0`),所有容器、按钮、徽标、卡片、Sheet 一律直角;仅真圆元素(状态点 50%、头像、Home Indicator、spinner)保留圆角
  - **三种按钮**(30 高 · 14/500 · 直角):主按钮 `#000000` 实心 + 白字 / 次按钮 `#E0E1E2` 软底无描边 / 外链按钮 `#FFFFFF` + `1px #E0E1E2` 框;禁用态文字降为 `#7D8187`、底色不变
  - **导航条**:44 高 `#F4F5F6` (`paper`)底 + `1px #E0E1E2` 底边;18px Logo 标(黑方块 + 白斜扫描线 + `#FF1A1A` 右下角标);纯文字 tab(选中 `#E0E1E2` 底 + 500,未选 `#626366`,hover `#0055FF`)
- **Notes 图文块与图像族 (DS 02 §05 · DS 03 §06)**:
  - A 标准图文块(16:9 封面 + chip + 标题 + 描述 + 更新时间 / `阅读 ›`)· B 横版精选(占两列 1.35:1 + `FEATURED` 黑标 + 黑色主按钮)· C 深图压标题(标题移图上垫 `#000000` 高亮条,用于 `engineering` 深底图族)
  - 四个生成式图族:`pm` 粒子波带 / `deep-dive` 等轴线框 / `engineering` 点阵地形 / `frontier` 轨道与等高线;图上文字垫实色高亮条,不直接压图
- **动效 (DS 03 §07)**:
  - `ease-settle = cubic-bezier(.22, 1, .36, 1)`(用于 Sheet / 弹层等入场,v1 规定不做动画的展开仍不做);默认过渡 `150ms`(仅 `color` / `background`);`omPulseBg`(1.8s)· `omWaveSweep`(1.8s,换 `#0055FF` 钴蓝)· `omSpin`(0.8s,保留圆形)
  - Timeline 色条宽度公式保持:`min(198, max(4, round(sqrt(ms)*11)))`

## v1 → v2 映射摘要(DS 03 §08)

| 用途 | v1 | v2 |
|---|---|---|
| 页面底 | `#FFFFFF` | `#F4F5F6` (`paper`) |
| 卡片 / 面板 | `#F5F5F5` | `#FFFFFF` (`white`) |
| hover | `#EEEEEE` | `#EAEBEB` (`mist`) |
| 选中行 | `#E8E8E8` | `#D5D9E2` (`dove`) |
| 边框 · 发丝线 | `#E0E0E0` | `#E0E1E2` (`slate`) |
| 正文 | `#1A1A1A` | `#000000` |
| 二级文字 | `#6B7280` | `#626366` |
| 三级文字 | `#9CA3AF` | `#7D8187` (`fog`) |
| 品牌色 / hover | `#2563EB` / `#1D4ED8` | `#0055FF` (`cobalt`) / `#0044CC` |
| `takeover` / `engineering` | `#F9C22E` | `#E7B008` (`warning`) |
| `frontier` | `#8B5CF6` | `#6C28D9` (`dusk`) |
| 实心主按钮 | `#2563EB` 实心 | `#000000` 实心 |
| ghost 按钮 | `#EEEEEE` + 描边 | `#E0E1E2` 软底无描边(外链按钮白底发丝线框) |
| 圆角 `r4–r20` | 4 / 5 / 6 / 7 / 12 / 16 / 20 | `0`(圆点 50% / spinner / Home Indicator 保留) |
| 等宽 / 无衬线字体 | `JetBrains Mono` / 系统栈 | `Geist Mono` / `Geist → PingFang SC` |
| 标题字重 | `650 / 700` | `500` |
| 顶部导航 tab | 胶囊分段控件 | 纯文字 tab + `slate` 选中底 |
| Notes 卡片 | 纯文字灰块 | 图文块(`2a` / `4k` 手工重做) |
