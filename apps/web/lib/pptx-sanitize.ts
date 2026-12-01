// R-NOTES-RICH:PPTX 富文本安全解析器(docs/security.md §0 第 14 条)。
//
// `pptxtojson` 输出的文本框 / 表格单元格内容是一小段简化 HTML(如 `<p style="..."><span style="...">文字</span></p>`)。
// 本模块不依赖浏览器 DOMParser、也不用 `dangerouslySetInnerHTML`,而是以线性扫描把该片段解析成
// 严格白名单的纯数据树(`RichNode[]`),由 `PptxPreview.tsx` 映射为纯 React 元素:
//   - 标签白名单:p / div / span / br / b / strong / i / em / u / s / del / sup / sub / ul / ol / li / a
//   - 危险子树整段丢弃:script / style / iframe / object / embed / svg / math / form / img / link / meta
//   - 样式属性白名单:仅颜色、字号、字重、斜体、下划线/删除线、对齐、行高、安全字体名;拒 url()/expression()/javascript:
//   - 链接仅放行 http(s)://
//   - 图片 data URL 校验:仅放行位图 data:image/(png|jpeg|jpg|gif|webp|bmp);base64,…(明确拒绝 data:image/svg+xml)

export type SafeRichTag =
  | "p"
  | "div"
  | "span"
  | "br"
  | "b"
  | "strong"
  | "i"
  | "em"
  | "u"
  | "s"
  | "del"
  | "sup"
  | "sub"
  | "ul"
  | "ol"
  | "li"
  | "a";

export interface SafeRichStyle {
  color?: string;
  backgroundColor?: string;
  fontSize?: string;
  fontWeight?: string;
  fontStyle?: string;
  textDecoration?: string;
  textAlign?: "left" | "center" | "right" | "justify";
  fontFamily?: string;
  lineHeight?: string;
}

export type RichNode =
  | { type: "text"; text: string }
  | {
      type: "element";
      tag: SafeRichTag;
      style?: SafeRichStyle;
      href?: string;
      children: RichNode[];
    };

const ALLOWED_TAGS = new Set<string>([
  "p",
  "div",
  "span",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "del",
  "sup",
  "sub",
  "ul",
  "ol",
  "li",
  "a",
]);

const DROP_SUBTREE_TAGS = new Set<string>([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "svg",
  "math",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "img",
  "link",
  "meta",
  "base",
  "template",
]);

const VOID_TAGS = new Set<string>(["br", "hr", "img", "input", "meta", "link", "base"]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, body: string) => {
    if (body.startsWith("#x") || body.startsWith("#X")) {
      const cp = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
    }
    if (body.startsWith("#")) {
      const cp = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
    }
    return NAMED_ENTITIES[body] ?? full;
  });
}

const COLOR_RE =
  /^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}(?:\.\d+)?%?\s*,\s*\d{1,3}(?:\.\d+)?%?\s*,\s*\d{1,3}(?:\.\d+)?%?(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|transparent|[a-zA-Z]{3,20})$/;
const LENGTH_RE = /^\d+(?:\.\d+)?(?:px|pt|em|rem|%)$/;
const WEIGHT_RE = /^(?:normal|bold|bolder|lighter|[1-9]00)$/;
const FONT_STYLE_RE = /^(?:normal|italic|oblique)$/;
const TEXT_DECOR_RE = /^(?:none|underline|line-through|underline\s+line-through|line-through\s+underline)$/;
const TEXT_ALIGN_RE = /^(?:left|center|right|justify)$/;
const LINE_HEIGHT_RE = /^\d+(?:\.\d+)?(?:px|pt|em|%)?$/;
const FONT_FAMILY_RE = /^[a-zA-Z0-9\u4e00-\u9fff\s,'"-]{1,120}$/;

/** 白名单解析 inline style,过滤掉一切 url()/expression()/未知属性 */
export function parseSafeStyle(raw: string): SafeRichStyle | undefined {
  if (!raw || /url\s*\(|expression\s*\(|javascript:|@import/i.test(raw)) return undefined;
  const out: SafeRichStyle = {};
  let hasAny = false;

  for (const decl of raw.split(";")) {
    const colon = decl.indexOf(":");
    if (colon <= 0) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const val = decodeHtmlEntities(decl.slice(colon + 1).trim());
    if (!val) continue;

    switch (prop) {
      case "color":
        if (COLOR_RE.test(val)) {
          out.color = val;
          hasAny = true;
        }
        break;
      case "background-color":
        if (COLOR_RE.test(val)) {
          out.backgroundColor = val;
          hasAny = true;
        }
        break;
      case "font-size":
        if (LENGTH_RE.test(val)) {
          out.fontSize = val;
          hasAny = true;
        }
        break;
      case "font-weight":
        if (WEIGHT_RE.test(val)) {
          out.fontWeight = val;
          hasAny = true;
        }
        break;
      case "font-style":
        if (FONT_STYLE_RE.test(val)) {
          out.fontStyle = val;
          hasAny = true;
        }
        break;
      case "text-decoration":
        if (TEXT_DECOR_RE.test(val)) {
          out.textDecoration = val;
          hasAny = true;
        }
        break;
      case "text-align":
        if (TEXT_ALIGN_RE.test(val)) {
          out.textAlign = val as SafeRichStyle["textAlign"];
          hasAny = true;
        }
        break;
      case "font-family":
        if (FONT_FAMILY_RE.test(val)) {
          out.fontFamily = val;
          hasAny = true;
        }
        break;
      case "line-height":
        if (LINE_HEIGHT_RE.test(val)) {
          out.lineHeight = val;
          hasAny = true;
        }
        break;
    }
  }

  return hasAny ? out : undefined;
}

export function sanitizeHref(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const v = decodeHtmlEntities(raw).trim();
  if (/^https?:\/\//i.test(v)) return v;
  return undefined;
}

/** 仅允许位图 data URL(排除 svg+xml、外链与 javascript:) */
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp|bmp);base64,[A-Za-z0-9+/=\s]+$/i;

export function isSafeDataImageUrl(src: unknown): src is string {
  return typeof src === "string" && SAFE_DATA_IMAGE_RE.test(src.trim());
}

/** 合法 CSS 颜色校验(供幻灯片背景/形状填充/边框复用) */
export function safeCssColor(color: unknown): string | undefined {
  if (typeof color !== "string") return undefined;
  const trimmed = color.trim();
  return COLOR_RE.test(trimmed) ? trimmed : undefined;
}

function parseAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrText)) !== null) {
    const name = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? "";
    attrs[name] = val;
  }
  return attrs;
}

/**
 * 将 `pptxtojson` 输出的 HTML 片段安全解析成纯白名单 `RichNode[]`。
 * 永远不执行脚本、不保留危险元素或其子树、不做递归正则回溯。
 */
export function parsePptxRichText(html: string): RichNode[] {
  if (!html) return [];

  const root: RichNode[] = [];
  const stack: { tag: string; children: RichNode[] }[] = [{ tag: "#root", children: root }];
  let dropDepth = 0;
  let dropTag: string | null = null;

  const tagRe = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;

  const pushText = (raw: string) => {
    if (dropDepth > 0 || !raw) return;
    const decoded = decodeHtmlEntities(raw);
    if (!decoded) return;
    stack[stack.length - 1].children.push({ type: "text", text: decoded });
  };

  while ((m = tagRe.exec(html)) !== null) {
    if (m.index > lastIndex) {
      pushText(html.slice(lastIndex, m.index));
    }
    lastIndex = tagRe.lastIndex;

    const full = m[0];
    if (full.startsWith("<!--")) continue;

    const isClose = full.startsWith("</");
    const tag = (m[1] ?? "").toLowerCase();
    const rawAttrs = m[2] ?? "";
    const selfClosing = rawAttrs.trimEnd().endsWith("/") || VOID_TAGS.has(tag);

    if (dropDepth > 0) {
      if (!isClose && !selfClosing && tag === dropTag) {
        dropDepth += 1;
      } else if (isClose && tag === dropTag) {
        dropDepth -= 1;
        if (dropDepth === 0) dropTag = null;
      }
      continue;
    }

    if (isClose) {
      // 找到栈中最近的同名开标签并闭合
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    if (DROP_SUBTREE_TAGS.has(tag)) {
      if (!selfClosing) {
        dropDepth = 1;
        dropTag = tag;
      }
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      // 未知非危险标签(如 <font>):跳过标签外壳、保留内部纯文本
      continue;
    }

    const attrs = parseAttributes(rawAttrs);
    const style = attrs.style ? parseSafeStyle(attrs.style) : undefined;
    const href = tag === "a" ? sanitizeHref(attrs.href) : undefined;
    const safeTag: SafeRichTag = tag === "a" && !href ? "span" : (tag as SafeRichTag);

    const node: RichNode = {
      type: "element",
      tag: safeTag,
      ...(style ? { style } : {}),
      ...(href ? { href } : {}),
      children: [],
    };
    stack[stack.length - 1].children.push(node);

    if (!selfClosing) {
      stack.push({ tag, children: node.children });
    }
  }

  if (lastIndex < html.length) {
    pushText(html.slice(lastIndex));
  }

  return root;
}
