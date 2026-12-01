"use client";

// R-NOTES-RICH:Notes 上传 HTML 文件的在线预览组件(docs/security.md §0 第 14 条)。
//
// 安全隔离(所有者裁定:交互沙箱):
//   - 通过同源 fetch 取回 HTML 文本后经 `srcDoc` 装入 `<iframe sandbox="allow-scripts">`
//   - **严禁** `allow-same-origin`:允许演示页里的 JS 交互/图表运行,同时强制落入唯一 opaque origin,
//     拿不到站点 cookie / localStorage / 父页 DOM,也不会触发全站 Caddy `X-Frame-Options: DENY` 拦截。
//   - 直链「新窗口 ↗」指向 `/notes/<series>/<file>`,API 与 Caddy 对它双处下发 `CSP: sandbox allow-scripts`。
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { Bar } from "@/components/Skeleton";
import { useIsMobile } from "@/lib/use-mobile";
import { mono } from "@/lib/styles";

const shellStyle: CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: 7,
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
  borderRadius: 4,
  padding: "1px 6px",
  flex: "none",
};

const actionBtn: CSSProperties = {
  ...mono(11),
  height: 24,
  padding: "0 7px",
  borderRadius: 5,
  border: "1px solid var(--border)",
  background: "var(--bg)",
  color: "var(--text-muted)",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  textDecoration: "none",
  lineHeight: 1,
};

export function HtmlPreview({
  url,
  title,
  previewUrl,
  mode = "inline",
}: {
  /** 原始资源地址:/notes/<series>/<file>.html */
  url: string;
  title: string;
  /** 独立整页预览路由(仅 inline 模式传入) */
  previewUrl?: string;
  mode?: "inline" | "page";
}) {
  const mobile = useIsMobile();
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setHtml(null);
    setError(null);
    fetch(url, { signal: ctrl.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (!ctrl.signal.aborted) setHtml(text);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setError(err instanceof Error ? err.message : "加载失败");
      });
    return () => ctrl.abort();
  }, [url, reloadKey]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const frameHeight =
    mode === "page"
      ? mobile
        ? "min(72vh, 580px)"
        : "max(600px, calc(100vh - 230px))"
      : expanded
        ? 720
        : mobile
          ? 360
          : 480;

  return (
    <>
      <div
        style={{ ...shellStyle, marginTop: mode === "inline" ? 14 : 0 }}
        data-notes-html-preview=""
      >
        <div style={barStyle}>
          <span style={badgeStyle}>HTML</span>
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
          <div style={{ display: "inline-flex", alignItems: "center", gap: 4, flex: "none" }}>
            {mode === "inline" && (
              <button
                type="button"
                style={actionBtn}
                onClick={() => setExpanded((e) => !e)}
              >
                {expanded ? "收起" : "展开"}
              </button>
            )}
            {html !== null && (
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
            {mode === "page" && (
              <a href={url} target="_blank" rel="noreferrer noopener" style={actionBtn}>
                新窗口 ↗
              </a>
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
            <span>HTML 文件加载失败（{error}）</span>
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
        ) : html === null ? (
          <div
            aria-busy="true"
            style={{
              height: typeof frameHeight === "number" ? Math.min(frameHeight, 260) : 260,
              padding: "18px 16px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <Bar w="36%" h={11} pulse />
            <Bar w="100%" h={11} />
            <Bar w="82%" h={11} />
          </div>
        ) : (
          <iframe
            sandbox="allow-scripts"
            srcDoc={html}
            referrerPolicy="no-referrer"
            title={title}
            style={{
              display: "block",
              width: "100%",
              height: frameHeight,
              border: 0,
              background: "#ffffff",
            }}
          />
        )}
      </div>

      {fullscreen && html !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${title} 全屏预览`}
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
              borderRadius: 7,
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div style={barStyle}>
              <span style={badgeStyle}>HTML</span>
              <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text)", flex: 1 }}>
                {title}
              </span>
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
            <iframe
              sandbox="allow-scripts"
              srcDoc={html}
              referrerPolicy="no-referrer"
              title={`${title} 全屏预览`}
              style={{ flex: 1, width: "100%", border: 0, background: "#ffffff" }}
            />
          </div>
        </div>
      )}
    </>
  );
}
