// R-NOTES-RICH:Notes 富内容(HTML / PPTX 预览路由识别 + Mermaid 大图尺寸与缩放计算)的纯函数层。
// 不碰 DOM、不 import React,可在 `bun test lib` 中直接单元测试。

export type NotesDocKind = "html" | "pptx";

export interface NotesDocRef {
  series: string;
  file: string;
  kind: NotesDocKind;
  /** 站内独立在线预览页路由 */
  previewUrl: string;
  /** 原始附件地址(直链/fetch 源) */
  rawUrl: string;
}

const NOTES_DOC_RE =
  /^\/notes\/([a-z0-9][a-z0-9-]{0,63})\/([a-z0-9][a-z0-9._-]{0,95}\.(html?|pptx))$/i;

/**
 * 识别同源 Notes HTML / PPTX 附件地址(`/notes/<series>/<file>.html|.htm|.pptx`)。
 * 拒绝外链、协议相对地址(`//…`)、路径穿越(`..`)、查询串或未知扩展名。
 */
export function parseNotesDocumentUrl(url: string): NotesDocRef | null {
  const trimmed = url.trim();
  const m = NOTES_DOC_RE.exec(trimmed);
  if (!m) return null;
  const series = m[1];
  const file = m[2];
  if (file.includes("..")) return null;
  const ext = m[3].toLowerCase();
  const kind: NotesDocKind = ext === "pptx" ? "pptx" : "html";
  return {
    series,
    file,
    kind,
    previewUrl: `/notes/${series}/files/${encodeURIComponent(file)}`,
    rawUrl: `/notes/${series}/${file}`,
  };
}

/** 面向读者的字节数格式化(mono tabular) */
export function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ───────────────────── Mermaid 尺寸与缩放计算 ─────────────────────

export const MERMAID_ZOOM = {
  min: 0.25,
  max: 3,
  step: 0.25,
  default: 1,
} as const;

export interface MermaidSize {
  width: number;
  height: number;
}

/**
 * 从 Mermaid 输出的 SVG 字符串提取自然宽高(优先 `viewBox`,其次顶层 `<svg width height>`)。
 * Mermaid 在 `useMaxWidth: false` 下会给出真实的逻辑画布尺寸;据此在容器里按像素定宽高,
 * 避免大型图表被压成不可读的蚂蚁字,同时让 `overflow: auto` 的横纵滚动条精确生效。
 */
export function parseSvgNaturalSize(svgHtml: string): MermaidSize | null {
  const tagMatch = /<svg\b[^>]*>/i.exec(svgHtml);
  if (!tagMatch) return null;
  const openTag = tagMatch[0];

  const vb = /\bviewBox\s*=\s*["']\s*([+-]?\d*\.?\d+)[\s,]+([+-]?\d*\.?\d+)[\s,]+([+-]?\d*\.?\d+)[\s,]+([+-]?\d*\.?\d+)\s*["']/i.exec(
    openTag,
  );
  if (vb) {
    const w = Number(vb[3]);
    const h = Number(vb[4]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { width: Math.ceil(w), height: Math.ceil(h) };
    }
  }

  const wm = /\bwidth\s*=\s*["']\s*(\d*\.?\d+)(?:px)?\s*["']/i.exec(openTag);
  const hm = /\bheight\s*=\s*["']\s*(\d*\.?\d+)(?:px)?\s*["']/i.exec(openTag);
  if (wm && hm) {
    const w = Number(wm[1]);
    const h = Number(hm[1]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { width: Math.ceil(w), height: Math.ceil(h) };
    }
  }

  return null;
}

export function clampMermaidZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MERMAID_ZOOM.default;
  return Math.min(MERMAID_ZOOM.max, Math.max(MERMAID_ZOOM.min, Math.round(zoom * 100) / 100));
}

export interface MermaidLayout {
  width: number;
  height: number;
  zoom: number;
  fitScale: number;
  isLarge: boolean;
}

/**
 * 计算 Mermaid SVG 在当前容器宽度与缩放比例下的渲染尺寸。
 * - `isLarge`:自然宽超容器宽或自然高超 520px,用于展示尺寸提示与启用平移交互。
 * - `fitScale`:「适应宽度」按钮的目标缩放(≤ 1,不把小图强行拉大失真)。
 */
export function computeMermaidLayout(
  natural: MermaidSize,
  containerWidth: number,
  zoom: number,
  padding = 32,
): MermaidLayout {
  const safeZoom = clampMermaidZoom(zoom);
  const availW = Math.max(200, containerWidth - padding);
  const rawFit = natural.width > 0 ? availW / natural.width : 1;
  const fitScale = clampMermaidZoom(Math.min(1, rawFit));
  const isLarge = natural.width > availW || natural.height > 520;
  return {
    width: Math.max(1, Math.round(natural.width * safeZoom)),
    height: Math.max(1, Math.round(natural.height * safeZoom)),
    zoom: safeZoom,
    fitScale,
    isLarge,
  };
}
