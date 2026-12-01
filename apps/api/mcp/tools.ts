// MCP 管理面的工具集(ROUNDS.md R6 首批)。
//
// 分组:notes 三张表 CRUD · 附件上传/删除 · About 内容 · LLM provider · 工具启停。
// **统计查询 tools 不在本轮**(数据面是 R8,所有者裁定)。
//
// 三条口径:
//   1. **入参即标准 markdown,server 只校验不改写**(Obsidian 改写器随 R5 管道退役)。
//      正文一个字节都不动;只派生 word_count / content_hash(见 content.ts)。
//   2. **凭据只出掩码**:LLM key 的任何读回都是 `sk-…abcd`,且掩码在服务端算好 ——
//      tool result 会进管理端的模型上下文(docs/security.md §3)。
//   3. **写操作全审计**;失败也审计(outcome=error),不写日志的写操作不存在。
//
// `import * as z` 而不是 `import { z }`:后者在 vitest 的 SSR transform 下拿到的是
// undefined(实测 `z.string` 报 "undefined is not an object",而同一份代码在
// node / bun 直跑都正常)。zod 4 把全部构造器摆在包的顶层命名导出上,
// `z.string === (import * as z).string`,换成命名空间导入语义完全一致。
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { audit } from "./audit";
import { configEncryptionKey } from "./secrets";
import * as store from "./store";
import { ConflictError, NotFoundError } from "./store";
import { safeErrorText } from "../shared/redact";
import { SITE_TZ_LABEL } from "../shared/site-time";
// 域白名单的判据与 agent 侧是同一份实现(两个面不互相 import,故落在 shared/);
// 搜索与生图各一份清单,刻意不合一(shared/imagegen-hosts.ts 文件头)
import { allowedImageHosts, checkImageBaseUrl } from "../shared/imagegen-hosts";
import {
  NOTES_ASSET_CONTENT_TYPES,
  NOTES_ASSET_TYPES,
  assetPreviewUrl,
  maxAssetBytesFor,
  validateNotesAssetBytes,
} from "../shared/notes-asset";
import { allowedHosts, checkBaseUrl } from "../shared/websearch-hosts";
// tab 的闭集与读面(apps/api/site/)共用同一份登记表;两个面不互相 import,故落在 shared/
import { SITE_TAB_KEYS } from "../shared/site-tabs";
// agent 可用 skills 的代码清单与一致性判据(R-SKILLS-2):agent 侧注册环节用的是同一份,故落在 shared/
import { compareSkillFiles } from "../shared/skill-manifest";
import { AGENT_SKILLS } from "../shared/skills.generated";
// skill 一包文件的形状上限(R-SKILLS);深层规则(路径 / kind / NUL / frontmatter)在 store 调 validateSkillPack
import {
  MAX_SKILL_FILE_BYTES,
  MAX_SKILL_FILES,
  MAX_SKILL_PATH_LENGTH,
  SKILL_FILE_KINDS,
  SKILL_NAME_RE,
  SKILL_REPO_RE,
} from "../shared/skill-pack";
// 源码快照的形状上限(R-SOURCE);深层规则(路径 / kind / NUL / sha256)在 source-store 调 shared/source-pack
import {
  MAX_SOURCE_BATCH_BYTES,
  MAX_SOURCE_BATCH_FILES,
  MAX_SOURCE_FILE_BYTES,
  MAX_SOURCE_FILES,
  MAX_SOURCE_PATH_LENGTH,
  SOURCE_FILE_KINDS,
  SOURCE_SHA_RE,
  SOURCE_SHA256_RE,
} from "../shared/source-pack";
import * as sourceStore from "./source-store";

/**
 * slug 口径必须与 `apps/api/notes/series.ts` 的 SLUG_RE 一字不差。
 * 两边一旦漂移,表现是「系列页列得出、点开 400」—— 没有任何一侧会报错
 * (R5 的 notes-sync 踩过同一个坑,那条注释随管道删除,判据搬到这里)。
 */
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const slug = z.string().regex(SLUG_RE, "slug 需匹配 ^[a-z0-9][a-z0-9-]{0,63}$");

/** 分类圆点色:design token 里的 6 位 hex,不接受任意 CSS 颜色(规则 7 的边界)。 */
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "dot 需为 #RRGGBB");

/**
 * 空串,或一个**能解析出主机名**的 http(s) 绝对地址。
 *
 * 【为什么不能只做前缀匹配】(codex 第 2 轮 P3)`/^https?:\/\//` 会放过
 * `https://` 与 `http://?x` 这类没有主机的串:它们进得了库,前端照样渲染成
 * 一个点不开的链接。交给 WHATWG 的 `URL` 解析,坏地址在这里就被拒。
 *
 * 协议白名单不能省 —— `new URL("javascript:alert(1)")` 是**能解析成功**的
 * (protocol=`javascript:`,hostname 为空);两个条件缺一不可。
 */
export function isHttpUrl(value: string): boolean {
  if (value === "") return true;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
}

/**
 * 附件文件名:`<内容哈希>.<ext>`,不含路径分隔符 —— 它直接进 URL。
 *
 * **刻意只收小写**(codex 复审 P2,已用真 Caddy 实测复现):原先带 `i` 标志,
 * 于是 `photo.JPG` 能上传成功、回一个 `/notes/…/photo.JPG` 的地址,
 * 而生产的 Caddy matcher 与 next dev 的 rewrite 都只认小写扩展名 ——
 * 那张图在线上会绕过供图路由、落到前端的 404。收紧输入比让两处 matcher
 * 变大小写不敏感更省:文件名本来就约定是小写十六进制哈希。
 */
const ASSET_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,95}$/;

/** 单篇正文上限:vault 里最长的一篇约 12 万字符,1MB 留足余量。 */
const MAX_CONTENT_BYTES = 1024 * 1024;

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

function ok(payload: unknown): ToolResult {
  return {
    content: [
      { type: "text", text: typeof payload === "string" ? payload : JSON.stringify(payload, null, 2) },
    ],
  };
}

function failed(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** 审计上下文:endpoint 层把本次请求的来源塞进来,tools 层只管带上。 */
export interface ToolContext {
  remote?: string;
}

/**
 * 写工具的统一外壳:执行 → 审计 → 整形。
 *
 * 为什么所有写工具都必须过这里:`docs/security.md` §4 要求「全部写操作写审计日志」。
 * 让每个工具自己记的话,漏一个是没人会发现的 —— 少一条审计不会让任何用例失败。
 *
 * 业务异常(NotFoundError / ConflictError)转成 `isError` 的 tool result 而不是抛:
 * MCP 客户端拿到的是模型能读懂并纠正的一句话,而不是一个协议层错误。
 * 非预期异常只回固定文案,原文进服务端日志(与 /agent/ask 的口径一致)。
 */
async function write(
  ctx: ToolContext,
  tool: string,
  summary: string,
  run: () => Promise<unknown>,
): Promise<ToolResult> {
  try {
    const result = await run();
    await audit({ outcome: "ok", method: "tools/call", tool, summary, remote: ctx.remote, detail: result });
    return ok(result);
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ConflictError) {
      await audit({
        outcome: "error",
        method: "tools/call",
        tool,
        summary: `${summary} — ${err.message}`,
        remote: ctx.remote,
      });
      return failed(err.message);
    }
    const text = safeErrorText(err);
    console.error(`mcp tool ${tool} failed: ${text}`);
    await audit({
      outcome: "error",
      method: "tools/call",
      tool,
      summary: `${summary} — ${text}`,
      remote: ctx.remote,
    });
    return failed("操作失败,详见服务端日志。");
  }
}

/** 读工具:不进审计(量大且无价值,§4 只要求写操作),异常口径与写工具一致。 */
async function read(tool: string, run: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return ok(await run());
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ConflictError) return failed(err.message);
    console.error(`mcp tool ${tool} failed: ${safeErrorText(err)}`);
    return failed("查询失败,详见服务端日志。");
  }
}

const toIso = (ms: number) => new Date(ms).toISOString();
const toIsoOrNull = (ms: number | null) => (ms === null ? null : toIso(ms));

/** ISO 8601 校验:`new Date()` 对 "abc" 返回 Invalid Date 而不是抛,必须显式判。 */
const isoDate = z
  .string()
  .refine((s) => !Number.isNaN(new Date(s).getTime()), "需为可解析的 ISO 8601 时间");

export function registerTools(server: McpServer, ctx: ToolContext): void {
  // ───────────────────── 分类 ─────────────────────

  server.registerTool(
    "notes_categories_list",
    {
      title: "列出 Notes 分类",
      description: "Notes 四分类(产品经理 / 源码拆解 / 代码工程 / AI 前沿)及各自的系列数。",
      inputSchema: {},
    },
    async () => read("notes_categories_list", () => store.listCategories()),
  );

  server.registerTool(
    "notes_category_upsert",
    {
      title: "新建/更新 Notes 分类",
      description: "按 slug 建或改一个分类。dot 是分类圆点色(design token 的 #RRGGBB)。",
      inputSchema: {
        slug,
        name: z.string().min(1).max(64),
        dot: hexColor,
        sortOrder: z.number().int().min(0).max(9999).default(0),
      },
    },
    async (args) =>
      write(ctx, "notes_category_upsert", `分类 ${args.slug}`, async () => {
        await store.upsertCategory(args);
        return { slug: args.slug, status: "saved" };
      }),
  );

  server.registerTool(
    "notes_category_delete",
    {
      title: "删除 Notes 分类",
      description: "分类下还有系列时拒绝删除。",
      inputSchema: { slug },
    },
    async (args) =>
      write(ctx, "notes_category_delete", `删分类 ${args.slug}`, async () => {
        await store.deleteCategory(args.slug);
        return { slug: args.slug, status: "deleted" };
      }),
  );

  // ───────────────────── 系列 ─────────────────────

  server.registerTool(
    "notes_series_list",
    {
      title: "列出 Notes 系列",
      description: "系列及其章节数、附件数;可按分类过滤。",
      inputSchema: { categorySlug: slug.optional() },
    },
    async (args) => read("notes_series_list", () => store.listSeries(args.categorySlug)),
  );

  server.registerTool(
    "notes_series_upsert",
    {
      title: "新建/更新 Notes 系列",
      description: "按 slug 建或改一个系列。slug 同时是 URL 片段 /notes/<slug>,建后不要再改。",
      inputSchema: {
        slug,
        categorySlug: slug,
        name: z.string().min(1).max(128),
        description: z.string().max(512).default(""),
        sortOrder: z.number().int().min(0).max(9999).default(0),
      },
    },
    async (args) =>
      write(ctx, "notes_series_upsert", `系列 ${args.slug}`, async () => {
        await store.upsertSeries(args);
        return { slug: args.slug, status: "saved" };
      }),
  );

  server.registerTool(
    "notes_series_delete",
    {
      title: "删除 Notes 系列",
      description: "系列下有章节或附件时必须显式 cascade=true —— 它们会被一并删除,不可恢复。",
      inputSchema: { slug, cascade: z.boolean().default(false) },
    },
    async (args) =>
      write(ctx, "notes_series_delete", `删系列 ${args.slug} cascade=${args.cascade}`, async () => {
        await store.deleteSeries(args.slug, args.cascade);
        return { slug: args.slug, status: "deleted" };
      }),
  );

  // ───────────────────── 章节 ─────────────────────

  server.registerTool(
    "notes_chapters_list",
    {
      title: "列出系列下的章节",
      description: "章节元信息(不含正文),按 ordinal 排序。",
      inputSchema: { seriesSlug: slug },
    },
    async (args) =>
      read("notes_chapters_list", async () =>
        (await store.listChapters(args.seriesSlug)).map((c) => ({
          ...c,
          publishedAt: toIsoOrNull(c.publishedAt),
          updatedAt: toIso(c.updatedAt),
        })),
      ),
  );

  server.registerTool(
    "notes_chapter_get",
    {
      title: "读取一篇文章",
      description: "含正文 markdown。改文章前先读回来,避免整篇覆盖丢内容。",
      inputSchema: { seriesSlug: slug, slug },
    },
    async (args) =>
      read("notes_chapter_get", async () => {
        const row = await store.getChapter(args.seriesSlug, args.slug);
        if (!row) throw new NotFoundError(`章节 ${args.seriesSlug}/${args.slug} 不存在`);
        return { ...row, publishedAt: toIsoOrNull(row.publishedAt), updatedAt: toIso(row.updatedAt) };
      }),
  );

  server.registerTool(
    "notes_chapter_upsert",
    {
      title: "发布/更新一篇文章",
      description:
        "contentMd 必须是标准 markdown(GFM),server 只校验不改写。" +
        "正文里的配图用 /notes/<seriesSlug>/<文件名> 引用,文件先经 notes_asset_put 上传。" +
        "内容与库内完全一致时整行不动(不刷新 updatedAt,RSS 不会假装有更新)。",
      inputSchema: {
        seriesSlug: slug,
        slug,
        ordinal: z.number().int().min(0).max(9999),
        label: z.string().min(1).max(32).describe("章节表左列文本:README / 01 / 02 …"),
        pinned: z.boolean().default(false).describe("置顶行(README 总览),不计入章节数"),
        title: z.string().min(1).max(256),
        summary: z.string().max(512).default(""),
        contentMd: z.string().min(1).max(MAX_CONTENT_BYTES),
        sourceUrl: z.url().max(1024).nullable().default(null).describe("第三方文章的原文链接"),
        publishedAt: isoDate.nullable().default(null),
      },
    },
    async (args) =>
      write(ctx, "notes_chapter_upsert", `文章 ${args.seriesSlug}/${args.slug}`, async () => {
        const r = await store.upsertChapter(args);
        return {
          seriesSlug: args.seriesSlug,
          slug: args.slug,
          status: r.unchanged ? "unchanged" : r.created ? "created" : "updated",
          wordCount: r.wordCount,
          url: `/notes/${args.seriesSlug}/${args.slug}`,
        };
      }),
  );

  server.registerTool(
    "notes_chapter_delete",
    {
      title: "删除一篇文章",
      description: "不可恢复。",
      inputSchema: { seriesSlug: slug, slug },
    },
    async (args) =>
      write(ctx, "notes_chapter_delete", `删文章 ${args.seriesSlug}/${args.slug}`, async () => {
        await store.deleteChapter(args.seriesSlug, args.slug);
        return { seriesSlug: args.seriesSlug, slug: args.slug, status: "deleted" };
      }),
  );

  // ───────────────────── 附件 ─────────────────────

  server.registerTool(
    "notes_assets_list",
    {
      title: "列出系列附件",
      description: "附件元信息(含正文配图及 HTML / PPTX 文档,不含二进制);可按系列过滤。",
      inputSchema: { seriesSlug: slug.optional() },
    },
    async (args) =>
      read("notes_assets_list", async () =>
        (await store.listAssets(args.seriesSlug)).map((a) => ({
          ...a,
          url: `/notes/${a.seriesSlug}/${a.name}`,
          previewUrl: assetPreviewUrl(a.seriesSlug, a.name, a.contentType),
          updatedAt: toIso(a.updatedAt),
        })),
      ),
  );

  server.registerTool(
    "notes_asset_put",
    {
      title: "上传系列附件(配图 / HTML / PPTX)",
      description:
        "二进制以 base64 传入,存进 Postgres 并由 /notes/<seriesSlug>/<name> 提供 —— " +
        "镜像里不烧任何 notes 内容。允许 webp/png/jpeg/gif(≤4 MiB)、text/html(≤4 MiB)与 pptx(≤20 MiB);" +
        "**SVG 不接受**(同源存储型 XSS)。HTML/PPTX 支持在线预览(/notes/<seriesSlug>/files/<name> 或正文 ![标题](/notes/<seriesSlug>/<name>))。" +
        "同名重传即覆盖。",
      inputSchema: {
        seriesSlug: slug,
        name: z
          .string()
          .regex(ASSET_NAME_RE, "name 需为**全小写**、不含路径分隔符的文件名")
          .describe("形如 <内容哈希>.webp / demo.html / deck.pptx;直接进 URL,只收小写(线上按小写扩展名分流)"),
        title: z
          .string()
          .max(256)
          .default("")
          .describe("可选展示标题(HTML / PPTX 在系列附件列表与预览页显示;省略则显示文件名)"),
        contentType: z.enum(NOTES_ASSET_CONTENT_TYPES),
        dataBase64: z.string().min(1),
      },
    },
    async (args) =>
      write(ctx, "notes_asset_put", `附件 ${args.seriesSlug}/${args.name}`, async () => {
        const ext = args.name.split(".").pop()?.toLowerCase() ?? "";
        const allowedExts = NOTES_ASSET_TYPES[args.contentType];
        // 扩展名与 contentType 必须自洽:供图端点按库里的 content_type 出头,
        // 而浏览器与 Caddy/Next rewrite 按 URL 里的扩展名分流。两者不一致 = 无法加载。
        if (!allowedExts || !allowedExts.includes(ext)) {
          throw new ConflictError(
            `扩展名 .${ext} 与 contentType ${args.contentType} 不匹配(应为 ${(allowedExts ?? []).join("/")})`,
          );
        }
        const bytes = decodeBase64Strict(args.dataBase64);
        if (bytes.length === 0) throw new ConflictError("dataBase64 解出的内容为空");
        const maxBytes = maxAssetBytesFor(args.contentType);
        if (bytes.length > maxBytes) {
          throw new ConflictError(`附件超过 ${maxBytes} 字节上限(当前 ${bytes.length})`);
        }
        const check = validateNotesAssetBytes(args.contentType, bytes);
        if (!check.ok) {
          throw new ConflictError(check.reason);
        }
        return store.putAsset({
          seriesSlug: args.seriesSlug,
          name: args.name,
          title: args.title,
          contentType: args.contentType,
          bytes,
          previewUrl: assetPreviewUrl(args.seriesSlug, args.name, args.contentType),
        });
      }),
  );

  server.registerTool(
    "notes_asset_delete",
    {
      title: "删除系列附件",
      description: "删除配图或 HTML / PPTX 文件;不检查是否仍被正文引用,删错了会变破图或失效预览。",
      inputSchema: { seriesSlug: slug, name: z.string().regex(ASSET_NAME_RE, "name 需为全小写文件名") },
    },
    async (args) =>
      write(ctx, "notes_asset_delete", `删附件 ${args.seriesSlug}/${args.name}`, async () => {
        await store.deleteAsset(args.seriesSlug, args.name);
        return { seriesSlug: args.seriesSlug, name: args.name, status: "deleted" };
      }),
  );

  // ───────────────────── About ─────────────────────

  server.registerTool(
    "about_get",
    {
      title: "读取 About 页内容",
      description:
        "About 页(/about)的全部内容:双链、简介、「本站如何构建」条目、公开仓库卡、语言构成条。" +
        "改之前先读回来 —— about_set 虽是部分更新,但要覆盖某个数组字段时你需要看到它原本的样子。",
      inputSchema: {},
    },
    async () =>
      read("about_get", async () => {
        const a = await store.getAbout();
        return { ...a, updatedAt: toIsoOrNull(a.updatedAt) };
      }),
  );

  server.registerTool(
    "about_set",
    {
      title: "更新 About 页内容",
      description:
        "About 页(/about)展示的全部内容。**部分更新:省略的字段一律保留库内原值**;" +
        "清空是显式动作(传 \"\" 或 [])。改一句 intro 不必、也不该把仓库卡重报一遍。" +
        "写入后前端下次渲染即生效(About 页是 force-dynamic 的 Server Component)。",
      inputSchema: {
        // 【必须按 GitHub 的用户名字符集收紧】这个值会被拼进 https://github.com/<user>
        // 与 <user>.png 两个地址。放开任意字符的话,一个带 `?` 或 `/` 的值就能把
        // 头像与主页链接指到别处去 —— 前端只做 URL 拼接,它挡不住这件事。
        githubUser: z
          .string()
          .regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, "需为合法 GitHub 用户名")
          .or(z.literal(""))
          .optional()
          .describe("GitHub 用户名;头像取 https://github.com/<user>.png。空字符串 = 不渲染头部"),
        // 【必须限定 scheme】这个值直接进 <a href>。不校验的话
        // `javascript:…` / `data:…` 就是一个所有者自己种下的 XSS ——
        // React 转义属性值,但它不会替你判断协议。
        originUrl: z
          .string()
          .max(512)
          .refine(isHttpUrl, "需为带主机名的 http(s) 绝对地址,或空字符串")
          .optional()
          .describe("头部 GitHub 按钮旁的第二条外链;空字符串 = 不渲染那个按钮"),
        intro: z.string().max(1024).optional(),
        buildPoints: z.array(z.string().max(256)).max(32).optional().describe("「本站如何构建」逐条"),
        repos: z
          .array(
            z.object({
              // 同样会被拼进 https://github.com/<user>/<name>,按 GitHub 仓库名收紧
              name: z.string().regex(/^[A-Za-z0-9._-]{1,100}$/, "需为合法 GitHub 仓库名"),
              lang: z.string().max(32).default(""),
              dot: hexColor.describe("语言圆点色"),
              stars: z.number().int().min(0).max(1_000_000).default(0),
              desc: z.string().max(512).default(""),
              pushed: z.string().max(32).default("").describe("最近推送的展示文本,如 2026-08-27"),
            }),
          )
          .max(24)
          .optional()
          .describe("「公开仓库」卡片(画板 2e);链接由前端按 github.com/<user>/<name> 拼"),
        langBar: z
          .array(
            z.object({
              name: z.string().min(1).max(32),
              pct: z.number().min(0).max(100).describe("占比;各项之和不必恰好 100,按给定值渲染"),
              color: hexColor,
            }),
          )
          .max(12)
          .optional()
          .describe("底部语言构成条(画板 2e)"),
      },
    },
    async (args) =>
      write(ctx, "about_set", `About 内容(${Object.keys(args).join(",") || "无字段"})`, async () => {
        await store.setAbout(args);
        return { status: "saved", updated: Object.keys(args) };
      }),
  );

  // ───────────────────── 访问统计(R8)─────────────────────
  //
  // 数据来自 metrics 服务的 `POST /t` 打点(自托管、无第三方脚本、无 cookie)。
  // 画板 3c 的 Traffic 页已随 /admin 废弃,展示面就是下面这三个 tool。
  //
  // 三个 tool 共用两条口径,description 里逐个重申过 —— 它们是最容易被读错的地方:
  //   · visitorDays 是**各日 UV 之和**,不是去重人数(访客标识按天轮换,见
  //     apps/api/metrics/visitor.ts;这是隐私设计的直接后果,不是实现偷懒)
  //   · path 是**归一后**的站内路径,`/*` 是归一不出来的那些的常量桶

  server.registerTool(
    "traffic_overview",
    {
      title: "访问概览与按天趋势",
      description:
        `区间内的总 PV、各日 UV 之和,以及逐日趋势。日期按站点时区 ${SITE_TZ_LABEL}。` +
        "**visitorDays 不是去重人数**:访客标识按天轮换(隐私设计,跨天不可关联)," +
        "所以它是各日 UV 相加。单日的 uv 才是那天的去重访客数。" +
        "没有访问的日子不会出现在 daily 里。",
      inputSchema: { days: z.number().int().min(1).max(365).default(30).describe("含今天在内的天数") },
    },
    async (args) =>
      read("traffic_overview", async () => ({
        timezone: SITE_TZ_LABEL,
        ...(await store.trafficOverview(args.days)),
      })),
  );

  server.registerTool(
    "traffic_paths",
    {
      title: "访问的路径分布",
      description:
        "按站内路径聚合的 PV 与各日 UV 之和,PV 倒序。路径是**归一后**的值:" +
        "`/`、`/notes`、`/notes/<系列>`、`/notes/<系列>/<章节>`、`/about`," +
        "以及归一不出来的那些的常量桶 `/*`(不存在的 slug、扫描器乱打的地址都落在那里)。",
      inputSchema: {
        days: z.number().int().min(1).max(365).default(30),
        limit: z.number().int().min(1).max(200).default(20),
      },
    },
    async (args) => read("traffic_paths", () => store.trafficPaths(args.days, args.limit)),
  );

  server.registerTool(
    "traffic_agents",
    {
      title: "访问的客户端分布",
      description:
        "按 UA 摘要(`<浏览器族>/<平台族>`,如 Chrome/Windows)聚合。" +
        "**原始 User-Agent 从不落库**(它本身是高熵指纹),库里只有这个闭集摘要。",
      inputSchema: { days: z.number().int().min(1).max(365).default(30) },
    },
    async (args) => read("traffic_agents", () => store.trafficAgents(args.days)),
  );

  // ───────────────────── LLM provider ─────────────────────

  server.registerTool(
    "llm_providers_list",
    {
      title: "列出 LLM provider",
      description: "**key 只回掩码**(sk-…abcd),明文任何路径都拿不到。",
      inputSchema: {},
    },
    async () =>
      read("llm_providers_list", async () =>
        (await store.listProviders()).map((p) => ({ ...p, updatedAt: toIso(p.updatedAt) })),
      ),
  );

  server.registerTool(
    "llm_provider_upsert",
    {
      title: "配置 LLM provider",
      description:
        "provider 是 pi-ai 的 provider id(如 deepseek)。apiKey 加密入库,读回只给掩码。" +
        "**部分更新:省略的字段一律保留库内原值**(baseUrl / models 传 null 才是清空)——" +
        "只想改个 baseUrl 时不必、也不该重报 key 与限额。首次配置必须给出 apiKey 与 modelId。" +
        "baseUrl 用于海外中转端点。**任何配置改动都在下一轮生效**:已在内存里的会话会被" +
        "重建到新配置上(库内历史照常保留,访客无感);新会话直接用新配置。" +
        "唯一例外是新配置解析不出模型 —— 那时既有会话原地不动,只有新会话被拒。" +
        "第一个配好的 provider 自动成为默认。",
      inputSchema: {
        provider: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/, "provider 需为 pi-ai 的 provider id"),
        apiKey: z.string().min(8).max(512).optional().describe("明文;省略 = 保留库内既有 key"),
        baseUrl: z.url().max(512).nullable().optional().describe("中转端点;null = 清空回 provider 默认"),
        modelId: z.string().min(1).max(128).optional(),
        models: z
          .array(z.record(z.string(), z.unknown()))
          .max(64)
          .nullable()
          .optional()
          .describe("自定义模型目录,形状同 pi 的 ProviderConfigInput['models'];内置 provider 不必给"),
        makeDefault: z.boolean().default(false),
        dailyTokenLimit: z.number().int().min(0).optional().describe("R7 消费;0 = 不限"),
        dailyCostLimitCents: z.number().int().min(0).optional().describe("R7 消费;0 = 不限"),
        maxTurnsPerSession: z.number().int().min(0).optional().describe("R7 消费;0 = 不限"),
      },
    },
    async (args) =>
      // summary 里绝不能带 apiKey:审计表也是「读接口」的一种
      write(ctx, "llm_provider_upsert", `provider ${args.provider} model=${args.modelId ?? "(不变)"}`, async () => {
        const r = await store.upsertProvider(args, configEncryptionKey());
        return {
          provider: args.provider,
          status: r.created ? "created" : "updated",
          apiKeyHint: r.apiKeyHint,
          isDefault: r.isDefault,
        };
      }),
  );

  server.registerTool(
    "llm_set_default",
    {
      title: "切换默认 LLM provider",
      description: "默认 provider 的 provider+modelId 就是新会话实际使用的模型。",
      inputSchema: { provider: z.string().min(1).max(64) },
    },
    async (args) =>
      write(ctx, "llm_set_default", `默认 provider → ${args.provider}`, async () => {
        await store.setDefaultProvider(args.provider);
        return { provider: args.provider, status: "default" };
      }),
  );

  server.registerTool(
    "llm_provider_delete",
    {
      title: "删除 LLM provider",
      description: "删掉默认 provider 后站点没有可用模型,/agent/ask 会明确拒绝,直到配置新的。",
      inputSchema: { provider: z.string().min(1).max(64) },
    },
    async (args) =>
      write(ctx, "llm_provider_delete", `删 provider ${args.provider}`, async () => {
        const r = await store.deleteProvider(args.provider);
        return {
          provider: args.provider,
          status: "deleted",
          warning: r.defaultRemains ? undefined : "已无默认 provider,agent 对话将被拒绝",
        };
      }),
  );

  // ───────────────────── websearch provider(R-WEBSEARCH)─────────────────────
  //
  // 与 LLM provider 那组同构。**多出来的那件事是域白名单**:baseUrl 在这里就要过
  // `checkBaseUrl`,拒得早、错得明白;agent 侧每次外呼前还会再校验一次
  // (库里可能躺着白名单收紧之前写下的行)—— 两处不是重复,见
  // `shared/websearch-hosts.ts` 的注释。

  server.registerTool(
    "websearch_providers_list",
    {
      title: "列出联网搜索 provider",
      description:
        "`web_search` 工具打的搜索网关配置。**key 只回掩码**(sk-…abcd),明文任何路径都拿不到。",
      inputSchema: {},
    },
    async () =>
      read("websearch_providers_list", async () => ({
        allowedHosts: allowedHosts(),
        providers: (await store.listWebSearchProviders()).map((p) => ({
          ...p,
          updatedAt: toIso(p.updatedAt),
        })),
      })),
  );

  server.registerTool(
    "websearch_provider_upsert",
    {
      title: "配置联网搜索 provider",
      description:
        "配置 `web_search` 工具打的搜索网关端点。**线协议由 toolType 唯一决定**:" +
        "`web_search` / `web_search_YYYY_MM_DD` = OpenAI 系 Responses API 的内置搜索(DeepSeek 与自建 AI 网关是同一套协议," +
        "差异只有 baseUrl / modelId / toolType 三个字段);`google_search` = Gemini 原生 Google Search grounding," +
        "走 `/v1/chat/completions` + `tools:[{google_search:{}}]`(R-GSEARCH;网关上 owned_by=antigravity 的 gemini-* 模型," +
        "modelId 如 gemini-3.8-flash-high / gemini-pro-agent)。apiKey 加密入库,读回只给掩码。" +
        "**baseUrl 的 host 必须在目标域白名单内**(见 websearch_providers_list 的 allowedHosts)," +
        "且必须是 https、不带 query/fragment、不内嵌凭据 —— 白名单在代码里,改它要发版。" +
        "**部分更新:省略的字段一律保留库内原值**;首次配置必须给出 apiKey、baseUrl 与 modelId。" +
        "第一个配好的 provider 自动成为默认。改动在下一轮生效(会话按配置指纹重建)。" +
        "**注意**:配好之后还要 `tool_config_set{name:'web_search', enabled:true}` 才会真正注册 —— " +
        "种子行默认是关的。",
      inputSchema: {
        provider: z
          .string()
          .regex(/^[a-z0-9][a-z0-9._-]{0,63}$/, "provider 是自取的标签,如 deepseek / cliproxy-dmit"),
        apiKey: z.string().min(8).max(512).optional().describe("明文;省略 = 保留库内既有 key"),
        // 【必须是 superRefine,不能是 `.refine(check, (v) => ({message}))`】
        // 那个「函数形式的 params」是 zod 3 的写法,zod 4.5 **静默忽略**它:
        // 不报错、不抛,只是把错误消息退回成一句 "Invalid input"(实测)。
        // 而这里的消息正是这个工具最有用的产出 —— 所有者要靠它知道
        // 「是 host 不在白名单、是没写 https、还是带了 query」。
        baseUrl: z
          .string()
          .max(512)
          .superRefine((v, ctx) => {
            const r = checkBaseUrl(v);
            if (!r.ok) ctx.addIssue({ code: "custom", message: `baseUrl 不可用:${r.reason}` });
          })
          .optional()
          .describe("如 https://api.deepseek.com;host 必须在白名单内(见 websearch_providers_list)"),
        modelId: z.string().min(1).max(128).optional().describe("如 deepseek-v4-flash"),
        // 闭集与迁移 015 的 CHECK 一字不差(mcp.test.ts 两边都测)
        toolType: z
          .string()
          .regex(
            /^(web_search(_[0-9]{4}_[0-9]{2}_[0-9]{2})?|google_search)$/,
            "只接受 web_search、web_search_YYYY_MM_DD 或 google_search",
          )
          .optional()
          .describe(
            "web_search(默认)/ web_search_YYYY_MM_DD = Responses API 内置搜索(DeepSeek 另接受 web_search_2025_08_26);" +
              "google_search = Gemini 原生 grounding,走 chat/completions(R-GSEARCH)",
          ),
        totalTimeoutMs: z.number().int().min(10_000).max(300_000).optional().describe("总时长硬上限,默认 180000"),
        idleTimeoutMs: z.number().int().min(5_000).max(120_000).optional().describe("空闲超时,默认 45000;不得大于 totalTimeoutMs"),
        dailySearchLimit: z.number().int().min(0).optional().describe("每日搜索次数上限;0 = 不限"),
        makeDefault: z.boolean().default(false),
      },
    },
    async (args) =>
      // summary 里绝不能带 apiKey:审计表也是「读接口」的一种
      write(
        ctx,
        "websearch_provider_upsert",
        `websearch provider ${args.provider} model=${args.modelId ?? "(不变)"}`,
        async () => {
          const r = await store.upsertWebSearchProvider(args, configEncryptionKey());
          return {
            provider: args.provider,
            status: r.created ? "created" : "updated",
            apiKeyHint: r.apiKeyHint,
            isDefault: r.isDefault,
          };
        },
      ),
  );

  server.registerTool(
    "websearch_set_default",
    {
      title: "切换默认联网搜索 provider",
      description: "默认 provider 就是 `web_search` 工具实际打的端点。",
      inputSchema: { provider: z.string().min(1).max(64) },
    },
    async (args) =>
      write(ctx, "websearch_set_default", `默认 websearch provider → ${args.provider}`, async () => {
        await store.setDefaultWebSearchProvider(args.provider);
        return { provider: args.provider, status: "default" };
      }),
  );

  server.registerTool(
    "websearch_provider_delete",
    {
      title: "删除联网搜索 provider",
      description:
        "删掉默认的那个之后,`web_search` 工具**下一轮起不再注册**(站点其余部分不受影响);" +
        "`tool_config` 里的开关不会被动,配上新 provider 就会自动回来。",
      inputSchema: { provider: z.string().min(1).max(64) },
    },
    async (args) =>
      write(ctx, "websearch_provider_delete", `删 websearch provider ${args.provider}`, async () => {
        const r = await store.deleteWebSearchProvider(args.provider);
        return {
          provider: args.provider,
          status: "deleted",
          warning: r.defaultRemains ? undefined : "已无默认 websearch provider,web_search 工具将不再注册",
        };
      }),
  );

  // ───────────────────── imagegen provider(R-IMAGEGEN)─────────────────────
  //
  // 与 websearch provider 那组同构,白名单换成生图那份(`shared/imagegen-hosts.ts`,与搜索的
  // 清单刻意分开)。多出来的两个字段:协议形态 apiStyle(images / chat)与尺寸 imageSize。

  server.registerTool(
    "imagegen_providers_list",
    {
      title: "列出生图 provider",
      description:
        "`generate_image` 工具打的生图网关配置。**key 只回掩码**(sk-…abcd),明文任何路径都拿不到。",
      inputSchema: {},
    },
    async () =>
      read("imagegen_providers_list", async () => ({
        allowedHosts: allowedImageHosts(),
        providers: (await store.listImageGenProviders()).map((p) => ({
          ...p,
          updatedAt: toIso(p.updatedAt),
        })),
      })),
  );

  server.registerTool(
    "imagegen_provider_upsert",
    {
      title: "配置生图 provider",
      description:
        "配置 `generate_image` 工具打的生图端点。apiStyle 决定协议形态:`images` = OpenAI 图片接口" +
        "(POST {baseUrl}/v1/images/generations,如 gpt-image-2);`chat` = 对话式生图" +
        "(POST {baseUrl}/v1/chat/completions,图在 message.images 的 data URL 里,如 gemini-*-image 经兼容网关)。" +
        "apiKey 加密入库,读回只给掩码。**baseUrl 的 host 必须在生图白名单内**(见 imagegen_providers_list 的 allowedHosts," +
        "与搜索白名单是两份),且必须是 https、不带 query/fragment、不内嵌凭据。" +
        "imageSize 只对 images 形态生效(如 1024x1024 / 1536x1024;省略或 auto = 用上游默认);访客控不到尺寸,一次一张。" +
        "**部分更新:省略的字段一律保留库内原值**;首次配置必须给出 apiKey、baseUrl 与 modelId。" +
        "第一个配好的 provider 自动成为默认。改动在下一轮生效(会话按配置指纹重建)。" +
        "**注意**:配好之后还要 `tool_config_set{name:'generate_image', enabled:true}` 才会真正注册 —— 种子行默认是关的。",
      inputSchema: {
        provider: z
          .string()
          .regex(/^[a-z0-9][a-z0-9._-]{0,63}$/, "provider 是自取的标签,如 cliproxy-dmit / openai"),
        apiKey: z.string().min(8).max(512).optional().describe("明文;省略 = 保留库内既有 key"),
        // superRefine 而不是 refine 的函数形式 params:zod 4 静默忽略后者(见 websearch_provider_upsert)
        baseUrl: z
          .string()
          .max(512)
          .superRefine((v, ctx) => {
            const r = checkImageBaseUrl(v);
            if (!r.ok) ctx.addIssue({ code: "custom", message: `baseUrl 不可用:${r.reason}` });
          })
          .optional()
          .describe("如 https://api.openai.com/v1;host 必须在生图白名单内(见 imagegen_providers_list)"),
        modelId: z.string().min(1).max(128).optional().describe("如 gpt-image-2 / gemini-3.1-flash-image"),
        apiStyle: z
          .enum(["images", "chat"])
          .optional()
          .describe("协议形态,默认 images;gemini 系经 OpenAI 兼容网关用 chat"),
        imageSize: z
          .string()
          .regex(/^(auto|[0-9]{3,4}x[0-9]{3,4})$/, "imageSize 需形如 1024x1024,或 auto")
          .nullable()
          .optional()
          .describe("images 形态的 size 字段;null / auto = 不发,用上游默认;chat 形态忽略"),
        totalTimeoutMs: z.number().int().min(10_000).max(300_000).optional().describe("总时长硬上限,默认 180000"),
        idleTimeoutMs: z
          .number()
          .int()
          .min(5_000)
          .max(120_000)
          .optional()
          .describe("空闲超时(响应头到达后才计),默认 30000;不得大于 totalTimeoutMs"),
        dailyImageLimit: z.number().int().min(0).optional().describe("每日生图张数上限;0 = 不限"),
        makeDefault: z.boolean().default(false),
      },
    },
    async (args) =>
      // summary 里绝不能带 apiKey:审计表也是「读接口」的一种
      write(
        ctx,
        "imagegen_provider_upsert",
        `imagegen provider ${args.provider} model=${args.modelId ?? "(不变)"}`,
        async () => {
          const r = await store.upsertImageGenProvider(args, configEncryptionKey());
          return {
            provider: args.provider,
            status: r.created ? "created" : "updated",
            apiKeyHint: r.apiKeyHint,
            isDefault: r.isDefault,
          };
        },
      ),
  );

  server.registerTool(
    "imagegen_set_default",
    {
      title: "切换默认生图 provider",
      description: "默认 provider 就是 `generate_image` 工具实际打的端点。",
      inputSchema: { provider: z.string().min(1).max(64) },
    },
    async (args) =>
      write(ctx, "imagegen_set_default", `默认 imagegen provider → ${args.provider}`, async () => {
        await store.setDefaultImageGenProvider(args.provider);
        return { provider: args.provider, status: "default" };
      }),
  );

  server.registerTool(
    "imagegen_provider_delete",
    {
      title: "删除生图 provider",
      description:
        "删掉默认的那个之后,`generate_image` 工具**下一轮起不再注册**(站点其余部分与已生成的图片不受影响);" +
        "`tool_config` 里的开关不会被动,配上新 provider 就会自动回来。",
      inputSchema: { provider: z.string().min(1).max(64) },
    },
    async (args) =>
      write(ctx, "imagegen_provider_delete", `删 imagegen provider ${args.provider}`, async () => {
        const r = await store.deleteImageGenProvider(args.provider);
        return {
          provider: args.provider,
          status: "deleted",
          warning: r.defaultRemains ? undefined : "已无默认 imagegen provider,generate_image 工具将不再注册",
        };
      }),
  );

  // ───────────────────── 工具启停 ─────────────────────

  server.registerTool(
    "tool_config_list",
    {
      title: "列出 agent 业务工具的启停状态",
      description: "pi agent 注册哪些业务工具由这张表决定(docs/security.md §1 第 1 层)。",
      inputSchema: {},
    },
    async () =>
      read("tool_config_list", async () =>
        (await store.listToolConfig()).map((t) => ({ ...t, updatedAt: toIso(t.updatedAt) })),
      ),
  );

  server.registerTool(
    "tool_config_set",
    {
      title: "启停 agent 业务工具",
      description:
        "dangerous=true 的工具是**双闸**的一闸:这里置 true 之后,还需要服务器 env " +
        "XRAY_UNLOCK_DANGEROUS_TOOLS=1 才会被真正注册。bash/write/任意代码执行类工具永久禁止(规则 9)。",
      inputSchema: {
        name: z.string().regex(/^[a-z0-9][a-z0-9_]{0,63}$/, "工具名需为 snake_case"),
        enabled: z.boolean(),
        dangerous: z.boolean().optional(),
        note: z.string().max(256).optional(),
      },
    },
    async (args) =>
      write(ctx, "tool_config_set", `工具 ${args.name} enabled=${args.enabled}`, async () => {
        const r = await store.setToolConfig(args);
        return { name: args.name, enabled: args.enabled, status: r.created ? "created" : "updated" };
      }),
  );

  // ───────────────────── 顶部导航 tab 的呈现(R-TABS)─────────────────────
  //
  // 【边界:只管呈现,不停后端】隐藏一个 tab = 导航条不渲染它 + web 侧它的页面不可达。
  // `/agent/*`、`/trace/*`、`/notes/*`、`/rss.xml` 照常服务(所有者裁定 2026-09-03)。
  // 两个 tool 的 description 都重申了这一条 —— 它是最容易被读成「关掉整个功能」的地方。

  server.registerTool(
    "site_tabs_list",
    {
      title: "列出顶部导航各 tab 的呈现状态",
      description:
        "站点顶部五格(Runtime / Notes / Skills / Source / About)现在分别露不露。" +
        "updatedAt 为 null = 这个 tab 从没被配置过(此时按可见处理)。" +
        "**这只是呈现开关**:隐藏的 tab 只是导航条上没有、页面在站点上打不开," +
        "后端 API(/agent/*、/trace/*、/notes/*、/rss.xml)一律照常服务。",
      inputSchema: {},
    },
    async () =>
      read("site_tabs_list", async () =>
        (await store.listSiteTabs()).map((t) => ({ ...t, updatedAt: toIsoOrNull(t.updatedAt) })),
      ),
  );

  server.registerTool(
    "site_tab_set",
    {
      title: "显示 / 隐藏一个顶部导航 tab",
      description:
        "改完**下次渲染即生效**,不需要发版或重启(站点各页都是 force-dynamic 的 Server Component)。\n" +
        "隐藏 `runtime` 时,站点根路径 `/` 会 307 到第一个仍可见的 tab —— 首页不会变成 404。\n" +
        "**不许关掉最后一个可见的 tab**(会拒绝):全关之后站点上不剩任何入口。\n" +
        "**这只是呈现开关,不是停机开关**:被隐藏的 tab 其后端端点仍在服务," +
        "想让 agent 真的停下来,用 `tool_config_set` 关工具、或删掉默认 LLM provider。",
      inputSchema: {
        // 【必须是 enum,不能是自由字符串】取值是一个闭集(shared/site-tabs.ts),
        // 而 enum 会随 tools/list 一起下发给客户端 —— 管理端因此不必猜键名。
        // store 层另有一道同样的判断:绕过 tool 直接调 store 也进不了未知的 key。
        key: z
          .enum(SITE_TAB_KEYS)
          .describe("runtime = 首页的 Runtime 工作台 / notes = 研习库 / skills = 技能库 / source = 站点源码 / about = About 页"),
        visible: z.boolean().describe("false = 导航条上不出现,且该 tab 的页面在站点上不可达"),
      },
    },
    async (args) =>
      write(ctx, "site_tab_set", `tab ${args.key} visible=${args.visible}`, async () => {
        const r = await store.setSiteTab(args);
        return {
          key: args.key,
          visible: args.visible,
          status: r.created ? "created" : "updated",
          visibleTabs: r.visibleKeys,
        };
      }),
  );

  // ───────────────────── Skills 技能库(R-SKILLS)─────────────────────
  //
  // 与 notes 那组同构:分类三个 + skill 五个。**整包发布**:`skills_upsert` 收全部文件,
  // 校验(shared/skill-pack.ts)不过则一个文件都不入库;zip 在这里打好存库,读面只吐字节。
  // 文件一律当文本收、当文本存(只收 UTF-8、无 NUL,kind 由扩展名派生且是闭集,
  // 二进制 / svg / html 进不来)—— docs/security.md §4 R-SKILLS 补记。

  const skillName = z.string().regex(SKILL_NAME_RE, "name 需匹配 ^[a-z0-9][a-z0-9-]{0,63}$");

  server.registerTool(
    "skills_categories_list",
    {
      title: "列出 Skills 分类",
      description: "Skills 按用途分类(开发框架 / 工作流 / 审查与质量 / 写作与内容)及各自的 skill 数。",
      inputSchema: {},
    },
    async () => read("skills_categories_list", () => store.listSkillCategories()),
  );

  server.registerTool(
    "skills_category_upsert",
    {
      title: "新建/更新 Skills 分类",
      description: "按 slug 建或改一个分类。dot 是分类圆点色(design token 的 #RRGGBB)。",
      inputSchema: {
        slug,
        name: z.string().min(1).max(64),
        dot: hexColor,
        sortOrder: z.number().int().min(0).max(9999).default(0),
      },
    },
    async (args) =>
      write(ctx, "skills_category_upsert", `skills 分类 ${args.slug}`, async () => {
        await store.upsertSkillCategory(args);
        return { slug: args.slug, status: "saved" };
      }),
  );

  server.registerTool(
    "skills_category_delete",
    {
      title: "删除 Skills 分类",
      description: "分类下还有 skill 时拒绝删除。",
      inputSchema: { slug },
    },
    async (args) =>
      write(ctx, "skills_category_delete", `删 skills 分类 ${args.slug}`, async () => {
        await store.deleteSkillCategory(args.slug);
        return { slug: args.slug, status: "deleted" };
      }),
  );

  server.registerTool(
    "skills_list",
    {
      title: "列出 skill",
      description: "skill 元信息(不含文件),可按分类过滤。",
      inputSchema: { categorySlug: slug.optional() },
    },
    async (args) =>
      read("skills_list", async () =>
        (await store.listSkills(args.categorySlug)).map((s) => ({
          ...s,
          url: `/skills/${s.name}`,
          updatedAt: toIso(s.updatedAt),
        })),
      ),
  );

  server.registerTool(
    "skills_get",
    {
      title: "读取一个 skill",
      description:
        "元信息 + 文件清单(路径 / 种类 / 大小 / 行数,**不含内容**——整包最多 512 KB,回全文会灌满上下文)。" +
        "要看某个文件的原文用 skills_file_get。",
      inputSchema: { name: skillName },
    },
    async (args) =>
      read("skills_get", async () => {
        const row = await store.getSkill(args.name);
        if (!row) throw new NotFoundError(`skill ${args.name} 不存在`);
        return { ...row, url: `/skills/${row.name}`, zipUrl: `/skills/${row.name}.zip`, updatedAt: toIso(row.updatedAt) };
      }),
  );

  server.registerTool(
    "skills_file_get",
    {
      title: "读取 skill 里的一个文件",
      description: "返回该文件的原文。改文件前先读回来:skills_upsert 是整包替换,少报一个文件就是删掉它。",
      inputSchema: { name: skillName, path: z.string().min(1).max(MAX_SKILL_PATH_LENGTH) },
    },
    async (args) =>
      read("skills_file_get", async () => {
        const row = await store.getSkillFile(args.name, args.path);
        if (!row) throw new NotFoundError(`skill ${args.name} 里没有 ${args.path}`);
        return row;
      }),
  );

  server.registerTool(
    "skills_upsert",
    {
      title: "发布/更新一个 skill(整包)",
      description:
        "把一个 skill 目录整包发布到技能库(/skills/<name>)。**files 是整包替换**:每次都要带全部文件," +
        "库内多出来的文件会被删掉;改一个文件前先用 skills_file_get 读回其余文件。\n" +
        `只收文本文件(UTF-8、无 NUL),种类由扩展名派生且是闭集:${SKILL_FILE_KINDS.join(" / ")}` +
        "(.md .py .sh .ts .js .json .yaml .toml .txt 及 LICENSE / README 这类无扩展名的常见文本文件);" +
        "二进制、svg、html 一律拒绝。path 相对、无 ..、不以 / 开头、每段只用 [A-Za-z0-9._-]、至多 4 段。" +
        `上限 ${MAX_SKILL_FILES} 个文件、单文件 ${MAX_SKILL_FILE_BYTES} 字节、整包 512 KB。\n` +
        "根目录必须有 SKILL.md,且其 frontmatter 的 name 等于 skill 名。" +
        "repo 是 owner/repo(必填,安装命令 `npx skills add <repo> --skill <name>` 由它派生);" +
        "repoUrl 是 GitHub 目录外链(可省略:省略时页面不渲染 GitHub 按钮与出处链接);LICENSE 文件不强制。" +
        "内容与库内完全一致时整行不动(status: unchanged,updatedAt 不刷新);任何一个文件不合规则整包不入库。",
      inputSchema: {
        name: skillName,
        categorySlug: slug,
        summary: z.string().max(512).default("").describe("卡片上的一句话中文描述"),
        sourceType: z.enum(["own", "curated"]).describe("own = 自研;curated = 精选第三方"),
        repo: z
          .string()
          .regex(SKILL_REPO_RE, "repo 需为 owner/repo(GitHub 用户名 / 仓库名字符集)")
          .describe("如 ClickPM/agent-skills;安装命令由它派生"),
        // 【必须限定 scheme】这个值直接进 <a href>;与 about_set 的 originUrl 同一口径
        repoUrl: z
          .string()
          .max(512)
          .refine((v) => v !== "" && isHttpUrl(v), "需为带主机名的 http(s) 绝对地址")
          .optional()
          .describe("GitHub 目录外链;省略 = 不渲染外链"),
        version: z.string().max(32).optional().describe("版本展示文本,如 1.2(页面显示 v1.2);省略 = 不显示"),
        sortOrder: z.number().int().min(0).max(9999).default(0),
        files: z
          .array(
            z.object({
              path: z.string().min(1).max(MAX_SKILL_PATH_LENGTH).describe("目录内相对路径,如 scripts/review.py"),
              // 字符数上限只是粗闸(1 字符可占 4 字节);字节数在 validateSkillPack 里精确判
              content: z.string().max(MAX_SKILL_FILE_BYTES).describe("原文,UTF-8 文本"),
            }),
          )
          .min(1)
          .max(MAX_SKILL_FILES)
          .describe("整包文件;必须含根目录的 SKILL.md"),
      },
    },
    async (args) =>
      write(ctx, "skills_upsert", `skill ${args.name}(${args.files.length} 个文件)`, async () => {
        const r = await store.upsertSkill({
          name: args.name,
          categorySlug: args.categorySlug,
          summary: args.summary,
          sourceType: args.sourceType,
          repo: args.repo,
          repoUrl: args.repoUrl ?? null,
          version: args.version ?? null,
          sortOrder: args.sortOrder,
          files: args.files,
        });
        return {
          name: args.name,
          status: r.unchanged ? "unchanged" : r.created ? "created" : "updated",
          fileCount: r.fileCount,
          totalBytes: r.totalBytes,
          zipSize: r.zipSize,
          url: `/skills/${args.name}`,
          zipUrl: `/skills/${args.name}.zip`,
        };
      }),
  );

  server.registerTool(
    "skills_delete",
    {
      title: "删除一个 skill",
      description: "连同全部文件一起删除,不可恢复。只是临时下架整个 tab 的话用 site_tab_set。",
      inputSchema: { name: skillName },
    },
    async (args) =>
      write(ctx, "skills_delete", `删 skill ${args.name}`, async () => {
        await store.deleteSkill(args.name);
        return { name: args.name, status: "deleted" };
      }),
  );

  // ───────────────────── agent 使用 skills(R-SKILLS-2)─────────────────────
  //
  // 四个工具:skills_agent_set / skills_agent_status / sandbox_config_get / sandbox_config_set。
  // 可用集合在代码里(shared/skills.generated.ts),这里只能在集合之内开关;库内展示副本必须与代码副本
  // 逐文件 sha256 一致才会被注入 —— skills_agent_status 就是给所有者看的那面镜子。
  // 打开顺序(任务卡「运维」段):发版 → 生产冒烟 → tool_config_set skill_load → skills_agent_set 逐个
  // → 服务器 .env 加 XRAY_UNLOCK_DANGEROUS_TOOLS=1 并重建 api → tool_config_set skill_run。

  const codeSkillNames = AGENT_SKILLS.map((s) => s.name);

  server.registerTool(
    "skills_agent_set",
    {
      title: "打开 / 关闭一个 skill 对 agent 的可用性",
      description:
        `只能在代码清单之内开关(当前清单:${codeSkillNames.join(" / ")});库里得先有它的展示副本(skills_upsert),` +
        "且展示副本必须与代码副本逐文件一致(skills_agent_status 报 ok)才会真的被注入。" +
        "默认全关(所有者裁定:首批只展示、不注入)。注入型 skill 至少要 tool_config_set skill_load 打开;" +
        "可运行型另需 skill_run 打开 + 服务器 env XRAY_UNLOCK_DANGEROUS_TOOLS=1。改动对**新会话**生效(指纹变化 → 会话下一轮重建)。",
      inputSchema: { name: skillName, enabled: z.boolean() },
    },
    async (args) =>
      write(ctx, "skills_agent_set", `skill ${args.name} agent_enabled=${args.enabled}`, async () => {
        if (!codeSkillNames.includes(args.name)) {
          throw new ConflictError(`skill ${args.name} 不在代码清单里(只能开关:${codeSkillNames.join(" / ")});改可用集合要发版`);
        }
        await store.setSkillAgentEnabled(args.name, args.enabled);
        return { name: args.name, agentEnabled: args.enabled, status: "saved" };
      }),
  );

  server.registerTool(
    "skills_agent_status",
    {
      title: "agent 可用 skills 的状态",
      description:
        "代码清单里的每个 skill 在库里的状态:有没有上传展示副本(inLibrary)、开没开(agentEnabled)、" +
        "展示副本与代码副本是否逐文件一致(consistency: ok / drift / missing,drift 时列出 missing / extra / changed 的路径)、" +
        "以及综合之后会不会被注入(available = inLibrary ∧ agentEnabled ∧ ok)。另回两个工具闸的开关(tool_config)。" +
        "drift 的修法:用 skills_upsert 重新上传与代码副本相同的文件(代码副本在仓库 runner/skills/<name>/)。",
      inputSchema: {},
    },
    async () =>
      read("skills_agent_status", async () => {
        const rows = await store.skillAgentRows(codeSkillNames);
        const gates = await store.listToolConfig();
        const gate = (name: string) => gates.find((g) => g.name === name)?.enabled ?? false;
        return {
          gates: { skill_load: gate("skill_load"), skill_run: gate("skill_run") },
          skills: AGENT_SKILLS.map((s) => {
            const row = rows.find((r) => r.name === s.name);
            const drift = row ? compareSkillFiles(s.files, row.files) : null;
            const consistency = !row ? "missing" : drift!.status;
            return {
              name: s.name,
              network: s.network,
              scripts: s.scripts.map((x) => x.file),
              inLibrary: !!row,
              agentEnabled: row?.agentEnabled ?? false,
              consistency,
              ...(drift && drift.status === "drift" && { drift: { missing: drift.missing, extra: drift.extra, changed: drift.changed } }),
              available: !!row && row.agentEnabled && consistency === "ok",
            };
          }),
        };
      }),
  );

  server.registerTool(
    "sandbox_config_get",
    {
      title: "沙箱执行组的两个上限",
      description: "dailyRunLimit(每日 skill_run 次数,0 = 不限)与 totalTimeoutMs(单次运行总时长,含排队;5000–120000)。",
      inputSchema: {},
    },
    async () =>
      read("sandbox_config_get", async () => {
        const row = await store.getSandboxConfig();
        if (!row) throw new NotFoundError("sandbox_config 单行不存在(迁移 013 没跑?)");
        return { ...row, updatedAt: toIso(row.updatedAt) };
      }),
  );

  server.registerTool(
    "sandbox_config_set",
    {
      title: "改沙箱执行组的上限(部分更新)",
      description:
        "省略的字段保留原值。totalTimeoutMs 上下界由库的 CHECK 强制(5000–120000);执行容器侧另有 rlimit,这里改不到。" +
        "改动对**新会话**生效(指纹变化 → 会话下一轮重建)。",
      inputSchema: {
        dailyRunLimit: z.number().int().min(0).max(1_000_000).optional().describe("0 = 不限"),
        totalTimeoutMs: z.number().int().min(5000).max(120000).optional(),
      },
    },
    async (args) =>
      write(ctx, "sandbox_config_set", `sandbox_config ${JSON.stringify(args)}`, async () => {
        const row = await store.setSandboxConfig(args);
        return { ...row, updatedAt: toIso(row.updatedAt), status: "saved" };
      }),
  );

  // ───────────────────── Source 源码快照(R-SOURCE)─────────────────────
  //
  // 五个工具,三段式发布:begin(带 manifest,增量)→ put(分批)→ commit(单事务翻 current)+ list / delete。
  // 调用方是 tools/source-publish/publish.mjs(随 dev.ps1 ship 自动跑),不是人手 —— 但 description 仍按
  // 「所有者在 MCP 客户端里读得懂」写,出问题时要能看出卡在哪一段。
  // 只收文本、kind 闭集、路径规则、单文件 256 KB(所有者裁定 3)在 shared/source-pack.ts;快照只来自 git 树
  // 由脚本保证(docs/security.md §4 R-SOURCE 补记)。

  const sourceSha = z.string().regex(SOURCE_SHA_RE, "sha 需为 40 位小写十六进制 git SHA").describe("40 位 git SHA(全长)");

  server.registerTool(
    "source_snapshot_begin",
    {
      title: "开始发布一份源码快照(带 manifest)",
      description:
        "按 40 位 git SHA 建(或重建)一份 staging 快照,files 是整份 manifest(每个文件的 path / sha256 / bytes / lines,不含内容)。" +
        "服务端把 current 快照里 (path, sha256) 相同的文件内容直接复制过来,只回「还缺哪些」(missing),脚本再用 source_files_put 分批补。" +
        "同一个 sha 重 begin = 清掉上次的 staging 重来;sha 已经是 current 时什么都不动(alreadyCurrent)。" +
        `只收文本文件,种类由扩展名 / 文件名派生且是闭集:${SOURCE_FILE_KINDS.join(" / ")};` +
        "path 相对、无 ..、不以 / 开头、每段只用 [A-Za-z0-9._()[]-]、至多 12 段。" +
        `上限 ${MAX_SOURCE_FILES} 个文件、单文件 ${MAX_SOURCE_FILE_BYTES} 字节。` +
        "正常情况下由 dev.ps1 ship 自动调用,不必手工发。",
      inputSchema: {
        sha: sourceSha,
        files: z
          .array(
            z.object({
              path: z.string().min(1).max(MAX_SOURCE_PATH_LENGTH).describe("仓库根相对路径,如 apps/api/agent/tools.ts"),
              sha256: z.string().regex(SOURCE_SHA256_RE, "sha256 需为 64 位十六进制").describe("内容(UTF-8 字节)的 sha256"),
              bytes: z.number().int().min(0).max(MAX_SOURCE_FILE_BYTES),
              lines: z.number().int().min(0),
            }),
          )
          .min(1)
          .max(MAX_SOURCE_FILES)
          .describe("整份 manifest;commit 前每一项都必须有内容"),
      },
    },
    async (args) =>
      write(ctx, "source_snapshot_begin", `源码快照 ${args.sha.slice(0, 7)} begin(${args.files.length} 个文件)`, async () => {
        const r = await sourceStore.beginSnapshot(args.sha, args.files);
        return { ...r, status: r.alreadyCurrent ? "already_current" : "staging" };
      }),
  );

  server.registerTool(
    "source_files_put",
    {
      title: "补一批源码文件的内容",
      description:
        "给 staging 快照补内容,只收 begin 时 manifest 里声明过的 path;服务端现算 sha256 必须等于 manifest 声明值,否则整批拒。" +
        `一批最多 ${MAX_SOURCE_BATCH_FILES} 个文件 / ${MAX_SOURCE_BATCH_BYTES} 字节;同一文件重传(哈希相同)是幂等的。` +
        "返回本批之后还缺内容的文件数 pending,为 0 时才能 commit。",
      inputSchema: {
        sha: sourceSha,
        files: z
          .array(
            z.object({
              path: z.string().min(1).max(MAX_SOURCE_PATH_LENGTH),
              // 字符数上限只是粗闸(1 字符可占 4 字节);字节数在 checkSourceContent 里精确判
              content: z.string().max(MAX_SOURCE_FILE_BYTES).describe("原文,UTF-8 文本"),
            }),
          )
          .min(1)
          .max(MAX_SOURCE_BATCH_FILES),
      },
    },
    async (args) =>
      write(ctx, "source_files_put", `源码快照 ${args.sha.slice(0, 7)} put ${args.files.length} 个文件`, async () =>
        sourceStore.putFiles(args.sha, args.files),
      ),
  );

  server.registerTool(
    "source_snapshot_commit",
    {
      title: "把 staging 快照翻成 current",
      description:
        "一个事务:核 manifest 每一项都有内容 → 现 current 退下 → 本 sha 置 current → 删除其余全部快照(只保留一份)。" +
        "任一不符整体回滚、current 不变,并说明缺哪些文件。sha 本来就是 current 时回 unchanged。" +
        "翻过之后 /source 页面与 agent 的 source_* 工具下一次读到的就是这一份。",
      inputSchema: { sha: sourceSha },
    },
    async (args) =>
      write(ctx, "source_snapshot_commit", `源码快照 ${args.sha.slice(0, 7)} commit`, async () => {
        const r = await sourceStore.commitSnapshot(args.sha);
        return { ...r, publishedAt: toIso(r.publishedAt), status: r.unchanged ? "unchanged" : "current", url: "/source" };
      }),
  );

  server.registerTool(
    "source_snapshots_list",
    {
      title: "列出源码快照",
      description: "current 一份 + 可能残留的 staging(中途失败的发布)。pending 是还缺内容的文件数。",
      inputSchema: {},
    },
    async () =>
      read("source_snapshots_list", async () =>
        (await sourceStore.listSnapshots()).map((s) => ({
          ...s,
          shortSha: s.sha.slice(0, 7),
          createdAt: toIso(s.createdAt),
          publishedAt: toIsoOrNull(s.publishedAt),
        })),
      ),
  );

  server.registerTool(
    "source_snapshot_delete",
    {
      title: "删除一份非 current 的快照",
      description: "只能删残留的 staging;current 不能删(站点上要换内容就发下一版,commit 会自动换掉它)。",
      inputSchema: { sha: sourceSha },
    },
    async (args) =>
      write(ctx, "source_snapshot_delete", `删源码快照 ${args.sha.slice(0, 7)}`, async () => {
        await sourceStore.deleteSnapshot(args.sha);
        return { sha: args.sha, status: "deleted" };
      }),
  );
}

/**
 * 严格 base64 解码。
 *
 * `Buffer.from(s, "base64")` **静默忽略非法字符**:一段被截断或掺了别的东西的
 * 输入会解出一半的图,库里于是躺着一个永远显示不出来的附件,而 tool 回的是成功。
 * 这里回编码一次比对,不一致就拒。
 */
export function decodeBase64Strict(input: string): Buffer {
  const compact = input.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(compact) || compact.length % 4 !== 0) {
    throw new ConflictError("dataBase64 不是合法的标准 base64");
  }
  const buf = Buffer.from(compact, "base64");
  if (buf.toString("base64") !== compact) throw new ConflictError("dataBase64 不是合法的标准 base64");
  return buf;
}

/**
 * 文件头校验。声明的 contentType 不等于内容真是那个类型 —— 供图端点会把
 * 库里的 content_type 原样出成响应头,一个「声称是 image/png 的 HTML」就是
 * 同源下的存储型 XSS。魔数是这层的最后一道闸,配合上面的扩展名一致性检查。
 *
 * 判据实现在 `shared/image-magic.ts`(R-IMAGEGEN 抽出:生图工具对上游响应做的是同一个判定)。
 * 这里保留同名导出,让 mcp.test.ts 不用改。
 */
export { magicMatches } from "../shared/image-magic";
