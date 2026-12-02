"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import { XrayMark } from "@/components/XrayMark";
import { IntroReplayButton } from "@/components/IntroBanner";
import { TABS, type TabKey } from "@/lib/tabs";

function ThemeToggle() {
  return (
    <button
      aria-label="切换主题"
      onClick={() => {
        const dark = document.documentElement.classList.toggle("dark");
        try {
          localStorage.setItem("xray-theme", dark ? "dark" : "light");
        } catch {}
      }}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: 28, height: 28, color: "var(--text-muted)", borderRadius: 0,
        cursor: "pointer", background: "none", border: "none", padding: 0,
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-hover)"; e.currentTarget.style.color = "var(--accent)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = "none"; e.currentTarget.style.color = "var(--text-muted)"; }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    </button>
  );
}

/**
 * v2 纸面导航条(画板 1a / 2a / DS 02):
 * 44px 高、`--bg`(paper) 底 + 发丝线底边;18px 几何标 + 字重 500 字标;
 * 中间纯文字 tab(无外框/无圆角,选中 = `--border` slate 软底 + 500,未选 = `--text-muted`,hover = `--accent` 钴蓝)。
 *
 * R-TABS:`visible` 是本次渲染要露出来的 tab(由 `(site)/layout.tsx` 服务端取好传进来)。
 */
export function GlobalNav({ visible }: { visible: readonly TabKey[] }) {
  const pathname = usePathname() ?? "/";
  const tabs = TABS.filter((t) => visible.includes(t.key));
  return (
    <div
      className="m-hide-narrow"
      style={{
        height: 44, flex: "none", display: "flex", alignItems: "center",
        padding: "0 20px", borderBottom: "1px solid var(--border)",
        background: "var(--bg)", boxSizing: "border-box",
      }}
    >
      <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8 }}>
        <XrayMark size={18} />
        <div style={{ fontSize: 15, fontWeight: 500, letterSpacing: "-0.01em" }}>Agent X-Ray</div>
      </div>
      <div style={{ display: "flex", gap: 2 }}>
        {tabs.map((t) => {
          const active = t.match(pathname);
          const style: CSSProperties = {
            fontSize: 13, padding: "5px 10px", borderRadius: 0,
            color: active ? "var(--text)" : "var(--text-muted)",
            fontWeight: active ? 500 : 400,
            background: active ? "var(--border)" : "transparent",
            border: "1px solid transparent",
            textDecoration: "none",
          };
          return (
            <Link
              key={t.key}
              href={t.href}
              style={style}
              onMouseEnter={(e) => {
                if (!active) e.currentTarget.style.color = "var(--accent)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = active ? "var(--text)" : "var(--text-muted)";
              }}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
      <div style={{ flex: 1, display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 4 }}>
        <IntroReplayButton />
        <ThemeToggle />
      </div>
    </div>
  );
}
