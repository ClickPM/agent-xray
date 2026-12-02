"use client";

// 移植自 @agegr/pi-web@0.20.0 `components/PlantUmlBlock.tsx`:
// 默认只渲染源码(不发任何外部请求);点击「在 plantuml.com 渲染」后编码 URL 并以
// `<img referrerPolicy="no-referrer">` 展示,支持点击放大查看与切回源码。
// 视觉细节(圆角 7px / 1px var(--border) / var(--bg-panel) / var(--accent) / var(--font-mono))
// 全部对齐主站 tokens(app/globals.css)。

import { useEffect, useState } from "react";
import { plantUmlSvgUrl } from "@/lib/plantuml";
import { mono } from "@/lib/styles";

type PlantUmlResult =
  | { code: string; status: "ready"; url: string }
  | { code: string; status: "tooLong" }
  | { code: string; status: "failed" };

export function PlantUmlBlock({
  code,
  lang,
  streaming = false,
}: {
  code: string;
  lang: string;
  streaming?: boolean;
}) {
  const [previewVisible, setPreviewVisible] = useState(false);
  const [result, setResult] = useState<PlantUmlResult | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  const current = result?.code === code ? result : null;

  useEffect(() => {
    if (!previewVisible || current) return;
    let cancelled = false;
    setLoaded(false);
    setImgError(false);
    plantUmlSvgUrl(code).then(
      (url) => {
        if (cancelled) return;
        setResult(url ? { code, status: "ready", url } : { code, status: "tooLong" });
      },
      () => {
        if (!cancelled) setResult({ code, status: "failed" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [code, current, previewVisible]);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomOpen]);

  const canRender = !streaming && code.trim().length > 0;

  return (
    <div style={{ marginTop: 14, border: "1px solid var(--border)", borderRadius: 7, overflow: "hidden", background: "var(--bg)" }}>
      <div
        style={{
          padding: "5px 10px",
          background: "var(--bg-panel)",
          borderBottom: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span style={{ ...mono(10, 600), color: "var(--text-dim)", textTransform: "uppercase" }}>{lang || "plantuml"}</span>
        {canRender && (
          <button
            type="button"
            onClick={() => setPreviewVisible((v) => !v)}
            style={{
              height: 22,
              padding: "0 8px",
              borderRadius: 5,
              border: "1px solid var(--border)",
              background: "var(--bg)",
              color: previewVisible ? "var(--text-muted)" : "var(--accent)",
              fontSize: 11,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {previewVisible ? "查看源码" : "在 plantuml.com 渲染"}
          </button>
        )}
      </div>

      {!previewVisible ? (
        <pre
          style={{
            margin: 0,
            padding: "11px 13px",
            background: "var(--bg)",
            ...mono(12),
            lineHeight: 1.65,
            overflowX: "auto",
          }}
        >
          <code>{code}</code>
        </pre>
      ) : (
        <div style={{ padding: 14, background: "var(--bg)", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          {!current && <div style={{ fontSize: 12, color: "var(--text-dim)" }}>正在编码 PlantUML 图表…</div>}
          {current?.status === "tooLong" && (
            <div style={{ fontSize: 12, color: "var(--err-text)" }}>图表源码超过 PlantUML URL 长度上限（6000 字节），请查看源码。</div>
          )}
          {(current?.status === "failed" || imgError) && (
            <div style={{ fontSize: 12, color: "var(--err-text)" }}>PlantUML 渲染失败，请检查语法或稍后重试。</div>
          )}
          {current?.status === "ready" && !imgError && (
            <>
              {!loaded && <div style={{ fontSize: 12, color: "var(--text-dim)" }}>正在从 plantuml.com 加载 SVG…</div>}
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                title="点击放大查看"
                style={{
                  display: loaded ? "block" : "none",
                  border: "none",
                  background: "transparent",
                  padding: 0,
                  cursor: "zoom-in",
                  maxWidth: "100%",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={current.url}
                  alt="PlantUML 图表"
                  referrerPolicy="no-referrer"
                  onLoad={() => setLoaded(true)}
                  onError={() => setImgError(true)}
                  style={{ maxWidth: "100%", height: "auto", display: "block", borderRadius: 4, background: "#ffffff", padding: 6 }}
                />
              </button>
            </>
          )}
        </div>
      )}

      {zoomOpen && current?.status === "ready" && (
        <div
          role="dialog"
          aria-label="PlantUML 放大预览"
          onClick={() => setZoomOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgba(0, 0, 0, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: "92vw",
              maxHeight: "88vh",
              overflow: "auto",
              background: "var(--bg)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span style={{ ...mono(11, 600), color: "var(--text-muted)" }}>PLANTUML PREVIEW</span>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                style={{
                  height: 24,
                  padding: "0 8px",
                  borderRadius: 5,
                  border: "1px solid var(--border)",
                  background: "var(--bg-panel)",
                  color: "var(--text-muted)",
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                关闭 (Esc)
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.url}
              alt="PlantUML 图表"
              referrerPolicy="no-referrer"
              style={{ maxWidth: "100%", height: "auto", display: "block", background: "#ffffff", borderRadius: 6, padding: 8 }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
