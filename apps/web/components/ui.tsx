"use client";

import Link from "next/link";
import type { CSSProperties, MouseEvent, ReactNode } from "react";

const ACCENT_BORDER_HOVER = "color-mix(in srgb, var(--accent) 35%, transparent)";

/**
 * v2 次按钮(替代 v1 ghost):`--border`(#E0E1E2) 软底无描边 + `--text` 字,直角 0 / 字重 500。
 * hover 切换为 `--bg-selected` + `--accent` 字 + 钴蓝淡描边;disabled 仅文字降为 `--text-dim`。
 *
 * `disabled` 的三条颜色必须显式写进 style 对象,避免鼠标悬停时变 disabled 残留 hover 态。
 */
export function GhostButton({
  children,
  onClick,
  height = 32,
  style,
  disabled = false,
  title,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  height?: number;
  style?: CSSProperties;
  disabled?: boolean;
  title?: string;
  /** R-MOBILE:供移动端用 `m-hide-narrow` 等类名控制显隐 */
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={className}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
        height, padding: "0 12px", background: "var(--border)",
        // 边框写长写不写简写:与 hover/disabled 覆盖 borderColor 一致,避免 React 报 conflicting property
        borderWidth: 1, borderStyle: "solid", borderColor: "transparent",
        color: "var(--text)",
        borderRadius: 0, fontFamily: "inherit", fontSize: 12, fontWeight: 500,
        cursor: "pointer", whiteSpace: "nowrap", boxSizing: "border-box",
        ...style,
        ...(disabled
          ? { background: "var(--border)", color: "var(--text-dim)", borderColor: "transparent", cursor: "default" }
          : null),
      }}
      onMouseEnter={(e) => {
        if (disabled) return;
        e.currentTarget.style.background = "var(--bg-selected)";
        e.currentTarget.style.color = "var(--accent)";
        e.currentTarget.style.borderColor = ACCENT_BORDER_HOVER;
      }}
      onMouseLeave={(e) => {
        if (disabled) return;
        e.currentTarget.style.background = "var(--border)";
        e.currentTarget.style.color = "var(--text)";
        e.currentTarget.style.borderColor = "transparent";
      }}
    >
      {children}
    </button>
  );
}

/**
 * v2 主按钮:实底反白(`--text` 底 + `--bg-panel` 字,浅色 #000000/#ffffff,深色 #f4f5f6/#1c1c1c),
 * 直角 0 / 字重 500;hover 切换为 `--accent-hover`。用于主入口(FEATURED / 错误出口等)。
 */
export function PrimaryButton({
  children,
  onClick,
  href,
  external = false,
  height = 30,
  style,
  disabled = false,
  title,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  external?: boolean;
  height?: number;
  style?: CSSProperties;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  const baseStyle: CSSProperties = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
    height, padding: "0 12px", background: "var(--text)",
    borderWidth: 1, borderStyle: "solid", borderColor: "var(--text)",
    color: "var(--bg-panel)",
    borderRadius: 0, fontFamily: "inherit", fontSize: 14, fontWeight: 500,
    cursor: "pointer", whiteSpace: "nowrap", boxSizing: "border-box", textDecoration: "none",
    ...style,
    ...(disabled
      ? { background: "var(--border)", color: "var(--text-dim)", borderColor: "transparent", cursor: "default" }
      : null),
  };

  const onEnter = (e: MouseEvent<HTMLElement>) => {
    if (disabled) return;
    e.currentTarget.style.background = "var(--accent-hover)";
    e.currentTarget.style.borderColor = "var(--accent-hover)";
  };
  const onLeave = (e: MouseEvent<HTMLElement>) => {
    if (disabled) return;
    e.currentTarget.style.background = "var(--text)";
    e.currentTarget.style.borderColor = "var(--text)";
  };

  if (href && !disabled) {
    if (external) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          title={title}
          className={className}
          style={baseStyle}
          onMouseEnter={onEnter}
          onMouseLeave={onLeave}
        >
          {children}
        </a>
      );
    }
    return (
      <Link
        href={href}
        title={title}
        className={className}
        style={baseStyle}
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={className}
      style={baseStyle}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      {children}
    </button>
  );
}

/**
 * v2 外链 / 线框按钮:`--bg-panel`(#FFFFFF) 底 + 1px `--border`(#E0E1E2) 发丝线框 + `--text` 字,
 * 直角 0 / 字重 500;hover 切换为 `--bg-hover` + `--accent` 字。
 */
export function ExternalButton({
  children,
  href,
  onClick,
  external = true,
  height = 32,
  style,
  disabled = false,
  title,
  className,
}: {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  external?: boolean;
  height?: number;
  style?: CSSProperties;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  const baseStyle: CSSProperties = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
    height, padding: "0 14px", background: "var(--bg-panel)",
    borderWidth: 1, borderStyle: "solid", borderColor: "var(--border)",
    color: "var(--text)",
    borderRadius: 0, fontFamily: "inherit", fontSize: 12, fontWeight: 500,
    cursor: "pointer", whiteSpace: "nowrap", boxSizing: "border-box", textDecoration: "none",
    ...style,
    ...(disabled
      ? { background: "var(--bg-panel)", color: "var(--text-dim)", borderColor: "var(--border)", cursor: "default" }
      : null),
  };

  const onEnter = (e: MouseEvent<HTMLElement>) => {
    if (disabled) return;
    e.currentTarget.style.background = "var(--bg-hover)";
    e.currentTarget.style.color = "var(--accent)";
    e.currentTarget.style.borderColor = ACCENT_BORDER_HOVER;
  };
  const onLeave = (e: MouseEvent<HTMLElement>) => {
    if (disabled) return;
    e.currentTarget.style.background = "var(--bg-panel)";
    e.currentTarget.style.color = "var(--text)";
    e.currentTarget.style.borderColor = "var(--border)";
  };

  if (href && !disabled) {
    if (external) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          title={title}
          className={className}
          style={baseStyle}
          onMouseEnter={onEnter}
          onMouseLeave={onLeave}
        >
          {children}
        </a>
      );
    }
    return (
      <Link
        href={href}
        title={title}
        className={className}
        style={baseStyle}
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={className}
      style={baseStyle}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      {children}
    </button>
  );
}

/** 描边微徽标(来源/风险/MIT 等,mono 10px,v2 直角 0) */
export function Badge({ color, children, width, className }: { color: string; children: ReactNode; width?: number;
  /** R-MOBILE:移动端类名钩子 */
  className?: string }) {
  return (
    <span
      className={className}
      style={{
        font: "500 10px var(--font-mono)", color, border: `1px solid ${color}`,
        borderRadius: 0, padding: "1px 5px", flex: "none", boxSizing: "border-box",
        width, textAlign: width ? "center" : undefined, display: "inline-block",
      }}
    >
      {children}
    </span>
  );
}
