// 移植自 @agegr/pi-web@0.20.0 `lib/markdown.ts` 与 `lib/markdown-blocks.ts`:
// 1. 清洗模型回复里可能混入的 ANSI 控制序列(stripAnsi,#1754);
// 2. 修复正文里不带属性的裸 `<session-reference>` 被当作未闭合标签吞掉后续内容(#1837);
// 3. 修复 inline code 中提到 `<pre>`/`<code>` 等标签名后影响后续数学公式渲染(#1782),
//    以及规范化 `\[...\]` 与单行/多行/缩进 `$$...$$` 块级公式;
// 4. 检测树形绘制字符(`┌├└│─┬┴┼`),用于保持等宽对齐(#1707);
// 5. 流式分块(`splitStreamingBlocks`),避免超长回复逐帧 O(n²) 重解析。

import { stripAnsi } from "./ansi";

const INLINE_CODE_SPAN_RE = /(^|[^`])(`+)(?!`)[^\n]*?[^`\n]\2(?!`)/g;
const ESCAPED_INLINE_CODE_RE = /`((?:[^`\n]|\\`)*?[^\\`\n])`(?!`)/y;
const BARE_SESSION_REF_RE = /<(\/?)session-reference>/gi;
const BOX_DRAWING_RE = /[┌├└│─┬┴┼┐┤┘╭╰╯╮┃━]/;

/** 检测文本是否包含 ASCII/Unicode 树形绘制字符(如目录树) */
export function hasBoxDrawingChars(text: string): boolean {
  return BOX_DRAWING_RE.test(text);
}

function replaceNotPrecededBy(
  value: string,
  opener: string,
  notAfter: string,
  pattern: RegExp,
  replace: (match: RegExpExecArray) => string,
): string {
  let result = "";
  let copied = 0;
  for (let index = value.indexOf(opener); index !== -1; index = value.indexOf(opener, index + 1)) {
    if (index > 0 && notAfter.includes(value[index - 1])) continue;
    pattern.lastIndex = index;
    const match = pattern.exec(value);
    if (!match) continue;
    result += value.slice(copied, index) + replace(match);
    copied = pattern.lastIndex;
    index = copied - 1;
  }
  return result + value.slice(copied);
}

function rewriteEscapedInlineCodeBackticks(line: string): string {
  return replaceNotPrecededBy(line, "`", "\\`", ESCAPED_INLINE_CODE_RE, ([match, content]) => {
    const code = content.replace(/\\`/g, "`");
    if (code === content) return match;
    const marker = "`".repeat(Math.max(...(code.match(/`+/g)?.map((run) => run.length) ?? [0])) + 1);
    return `${marker}${code}${marker}`;
  });
}

function updateInlineCodeMarker(line: string, currentSize: number): number {
  let size = currentSize;
  let i = 0;
  while (i < line.length) {
    if (line[i] !== "`") {
      i += 1;
      continue;
    }
    let run = 1;
    while (i + run < line.length && line[i + run] === "`") run += 1;
    if (size === 0) size = run;
    else if (run === size) size = 0;
    i += run;
  }
  return size;
}

function indentDisplayMathContent(line: string, indent: string): string {
  if (!indent || line.trim() === "" || line.startsWith(indent)) return line;
  return `${indent}${line}`;
}

function findBracketDisplayClose(lines: string[], startIndex: number): number {
  for (let i = startIndex; i < lines.length; i++) {
    if (/^[ ]{0,3}\\\][ \t]*$/.test(lines[i])) return i;
    if (/^ {0,3}(`{3,}|~{3,})/.test(lines[i])) return -1;
  }
  return -1;
}

function findDisplayMathClose(
  lines: string[],
  startIndex: number,
): { index: number; content: string; glued: boolean } | null {
  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    if (/^ {0,3}(`{3,}|~{3,})/.test(line)) return null;
    if (/^[ \t]{0,3}\$\$[ \t]*$/.test(line)) {
      return { index: i, content: "", glued: false };
    }
    const glued = line.match(/^(.*?)\$\$[ \t]*$/);
    if (glued && !glued[1].includes("$$")) {
      return { index: i, content: glued[1].trimEnd(), glued: true };
    }
  }
  return null;
}

/**
 * 在正文中转义不带属性的裸 `<session-reference>` / `</session-reference>`(围栏代码与行内代码内不动),
 * 避免正文提及该标签名时被误判为引用块或吞掉后文(#1837)。
 */
export function escapeBareSessionReference(line: string): string {
  if (!line.toLowerCase().includes("session-reference")) return line;
  // 跳过行内代码 span,仅替换普通正文片段
  let out = "";
  let last = 0;
  for (const match of line.matchAll(INLINE_CODE_SPAN_RE)) {
    const idx = match.index ?? 0;
    const prefixLen = match[1]?.length ?? 0;
    const spanStart = idx + prefixLen;
    out += line.slice(last, spanStart).replace(BARE_SESSION_REF_RE, "&lt;$1session-reference&gt;");
    out += line.slice(spanStart, idx + match[0].length);
    last = idx + match[0].length;
  }
  out += line.slice(last).replace(BARE_SESSION_REF_RE, "&lt;$1session-reference&gt;");
  return out;
}

/**
 * 规范化聊天区 Markdown(移植自 pi-web v0.20.0):
 * - 去除 ANSI / pi-tui 光标转义序列
 * - 保护行内代码中的 HTML 标签名不破坏后续公式渲染
 * - 规范化 `\[ ... \]` 与紧贴/缩进的 `$$...$$` 块级公式
 * - 保护裸 `<session-reference>` 不吞正文
 */
export function normalizeChatMarkdown(markdown: string): string {
  const cleaned = stripAnsi(markdown);
  const lineBreak = cleaned.includes("\r\n") ? "\r\n" : "\n";
  const lines = cleaned.split(/\r?\n/);
  const normalized: string[] = [];
  let fence: { marker: string; size: number } | null = null;
  let inlineCodeMarkerSize = 0;
  let rawCodeTag: string | null = null;

  for (let index = 0; index < lines.length; index++) {
    let line = lines[index];

    if (rawCodeTag) {
      normalized.push(line);
      if (new RegExp(`</${rawCodeTag}\\s*>`, "i").test(line)) rawCodeTag = null;
      continue;
    }

    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      const size = fenceMatch[1].length;
      if (!fence) fence = { marker, size };
      else if (marker === fence.marker && size >= fence.size && /^[ \t]*$/.test(line.slice(fenceMatch[0].length))) {
        fence = null;
      }
      inlineCodeMarkerSize = 0;
      normalized.push(line);
      continue;
    }

    if (fence) {
      normalized.push(line);
      continue;
    }

    // 行内代码中的 `<pre>` / `<code>` 只是文本,不是原始 HTML 块(#1782)
    const prose = line.replace(INLINE_CODE_SPAN_RE, (span, before: string) => before + " ".repeat(span.length - before.length));
    const rawCodeOpen = prose.match(/<(code|pre|script|style)\b/i);
    if (rawCodeOpen) {
      const tag = rawCodeOpen[1].toLowerCase();
      const remainder = line.slice((rawCodeOpen.index ?? 0) + rawCodeOpen[0].length);
      if (!new RegExp(`</${tag}\\s*>`, "i").test(remainder)) rawCodeTag = tag;
      inlineCodeMarkerSize = 0;
      normalized.push(escapeBareSessionReference(line));
      continue;
    }

    if (/^(?: {4}|\t)/.test(line) || line.trim() === "") {
      inlineCodeMarkerSize = 0;
      normalized.push(line);
      continue;
    }

    line = escapeBareSessionReference(line);
    if (!inlineCodeMarkerSize) line = rewriteEscapedInlineCodeBackticks(line);

    if (inlineCodeMarkerSize || line.includes("`")) {
      inlineCodeMarkerSize = updateInlineCodeMarker(line, inlineCodeMarkerSize);
      normalized.push(line);
      continue;
    }

    const bracketOneLine = line.match(/^([ ]{0,3})\\\[[ \t]*(.+?)[ \t]*\\\][ \t]*$/);
    if (bracketOneLine) {
      const math = bracketOneLine[2].trim();
      if (math) {
        normalized.push(`${bracketOneLine[1]}$$`, `${bracketOneLine[1]}${math}`, `${bracketOneLine[1]}$$`);
        continue;
      }
    }

    const bracketStart = line.match(/^([ ]{0,3})\\\[[ \t]*$/);
    if (bracketStart) {
      const closingIndex = findBracketDisplayClose(lines, index + 1);
      if (closingIndex !== -1) {
        normalized.push(
          `${bracketStart[1]}$$`,
          ...lines.slice(index + 1, closingIndex).map((m) => indentDisplayMathContent(m, bracketStart[1])),
          `${bracketStart[1]}$$`,
        );
        index = closingIndex;
        continue;
      }
    }

    const displayOneLine = line.match(/^([ \t]{0,3})\$\$(.+)\$\$[ \t]*$/);
    if (displayOneLine) {
      const math = displayOneLine[2].trim();
      if (math) {
        normalized.push(`${displayOneLine[1]}$$`, `${displayOneLine[1]}${math}`, `${displayOneLine[1]}$$`);
        continue;
      }
    }

    const displayMultiLine = line.match(/^([ \t]{0,3})\$\$(.+)$/);
    if (displayMultiLine) {
      const indent = displayMultiLine[1];
      const firstLine = displayMultiLine[2].trimEnd();
      if (firstLine && !firstLine.includes("$$")) {
        const closing = findDisplayMathClose(lines, index + 1);
        if (closing) {
          normalized.push(`${indent}$$`, `${indent}${firstLine}`);
          for (let j = index + 1; j < closing.index; j++) {
            normalized.push(indentDisplayMathContent(lines[j], indent));
          }
          if (closing.content) normalized.push(`${indent}${closing.content}`);
          normalized.push(`${indent}$$`);
          index = closing.index;
          continue;
        }
      }
    }

    const displayBareOpen = line.match(/^([ \t]{0,3})\$\$\s*$/);
    if (displayBareOpen) {
      const indent = displayBareOpen[1];
      const closing = findDisplayMathClose(lines, index + 1);
      if (closing && (closing.glued || indent !== "")) {
        normalized.push(`${indent}$$`);
        for (let j = index + 1; j < closing.index; j++) {
          normalized.push(indentDisplayMathContent(lines[j], indent));
        }
        if (closing.content) normalized.push(`${indent}${closing.content}`);
        normalized.push(`${indent}$$`);
        index = closing.index;
        continue;
      }
    }

    normalized.push(line);
  }

  return normalized.join(lineBreak);
}

const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;
const LIST_ITEM_RE = /^(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)/;
const INLINE_CODE_RE = /`[^`]*`/g;
const DEFINITION_RE = /^ {0,3}\[[^\]]+\]:/;

/**
 * 流式渲染分块(移植自 pi-web `lib/markdown-blocks.ts`):
 * 已完成的顶层块保持稳定的字符串引用,配合 memo 仅重解析正在增长的末尾块。
 * 遇到 xray-card / xray-html 围栏时保留整篇一体(确保 remarkComponentBudget 计数准确)。
 */
export function splitStreamingBlocks(markdown: string): string[] {
  if (markdown.includes("xray-card") || markdown.includes("xray-html")) return [markdown];
  const lines = markdown.split("\n");
  if (/^---[ \t]*\r?$/.test(lines[0] ?? "")) return [markdown];
  const blocks: string[] = [];
  let current: string[] = [];
  let fence: { marker: string; size: number } | null = null;
  let inMath = false;
  let afterBlank = false;

  for (const line of lines) {
    const blank = line.trim() === "";
    if (
      afterBlank &&
      !blank &&
      !fence &&
      !inMath &&
      current.length > 0 &&
      !/^[ \t]/.test(line) &&
      !LIST_ITEM_RE.test(line)
    ) {
      blocks.push(current.join("\n") + "\n");
      current = [];
    }
    current.push(line);

    const fenceMatch = line.match(FENCE_RE);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      const size = fenceMatch[1].length;
      if (!fence) fence = { marker, size };
      else if (marker === fence.marker && size >= fence.size && /^[ \t]*\r?$/.test(line.slice(fenceMatch[0].length))) {
        fence = null;
      }
    } else if (!fence) {
      if (DEFINITION_RE.test(line)) return [markdown];
      const prose = line.replace(INLINE_CODE_RE, "");
      if ((prose.match(/\$\$/g)?.length ?? 0) % 2 === 1) inMath = !inMath;
    }
    afterBlank = blank;
  }
  blocks.push(current.join("\n"));
  return blocks;
}
