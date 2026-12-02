"use client";

// R-NOTES-RICH:Notes 上传 PPTX 文件的纯前端在线预览组件(docs/security.md §0 第 14 条)。
//
// 技术要点:
//   - 动态加载自托管 `pptxtojson`(仅浏览器运行,不含 PPTX 的页面零打包/下载开销)。
//   - 全量按 PPTX 原始画布宽高比(`size.width × size.height`)自适应缩放绘制,支持形状、文本框、
//     位图图片、表格、组合、SmartArt/图表数据摘要、背景渐变与讲者备注。
//   - 安全:富文本全部经 `lib/pptx-sanitize.ts` 白名单解析为纯 React 元素,**零 dangerouslySetInnerHTML**;
//     图片仅放行位图 `data:image/*` base64(拒绝外链与 SVG),视频/音频跳过不加载。
import Link from "next/link";
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type {
  BaseElement,
  Border,
  Chart,
  Element as PptxElement,
  Fill,
  Shape,
  Slide,
  Table,
  Text as PptxText,
} from "pptxtojson";
import { Bar } from "@/components/Skeleton";
import { useIsMobile } from "@/lib/use-mobile";
import {
  isSafeDataImageUrl,
  parsePptxRichText,
  safeCssColor,
  type RichNode,
} from "@/lib/pptx-sanitize";
import { mono } from "@/lib/styles";

interface ParsedDeck {
  slides: Slide[];
  width: number;
  height: number;
}

const shellStyle: CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: 0,
  overflow: "hidden",
  background: "var(--bg)",
  boxShadow: "0 1px 0 rgba(0,0,0,0.03)",
};

const barStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  flexWrap: "wrap",
  padding: "6px 10px 6px 12px",
  background: "var(--bg-panel)",
  borderBottom: "1px solid var(--border)",
};

const badgeStyle: CSSProperties = {
  ...mono(10, 600),
  color: "var(--text-muted)",
  background: "var(--bg)",
  border: "1px solid var(--border)",
  borderRadius: 0,
  padding: "1px 6px",
  flex: "none",
};

const actionBtn: CSSProperties = {
  ...mono(11),
  height: 24,
  padding: "0 7px",
  borderRadius: 0,
  border: "1px solid var(--border)",
  background: "var(--bg)",
  color: "var(--text-muted)",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  textDecoration: "none",
  lineHeight: 1,
};

// ── 安全富文本 AST → 纯 React 节点(零 dangerouslySetInnerHTML)──
function renderRichNodes(nodes: RichNode[], prefix: string): ReactNode {
  return nodes.map((node, i) => {
    const key = `${prefix}-${i}`;
    if (node.type === "text") return <Fragment key={key}>{node.text}</Fragment>;
    const style = node.style as CSSProperties | undefined;
    const kids = renderRichNodes(node.children, key);
    switch (node.tag) {
      case "br":
        return <br key={key} />;
      case "p":
        return (
          <p key={key} style={{ margin: "0 0 0.25em 0", whiteSpace: "pre-wrap", ...style }}>
            {kids}
          </p>
        );
      case "div":
        return (
          <div key={key} style={style}>
            {kids}
          </div>
        );
      case "span":
        return (
          <span key={key} style={style}>
            {kids}
          </span>
        );
      case "b":
      case "strong":
        return (
          <strong key={key} style={style}>
            {kids}
          </strong>
        );
      case "i":
      case "em":
        return (
          <em key={key} style={style}>
            {kids}
          </em>
        );
      case "u":
        return (
          <u key={key} style={style}>
            {kids}
          </u>
        );
      case "s":
      case "del":
        return (
          <s key={key} style={style}>
            {kids}
          </s>
        );
      case "sup":
        return (
          <sup key={key} style={style}>
            {kids}
          </sup>
        );
      case "sub":
        return (
          <sub key={key} style={style}>
            {kids}
          </sub>
        );
      case "ul":
        return (
          <ul key={key} style={{ margin: "0 0 0.25em 0", paddingLeft: "1.3em", ...style }}>
            {kids}
          </ul>
        );
      case "ol":
        return (
          <ol key={key} style={{ margin: "0 0 0.25em 0", paddingLeft: "1.3em", ...style }}>
            {kids}
          </ol>
        );
      case "li":
        return (
          <li key={key} style={style}>
            {kids}
          </li>
        );
      case "a":
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noreferrer noopener"
            style={{ color: "#2563eb", textDecoration: "underline", ...style }}
          >
            {kids}
          </a>
        );
      default:
        return (
          <span key={key} style={style}>
            {kids}
          </span>
        );
    }
  });
}

function RichHtmlText({ html }: { html: string }) {
  const nodes = useMemo(() => parsePptxRichText(html), [html]);
  return <>{renderRichNodes(nodes, "r")}</>;
}

// ── 填充 / 边框 / 对齐辅助 ──
function fillToStyle(fill: Fill | undefined): CSSProperties {
  if (!fill) return {};
  if (fill.type === "color") {
    const c = safeCssColor(fill.value);
    return c ? { backgroundColor: c } : {};
  }
  if (fill.type === "gradient" && fill.value?.colors?.length) {
    const stops = fill.value.colors
      .map((s) => {
        const c = safeCssColor(s.color);
        const pos = /^\d+(?:\.\d+)?%?$/.test(String(s.pos ?? "")) ? String(s.pos) : "";
        return c ? `${c} ${pos}`.trim() : null;
      })
      .filter((s): s is string => s !== null);
    if (stops.length >= 2) {
      const deg = Number.isFinite(fill.value.rot) ? Math.round(fill.value.rot) : 180;
      const fn =
        fill.value.path === "circle"
          ? `radial-gradient(circle, ${stops.join(", ")})`
          : `linear-gradient(${deg}deg, ${stops.join(", ")})`;
      return { backgroundImage: fn };
    }
  }
  if (fill.type === "image" && isSafeDataImageUrl(fill.value?.base64)) {
    return {
      backgroundImage: `url("${fill.value.base64}")`,
      backgroundSize: "cover",
      backgroundPosition: "center",
    };
  }
  if (fill.type === "pattern") {
    const bg = safeCssColor(fill.value?.backgroundColor) ?? safeCssColor(fill.value?.foregroundColor);
    return bg ? { backgroundColor: bg } : {};
  }
  return {};
}

function borderCss(b: Border | undefined): string | undefined {
  if (!b || !b.borderWidth || b.borderWidth <= 0) return undefined;
  const c = safeCssColor(b.borderColor) ?? "#d1d5db";
  const style = b.borderType === "dashed" || b.borderType === "dotted" ? b.borderType : "solid";
  return `${Math.max(1, b.borderWidth)}px ${style} ${c}`;
}

function vAlignToJustify(vAlign: string | undefined): CSSProperties["justifyContent"] {
  if (vAlign === "mid" || vAlign === "middle" || vAlign === "ctr") return "center";
  if (vAlign === "down" || vAlign === "bottom" || vAlign === "b") return "flex-end";
  return "flex-start";
}

function transformOf(rotate?: number, flipH?: boolean, flipV?: boolean): string | undefined {
  const parts: string[] = [];
  if (rotate && Number.isFinite(rotate)) parts.push(`rotate(${rotate}deg)`);
  if (flipH) parts.push("scaleX(-1)");
  if (flipV) parts.push("scaleY(-1)");
  return parts.length ? parts.join(" ") : undefined;
}

function renderChartFallback(el: Chart): ReactNode {
  if (el.chartType === "comboChart" || el.chartType === "scatterChart" || el.chartType === "bubbleChart") {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          border: "1px solid #e5e7eb",
          borderRadius: 6,
          background: "#f9fafb",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 12,
          color: "#6b7280",
        }}
      >
        图表（{el.chartType}）
      </div>
    );
  }
  const series = el.data ?? [];
  const labels = series[0]?.values?.map((v) => v.x) ?? [];
  const maxVal = Math.max(
    1,
    ...series.flatMap((s) => s.values.map((v) => Math.abs(Number(v.y) || 0))),
  );
  const palette = el.colors?.length ? el.colors : ["#2563eb", "#16a34a", "#f59e0b", "#8b5cf6"];

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        border: "1px solid #e5e7eb",
        borderRadius: 6,
        background: "#ffffff",
        padding: 10,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 10, color: "#4b5563" }}>
        {series.map((s, idx) => (
          <span key={idx} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: safeCssColor(palette[idx % palette.length]) ?? "#2563eb",
              }}
            />
            {s.key || `系列 ${idx + 1}`}
          </span>
        ))}
      </div>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          alignItems: "flex-end",
          gap: 6,
          paddingTop: 8,
        }}
      >
        {labels.slice(0, 12).map((lbl, li) => (
          <div
            key={li}
            style={{
              flex: 1,
              height: "100%",
              display: "flex",
              flexDirection: "column",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: 3,
              minWidth: 0,
            }}
          >
            <div
              style={{
                flex: 1,
                width: "100%",
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "center",
                gap: 2,
              }}
            >
              {series.slice(0, 4).map((s, si) => {
                const v = Math.max(0, Number(s.values[li]?.y) || 0);
                const pct = Math.max(4, Math.round((v / maxVal) * 100));
                return (
                  <div
                    key={si}
                    title={`${s.key}: ${v}`}
                    style={{
                      flex: 1,
                      maxWidth: 24,
                      height: `${pct}%`,
                      borderRadius: "2px 2px 0 0",
                      background: safeCssColor(palette[si % palette.length]) ?? "#2563eb",
                    }}
                  />
                );
              })}
            </div>
            <span
              style={{
                fontSize: 9,
                color: "#6b7280",
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {lbl}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function renderTable(el: Table): ReactNode {
  const totalW = el.colWidths?.reduce((a, b) => a + b, 0) || el.width;
  return (
    <table
      style={{
        width: "100%",
        height: "100%",
        borderCollapse: "collapse",
        tableLayout: "fixed",
        fontSize: 12,
        color: "#1a1a1a",
      }}
    >
      {el.colWidths && el.colWidths.length > 0 && (
        <colgroup>
          {el.colWidths.map((cw, idx) => (
            <col key={idx} style={{ width: `${(cw / totalW) * 100}%` }} />
          ))}
        </colgroup>
      )}
      <tbody>
        {el.data.map((row, ri) => (
          <tr key={ri} style={el.rowHeights?.[ri] ? { height: el.rowHeights[ri] } : undefined}>
            {row.map((cell, ci) => {
              if (cell.vMerge || cell.hMerge) return null;
              const bg = safeCssColor(cell.fillColor);
              const fg = safeCssColor(cell.fontColor);
              return (
                <td
                  key={ci}
                  rowSpan={cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : undefined}
                  colSpan={cell.colSpan && cell.colSpan > 1 ? cell.colSpan : undefined}
                  style={{
                    padding: "4px 6px",
                    backgroundColor: bg,
                    color: fg,
                    fontWeight: cell.fontBold ? 600 : undefined,
                    verticalAlign:
                      cell.vAlign === "mid" || cell.vAlign === "middle"
                        ? "middle"
                        : cell.vAlign === "down" || cell.vAlign === "bottom"
                          ? "bottom"
                          : "top",
                    borderTop: borderCss(cell.borders?.top) ?? "1px solid #d1d5db",
                    borderBottom: borderCss(cell.borders?.bottom) ?? "1px solid #d1d5db",
                    borderLeft: borderCss(cell.borders?.left) ?? "1px solid #d1d5db",
                    borderRight: borderCss(cell.borders?.right) ?? "1px solid #d1d5db",
                    overflow: "hidden",
                    wordBreak: "break-word",
                  }}
                >
                  <RichHtmlText html={cell.text ?? ""} />
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function renderTextOrShape(el: PptxText | Shape): ReactNode {
  const inset = el.textInset;
  const padStyle: CSSProperties = inset
    ? { paddingTop: inset.t, paddingRight: inset.r, paddingBottom: inset.b, paddingLeft: inset.l }
    : { padding: "4px 6px" };

  const border =
    el.borderWidth > 0 && el.borderColor
      ? `${Math.max(1, el.borderWidth)}px ${el.borderType || "solid"} ${safeCssColor(el.borderColor) ?? "#9ca3af"}`
      : undefined;

  const shadow = el.shadow
    ? `${el.shadow.h}px ${el.shadow.v}px ${el.shadow.blur}px ${safeCssColor(el.shadow.color) ?? "rgba(0,0,0,0.18)"}`
    : undefined;

  const isCustomPath = el.type === "shape" && Boolean(el.path);
  const shapType = el.type === "shape" ? (el.shapType ?? "").toLowerCase() : "";
  const borderRadius =
    shapType === "ellipse" || shapType === "oval"
      ? "50%"
      : shapType.includes("round")
        ? 8
        : undefined;

  if (isCustomPath && el.type === "shape" && el.path) {
    const vb = el.pathViewBox
      ? `${el.pathViewBox.x} ${el.pathViewBox.y} ${el.pathViewBox.width} ${el.pathViewBox.height}`
      : `0 0 ${Math.max(1, el.width)} ${Math.max(1, el.height)}`;
    const fillColor =
      el.strokeOnly
        ? "none"
        : el.fill?.type === "color"
          ? safeCssColor(el.fill.value) ?? "none"
          : el.fill?.type === "gradient" && el.fill.value?.colors?.[0]
            ? safeCssColor(el.fill.value.colors[0].color) ?? "none"
            : "none";
    const strokeColor =
      el.borderWidth > 0 ? safeCssColor(el.borderColor) ?? "#6b7280" : "none";

    return (
      <div style={{ position: "relative", width: "100%", height: "100%" }}>
        <svg
          viewBox={vb}
          preserveAspectRatio="none"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}
        >
          <path
            d={el.path}
            fill={fillColor}
            stroke={strokeColor}
            strokeWidth={el.borderWidth || 0}
            strokeDasharray={el.borderStrokeDasharray || undefined}
          />
        </svg>
        {el.content && (
          <div
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              justifyContent: vAlignToJustify(el.vAlign),
              overflow: "hidden",
              wordBreak: "break-word",
              ...padStyle,
            }}
          >
            <RichHtmlText html={el.content} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: vAlignToJustify(el.vAlign),
        border,
        borderRadius,
        boxShadow: shadow,
        overflow: "hidden",
        wordBreak: "break-word",
        color: "#1a1a1a",
        ...fillToStyle(el.fill),
        ...padStyle,
      }}
    >
      {el.content ? <RichHtmlText html={el.content} /> : null}
    </div>
  );
}

function renderElement(el: PptxElement | BaseElement, idx: number): ReactNode {
  const baseBox: CSSProperties = {
    position: "absolute",
    left: el.left,
    top: el.top,
    width: el.width,
    height: el.height,
    boxSizing: "border-box",
  };

  if (el.type === "group") {
    return (
      <div
        key={el.id || `g-${idx}`}
        style={{
          ...baseBox,
          transform: transformOf(el.rotate, el.isFlipH, el.isFlipV),
        }}
      >
        {[...el.elements]
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
          .map((child, ci) => renderElement(child, ci))}
      </div>
    );
  }

  if (el.type === "diagram") {
    return (
      <div key={el.id || `d-${idx}`} style={baseBox}>
        {el.elements.length > 0 ? (
          el.elements.map((child, ci) => renderElement(child, ci))
        ) : el.textList.length > 0 ? (
          <div
            style={{
              width: "100%",
              height: "100%",
              padding: 8,
              border: "1px solid #e5e7eb",
              borderRadius: 6,
              background: "#f9fafb",
              fontSize: 12,
              color: "#1a1a1a",
              overflow: "hidden",
            }}
          >
            {el.textList.map((t, ti) => (
              <div key={ti}>{t}</div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (el.type === "text" || el.type === "shape") {
    return (
      <div
        key={el.id || `ts-${idx}`}
        style={{
          ...baseBox,
          transform: transformOf(el.rotate, el.isFlipH, el.isFlipV),
        }}
      >
        {renderTextOrShape(el)}
      </div>
    );
  }

  if (el.type === "image") {
    if (!isSafeDataImageUrl(el.base64)) return null;
    const border =
      el.borderWidth > 0 && el.borderColor
        ? `${Math.max(1, el.borderWidth)}px ${el.borderType || "solid"} ${safeCssColor(el.borderColor) ?? "#d1d5db"}`
        : undefined;
    return (
      <div
        key={el.id || `img-${idx}`}
        style={{
          ...baseBox,
          transform: transformOf(el.rotate, el.isFlipH, el.isFlipV),
          overflow: "hidden",
          border,
          borderRadius: el.geom === "ellipse" ? "50%" : undefined,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- PPTX 内嵌 base64 位图 */}
        <img
          src={el.base64}
          alt=""
          style={{ display: "block", width: "100%", height: "100%", objectFit: "fill" }}
        />
      </div>
    );
  }

  if (el.type === "table") {
    return (
      <div key={el.id || `tbl-${idx}`} style={baseBox}>
        {renderTable(el)}
      </div>
    );
  }

  if (el.type === "chart") {
    return (
      <div key={el.id || `ch-${idx}`} style={baseBox}>
        {renderChartFallback(el)}
      </div>
    );
  }

  if (el.type === "math") {
    return (
      <div
        key={el.id || `m-${idx}`}
        style={{
          ...baseBox,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 13,
          color: "#1a1a1a",
        }}
      >
        {isSafeDataImageUrl(el.picBase64) ? (
          // eslint-disable-next-line @next/next/no-img-element -- 公式位图快照
          <img
            src={el.picBase64}
            alt={el.text || el.latex || "formula"}
            style={{ maxWidth: "100%", maxHeight: "100%" }}
          />
        ) : (
          <code style={{ ...mono(12) }}>{el.text || el.latex}</code>
        )}
      </div>
    );
  }

  // video / audio:不加载外部或媒体流
  return null;
}

const SlideCanvas = memo(function SlideCanvas({
  slide,
  width,
  height,
  scale,
}: {
  slide: Slide;
  width: number;
  height: number;
  scale: number;
}) {
  const orderedLayout = useMemo(
    () => [...(slide.layoutElements ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [slide.layoutElements],
  );
  const orderedElements = useMemo(
    () => [...(slide.elements ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [slide.elements],
  );

  return (
    <div
      style={{
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
        position: "relative",
        overflow: "hidden",
        background: "#ffffff",
        boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
        border: "1px solid var(--border)",
        borderRadius: 4,
        flex: "none",
      }}
    >
      <div
        style={{
          width,
          height,
          position: "relative",
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          backgroundColor: "#ffffff",
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          lineHeight: 1.35,
          ...fillToStyle(slide.fill),
        }}
      >
        {orderedLayout.map((el, i) => renderElement(el, i))}
        {orderedElements.map((el, i) => renderElement(el, i + 1000))}
      </div>
    </div>
  );
});

export function PptxPreview({
  url,
  title,
  previewUrl,
  mode = "inline",
}: {
  url: string;
  title: string;
  previewUrl?: string;
  mode?: "inline" | "page";
}) {
  const mobile = useIsMobile();
  const stageRef = useRef<HTMLDivElement>(null);
  const modalStageRef = useRef<HTMLDivElement>(null);

  const [deck, setDeck] = useState<ParsedDeck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [index, setIndex] = useState(0);
  const [showNote, setShowNote] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [stageWidth, setStageWidth] = useState(660);
  const [modalSize, setModalSize] = useState({ w: 1100, h: 660 });

  useEffect(() => {
    const ctrl = new AbortController();
    setDeck(null);
    setError(null);
    setIndex(0);
    (async () => {
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        if (ctrl.signal.aborted) return;
        const { parse } = await import("pptxtojson");
        const parsed = await parse(buf, {
          imageMode: "base64",
          videoMode: "none",
          audioMode: "none",
        });
        if (ctrl.signal.aborted) return;
        setDeck({
          slides: parsed.slides ?? [],
          width: parsed.size?.width || 960,
          height: parsed.size?.height || 540,
        });
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setError(err instanceof Error ? err.message : "PPTX 解析失败");
      }
    })();
    return () => ctrl.abort();
  }, [url, reloadKey]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setStageWidth(Math.floor(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [deck]);

  useEffect(() => {
    if (!fullscreen) return;
    const el = modalStageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) {
        setModalSize({ w: Math.floor(r.width), h: Math.floor(r.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fullscreen]);

  const total = deck?.slides.length ?? 0;
  const goPrev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const goNext = useCallback(
    () => setIndex((i) => Math.min(Math.max(0, total - 1), i + 1)),
    [total],
  );

  // 独立预览页与全屏态支持方向键翻页,全屏态支持 Esc 退出
  useEffect(() => {
    if (!fullscreen && mode !== "page") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && fullscreen) setFullscreen(false);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") goPrev();
      else if (e.key === "ArrowRight" || e.key === "PageDown") goNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen, mode, goPrev, goNext]);

  const slide = deck && total > 0 ? deck.slides[Math.min(index, total - 1)] : null;
  const scale = deck ? Math.max(0.2, Math.min(1.5, (stageWidth - 24) / deck.width)) : 1;
  const modalScale = deck
    ? Math.max(
        0.2,
        Math.min((modalSize.w - 32) / deck.width, (modalSize.h - 32) / deck.height),
      )
    : 1;

  return (
    <>
      <div
        style={{ ...shellStyle, marginTop: mode === "inline" ? 14 : 0 }}
        data-notes-pptx-preview=""
        tabIndex={0}
        onKeyDown={(e) => {
          if (mode === "inline") {
            if (e.key === "ArrowLeft") goPrev();
            if (e.key === "ArrowRight") goNext();
          }
        }}
      >
        <div style={barStyle}>
          <span style={badgeStyle}>PPTX</span>
          <span
            style={{
              fontSize: 12,
              fontWeight: 500,
              color: "var(--text)",
              flex: 1,
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={title}
          >
            {title}
          </span>
          {total > 0 && (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <button
                type="button"
                disabled={index <= 0}
                style={{ ...actionBtn, opacity: index <= 0 ? 0.45 : 1 }}
                onClick={goPrev}
              >
                ←
              </button>
              <span
                style={{
                  ...mono(11),
                  color: "var(--text-muted)",
                  minWidth: 44,
                  textAlign: "center",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {index + 1} / {total}
              </span>
              <button
                type="button"
                disabled={index >= total - 1}
                style={{ ...actionBtn, opacity: index >= total - 1 ? 0.45 : 1 }}
                onClick={goNext}
              >
                →
              </button>
            </div>
          )}
          <div style={{ display: "inline-flex", alignItems: "center", gap: 4, flex: "none" }}>
            {slide?.note?.trim() && (
              <button
                type="button"
                style={actionBtn}
                onClick={() => setShowNote((v) => !v)}
              >
                {showNote ? "隐藏备注" : "备注"}
              </button>
            )}
            {slide && (
              <button
                type="button"
                style={actionBtn}
                onClick={() => setFullscreen(true)}
              >
                全屏
              </button>
            )}
            {mode === "inline" && previewUrl && (
              <Link href={previewUrl} style={actionBtn}>
                预览页 ↗
              </Link>
            )}
            <a href={`${url}?download=1`} download style={actionBtn}>
              下载
            </a>
          </div>
        </div>

        {error ? (
          <div
            style={{
              padding: "28px 16px",
              textAlign: "center",
              fontSize: 13,
              color: "var(--text-muted)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
            }}
          >
            <span>PPTX 解析预览失败（{error}）</span>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                style={actionBtn}
                onClick={() => setReloadKey((k) => k + 1)}
              >
                重试
              </button>
              <a href={`${url}?download=1`} download style={actionBtn}>
                下载原文件
              </a>
            </div>
          </div>
        ) : !deck ? (
          <div
            aria-busy="true"
            style={{
              padding: "28px 16px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <Bar w="32%" h={11} pulse />
            <Bar w="100%" h={11} />
            <Bar w="74%" h={11} />
          </div>
        ) : !slide ? (
          <div style={{ padding: "28px 16px", textAlign: "center", fontSize: 13, color: "var(--text-dim)" }}>
            该 PPTX 文件不含可展示的幻灯片
          </div>
        ) : (
          <>
            <div
              ref={stageRef}
              style={{
                width: "100%",
                padding: 12,
                background: "var(--bg-subtle)",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                overflow: "auto",
              }}
            >
              <SlideCanvas slide={slide} width={deck.width} height={deck.height} scale={scale} />
            </div>

            {showNote && slide.note?.trim() && (
              <div
                style={{
                  borderTop: "1px solid var(--border)",
                  padding: "10px 14px",
                  background: "var(--bg-panel)",
                  fontSize: 12,
                  lineHeight: 1.65,
                  color: "var(--text-muted)",
                  whiteSpace: "pre-wrap",
                }}
              >
                <div style={{ ...mono(10, 600), color: "var(--text-dim)", marginBottom: 4 }}>
                  SPEAKER NOTES
                </div>
                {slide.note.trim()}
              </div>
            )}

            {mode === "page" && total > 1 && (
              <div
                style={{
                  borderTop: "1px solid var(--border)",
                  padding: "10px 12px",
                  background: "var(--bg-panel)",
                  display: "flex",
                  gap: 10,
                  overflowX: "auto",
                  WebkitOverflowScrolling: "touch",
                }}
              >
                {deck.slides.map((s, si) => {
                  const thumbScale = 128 / deck.width;
                  const active = si === index;
                  return (
                    <button
                      key={si}
                      type="button"
                      onClick={() => setIndex(si)}
                      style={{
                        padding: 3,
                        borderRadius: 0,
                        border: active ? "2px solid var(--accent)" : "1px solid var(--border)",
                        background: "var(--bg)",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 4,
                        flex: "none",
                      }}
                    >
                      <SlideCanvas slide={s} width={deck.width} height={deck.height} scale={thumbScale} />
                      <span
                        style={{
                          ...mono(10),
                          color: active ? "var(--accent)" : "var(--text-dim)",
                        }}
                      >
                        {si + 1}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {fullscreen && deck && slide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${title} 全屏幻灯片预览`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setFullscreen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 200,
            background: "rgba(0, 0, 0, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: mobile ? 8 : 20,
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              maxWidth: 1440,
              background: "var(--bg)",
              border: "1px solid var(--border)",
              borderRadius: 0,
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div style={barStyle}>
              <span style={badgeStyle}>PPTX</span>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text)", flex: 1 }}>
                {title}
              </span>
              <button
                type="button"
                disabled={index <= 0}
                style={{ ...actionBtn, opacity: index <= 0 ? 0.45 : 1 }}
                onClick={goPrev}
              >
                ← 上一页
              </button>
              <span style={{ ...mono(11), color: "var(--text-muted)", minWidth: 48, textAlign: "center" }}>
                {index + 1} / {total}
              </span>
              <button
                type="button"
                disabled={index >= total - 1}
                style={{ ...actionBtn, opacity: index >= total - 1 ? 0.45 : 1 }}
                onClick={goNext}
              >
                下一页 →
              </button>
              <a href={`${url}?download=1`} download style={actionBtn}>
                下载
              </a>
              <button
                type="button"
                style={actionBtn}
                onClick={() => setFullscreen(false)}
              >
                关闭
              </button>
            </div>
            <div
              ref={modalStageRef}
              style={{
                flex: 1,
                minHeight: 0,
                background: "var(--bg-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 16,
                overflow: "auto",
              }}
            >
              <SlideCanvas slide={slide} width={deck.width} height={deck.height} scale={modalScale} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
