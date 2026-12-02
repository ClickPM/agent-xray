"use client";

/**
 * 站点 logo(v2 · spacexsi 设计系统,18×18 栅格):
 * 18px 实底方块 + 斜向白色扫描线 + 右下红色角标(`--signal`)。
 *
 * 与 `app/icon.svg`、`scripts/generate-icons.mjs` 是同一份图形的不同载体,
 * 改图形时三处必须一起改。浅色下为 #000000 方块 + #ffffff 斜线 + #ff1a1a 角标,
 * 深色下通过 `--text` / `--bg-panel` / `--signal` 自动反转。
 */
export function XrayMark({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      style={{ display: "block", flex: "none" }}
    >
      <rect width="18" height="18" fill="var(--text, #000000)" />
      <path d="M4.5 13.5 L13.5 4.5" stroke="var(--bg-panel, #ffffff)" strokeWidth="1.6" />
      <rect x="11" y="11" width="3" height="3" fill="var(--signal, #ff1a1a)" />
    </svg>
  );
}
