"use client";

// R-NOTES-RICH:Notes 文章里的 Mermaid 图表渲染器(docs/security.md §0 第 14 条)。
//
// 设计要点:
//   1. 动态加载自托管 `mermaid`(不连外域 CDN;不含 mermaid 块的文章零打包/下载开销)。
//   2. 禁用 Mermaid 默认的 `useMaxWidth: true` 强行缩放,提取 SVG 自然 viewBox 尺寸并按显式像素宽高绘制,
//      放进有限宽高容器(`overflow: auto`) —— 大型架构图/时序图不再被压成蚂蚁字,支持横向与纵向滚动、
//      鼠标拖拽平移、缩放(`−` / `100%` / `+` / `适应`)、源码切换与全屏查看。
//   3. 主题随 `html.dark` 自动重渲(`useSyncExternalStore` + `MutationObserver`,同 XrayHtml.tsx)。
//   4. 安全:`securityLevel: "strict"` + DOMParser 二次剥离 `<script>` 与 `on*` 属性;语法错时静默回落代码块。
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { CodeBlock } from "@/components/CodeBlock";
import { Bar } from "@/components/Skeleton";
import { useIsMobile } from "@/lib/use-mobile";
import {
  MERMAID_ZOOM,
  clampMermaidZoom,
  computeMermaidLayout,
  parseSvgNaturalSize,
  type MermaidSize,
} from "@/lib/notes-media";
import { mono } from "@/lib/styles";

// ── 主题订阅(与 XrayHtml.tsx 同一模式)──
function readDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

function subscribeDark(onChange: () => void): () => void {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}

function useIsDark(): boolean | null {
  return useSyncExternalStore(subscribeDark, readDark, () => null);
}

// ── 全局串行队列:mermaid.initialize / render 共享内部全局配置,并发调用会互相覆盖主题 ──
let renderChain: Promise<void> = Promise.resolve();
let renderSeq = 0;

function enqueueMermaidRender(code: string, dark: boolean, signal: { cancelled: boolean }): Promise<string> {
  return new Promise((resolve, reject) => {
    renderChain = renderChain
      .catch(() => undefined)
      .then(async () => {
        if (signal.cancelled) return;
        const mod = await import("mermaid");
        const mermaid = mod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: dark ? "dark" : "default",
          fontFamily: "'Geist', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif",
          flowchart: { useMaxWidth: false, htmlLabels: true },
          sequence: { useMaxWidth: false },
          gantt: { useMaxWidth: false },
          class: { useMaxWidth: false },
          state: { useMaxWidth: false },
          er: { useMaxWidth: false },
          journey: { useMaxWidth: false },
          timeline: { useMaxWidth: false },
          mindmap: { useMaxWidth: false },
        });
        const id = `xray-mmd-${++renderSeq}`;
        try {
          const { svg } = await mermaid.render(id, code);
          resolve(svg);
        } catch (err) {
          // Mermaid 渲染失败时可能在 body 里残留错误占位容器,顺手清掉
          document.getElementById(`d${id}`)?.remove();
          document.getElementById(id)?.remove();
          reject(err);
        }
      });
  });
}

/** 二次净化 Mermaid 产出的 SVG:剥离任何 script 与 on* 属性,并把顶层宽高设为 100% 交由外层像素盒子控尺寸 */
function prepareSvgElement(rawSvg: string): { element: SVGSVGElement; natural: MermaidSize | null } | null {
  if (typeof DOMParser === "undefined") return null;
  const doc = new DOMParser().parseFromString(rawSvg, "image/svg+xml");
  if (doc.querySelector("parsererror")) return null;
  const root = doc.documentElement;
  if (!root || root.localName.toLowerCase() !== "svg") return null;

  const natural = parseSvgNaturalSize(rawSvg);

  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.localName.toLowerCase();
      if (tag === "script" || tag === "iframe" || tag === "object" || tag === "embed") {
        child.remove();
        continue;
      }
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith("on")) {
          child.removeAttribute(attr.name);
        } else if (
          (name === "href" || name === "xlink:href") &&
          /^\s*javascript:/i.test(attr.value)
        ) {
          child.removeAttribute(attr.name);
        }
      }
      walk(child);
    }
  };
  walk(root);

  for (const attr of Array.from(root.attributes)) {
    if (attr.name.toLowerCase().startsWith("on")) root.removeAttribute(attr.name);
  }

  // 清除 Mermaid 可能写入的 max-width,由外层包装盒以真实像素宽高控制滚动边界
  root.removeAttribute("style");
  root.setAttribute("width", "100%");
  root.setAttribute("height", "100%");
  (root as unknown as SVGSVGElement).style.display = "block";
  (root as unknown as SVGSVGElement).style.maxWidth = "none";

  return { element: root as unknown as SVGSVGElement, natural };
}

const shellStyle: CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: 0,
  marginTop: 14,
  overflow: "hidden",
  background: "var(--bg)",
  boxShadow: "0 1px 0 rgba(0,0,0,0.03)",
};

const headerStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  flexWrap: "wrap",
  padding: "6px 10px 6px 12px",
  background: "var(--bg-panel)",
  borderBottom: "1px solid var(--border)",
};

const toolBtnStyle: CSSProperties = {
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
  justifyContent: "center",
  lineHeight: 1,
};

function MermaidCanvas({
  rawSvg,
  natural,
  zoom,
  maxHeight,
  containerWidth,
}: {
  rawSvg: string;
  natural: MermaidSize | null;
  zoom: number;
  maxHeight: string;
  containerWidth: number;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const svgMountRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);

  const layout = useMemo(() => {
    if (!natural) return null;
    return computeMermaidLayout(natural, containerWidth, zoom);
  }, [natural, containerWidth, zoom]);

  // 通过 DOM 节点导入挂载净化后的 SVG,不经 dangerouslySetInnerHTML
  useEffect(() => {
    const mount = svgMountRef.current;
    if (!mount) return;
    mount.replaceChildren();
    const prepared = prepareSvgElement(rawSvg);
    if (!prepared) return;
    mount.appendChild(document.importNode(prepared.element, true));
  }, [rawSvg]);

  const onMouseDown = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const vp = viewportRef.current;
    if (!vp) return;
    const overflows = vp.scrollWidth > vp.clientWidth + 2 || vp.scrollHeight > vp.clientHeight + 2;
    if (!overflows) return;
    dragOrigin.current = { x: e.clientX, y: e.clientY, sl: vp.scrollLeft, st: vp.scrollTop };
    setDragging(true);
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: MouseEvent) => {
      const vp = viewportRef.current;
      const o = dragOrigin.current;
      if (!vp || !o) return;
      vp.scrollLeft = o.sl - (e.clientX - o.x);
      vp.scrollTop = o.st - (e.clientY - o.y);
    };
    const onUp = () => {
      dragOrigin.current = null;
      setDragging(false);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [dragging]);

  const canScroll = layout ? layout.width > containerWidth - 24 || layout.height > 520 : false;

  return (
    <div
      ref={viewportRef}
      onMouseDown={onMouseDown}
      data-mermaid-viewport=""
      style={{
        width: "100%",
        maxWidth: "100%",
        maxHeight,
        overflow: "auto",
        WebkitOverflowScrolling: "touch",
        padding: 16,
        background: "var(--bg)",
        cursor: dragging ? "grabbing" : canScroll ? "grab" : "default",
        userSelect: dragging ? "none" : "auto",
      }}
    >
      <div
        ref={svgMountRef}
        style={
          layout
            ? {
                width: layout.width,
                height: layout.height,
                margin: layout.width <= containerWidth - 32 ? "0 auto" : "0",
              }
            : { minWidth: "fit-content", margin: "0 auto" }
        }
      />
    </div>
  );
}

export const MermaidBlock = memo(function MermaidBlock({ code }: { code: string }) {
  const dark = useIsDark();
  const mobile = useIsMobile();
  const labelId = useId();
  const shellRef = useRef<HTMLDivElement>(null);

  const [svg, setSvg] = useState<string | null>(null);
  const [natural, setNatural] = useState<MermaidSize | null>(null);
  const [failed, setFailed] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [zoom, setZoom] = useState<number>(MERMAID_ZOOM.default);
  const [modalZoom, setModalZoom] = useState<number>(MERMAID_ZOOM.default);
  const [containerWidth, setContainerWidth] = useState(688);

  useEffect(() => {
    const el = shellRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setContainerWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (dark === null) return;
    const trimmed = code.trim();
    if (!trimmed) {
      setFailed(true);
      return;
    }
    const signal = { cancelled: false };
    setFailed(false);
    enqueueMermaidRender(trimmed, dark, signal)
      .then((rendered) => {
        if (signal.cancelled) return;
        const size = parseSvgNaturalSize(rendered);
        setSvg(rendered);
        setNatural(size);
      })
      .catch(() => {
        if (signal.cancelled) return;
        setFailed(true);
        setSvg(null);
      });
    return () => {
      signal.cancelled = true;
    };
  }, [code, dark]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const layout = useMemo(
    () => (natural ? computeMermaidLayout(natural, containerWidth, zoom) : null),
    [natural, containerWidth, zoom],
  );

  // 语法错误或渲染失败:回落成标准代码块,不破坏阅读流
  if (failed) {
    return <CodeBlock lang="mermaid">{code}</CodeBlock>;
  }

  return (
    <>
      <div ref={shellRef} style={shellStyle} data-mermaid-block="">
        <div style={headerStyle}>
          <span id={labelId} style={{ ...mono(11, 650), color: "var(--text-muted)" }}>
            mermaid
          </span>
          {natural && layout?.isLarge && !showSource && (
            <span style={{ ...mono(10), color: "var(--text-dim)" }}>
              {natural.width}×{natural.height} · 可横纵滚动
            </span>
          )}
          <span style={{ flex: 1 }} />
          {!showSource && svg && (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <button
                type="button"
                aria-label="缩小图表"
                style={toolBtnStyle}
                onClick={() => setZoom((z) => clampMermaidZoom(z - MERMAID_ZOOM.step))}
              >
                −
              </button>
              <button
                type="button"
                aria-label="重置缩放为 100%"
                title="点击重置 100%"
                style={{ ...toolBtnStyle, minWidth: 44 }}
                onClick={() => setZoom(MERMAID_ZOOM.default)}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="放大图表"
                style={toolBtnStyle}
                onClick={() => setZoom((z) => clampMermaidZoom(z + MERMAID_ZOOM.step))}
              >
                +
              </button>
              {layout && layout.fitScale < 0.99 && (
                <button
                  type="button"
                  style={toolBtnStyle}
                  onClick={() => setZoom(layout.fitScale)}
                >
                  适应宽度
                </button>
              )}
            </div>
          )}
          {svg && (
            <button
              type="button"
              style={toolBtnStyle}
              onClick={() => setShowSource((s) => !s)}
            >
              {showSource ? "图表" : "源码"}
            </button>
          )}
          {svg && !showSource && (
            <button
              type="button"
              style={toolBtnStyle}
              onClick={() => {
                setModalZoom(zoom);
                setFullscreen(true);
              }}
            >
              全屏
            </button>
          )}
        </div>

        {showSource ? (
          <pre
            style={{
              margin: 0,
              padding: "12px 14px",
              font: "400 12px/1.7 var(--font-mono)",
              overflow: "auto",
              maxHeight: mobile ? "min(460px, 65vh)" : "min(620px, 72vh)",
            }}
          >
            {code}
          </pre>
        ) : svg ? (
          <MermaidCanvas
            rawSvg={svg}
            natural={natural}
            zoom={zoom}
            maxHeight={mobile ? "min(460px, 65vh)" : "min(620px, 72vh)"}
            containerWidth={containerWidth}
          />
        ) : (
          <div
            aria-busy="true"
            style={{ padding: "18px 16px", display: "flex", flexDirection: "column", gap: 10 }}
          >
            <Bar w="42%" h={11} pulse />
            <Bar w="100%" h={11} />
            <Bar w="76%" h={11} />
          </div>
        )}
      </div>

      {fullscreen && svg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelId}
          onClick={(e) => {
            if (e.target === e.currentTarget) setFullscreen(false);
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 200,
            background: "rgba(0, 0, 0, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: mobile ? 8 : 24,
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              maxWidth: 1400,
              background: "var(--bg)",
              border: "1px solid var(--border)",
              borderRadius: 0,
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div style={headerStyle}>
              <span style={{ ...mono(11, 650), color: "var(--text-muted)" }}>
                mermaid · 全屏预览
              </span>
              {natural && (
                <span style={{ ...mono(10), color: "var(--text-dim)" }}>
                  {natural.width}×{natural.height}
                </span>
              )}
              <span style={{ flex: 1 }} />
              <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <button
                  type="button"
                  style={toolBtnStyle}
                  onClick={() => setModalZoom((z) => clampMermaidZoom(z - MERMAID_ZOOM.step))}
                >
                  −
                </button>
                <button
                  type="button"
                  style={{ ...toolBtnStyle, minWidth: 44 }}
                  onClick={() => setModalZoom(MERMAID_ZOOM.default)}
                >
                  {Math.round(modalZoom * 100)}%
                </button>
                <button
                  type="button"
                  style={toolBtnStyle}
                  onClick={() => setModalZoom((z) => clampMermaidZoom(z + MERMAID_ZOOM.step))}
                >
                  +
                </button>
                <button
                  type="button"
                  style={toolBtnStyle}
                  onClick={() => setFullscreen(false)}
                >
                  关闭
                </button>
              </div>
            </div>
            <div style={{ flex: 1, minHeight: 0, display: "flex" }}>
              <MermaidCanvas
                rawSvg={svg}
                natural={natural}
                zoom={modalZoom}
                maxHeight="100%"
                containerWidth={typeof window !== "undefined" ? Math.min(1360, window.innerWidth - 48) : 1200}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
});
