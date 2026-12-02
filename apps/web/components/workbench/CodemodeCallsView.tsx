"use client";

// 移植自 @agegr/pi-web@0.20.0 `components/CodemodeToolView.tsx`:
// 展示 codemode 沙箱脚本内执行的嵌套工具调用列表(状态 / 工具名 / 脱敏入参 / 耗时 / 错误),
// 视觉完全对齐主站 tokens(mono 11 / var(--border) / var(--ok-text) / var(--err-text) / var(--bg-subtle))。
// 不展示任何费用 / 模型信息(维护 R-USAGE / R-LEAK 口径)。

import { useState } from "react";
import type { CodemodeCallView } from "@/lib/types";
import { formatDuration } from "@/lib/trace-view";
import { mono } from "@/lib/styles";

export const CODEMODE_VISIBLE_CALLS = 20;

const STATUS_STYLE: Record<CodemodeCallView["status"], { icon: string; color: string; title: string }> = {
  running: { icon: "…", color: "#e7b008", title: "执行中" },
  ok: { icon: "✓", color: "var(--ok-text)", title: "成功" },
  error: { icon: "✗", color: "var(--err-text)", title: "失败" },
  cancelled: { icon: "⊘", color: "var(--text-dim)", title: "已取消" },
};

export function CodemodeCallsView({
  calls,
  isError,
}: {
  calls: readonly CodemodeCallView[];
  isError: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  if (calls.length === 0) return null;

  const hidden = showAll ? 0 : Math.max(0, calls.length - CODEMODE_VISIBLE_CALLS);
  const shown = hidden > 0 ? calls.slice(hidden) : calls;

  return (
    <div
      style={{
        marginTop: 10,
        paddingTop: 8,
        borderTop: `1px solid ${isError ? "var(--err-border)" : "var(--border)"}`,
        display: "flex",
        flexDirection: "column",
        gap: 4,
        minWidth: 0,
      }}
    >
      <div style={{ ...mono(10, 600), color: "var(--text-dim)", letterSpacing: "0.08em" }}>
        NESTED CALLS ({calls.length})
      </div>
      {hidden > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowAll(true);
          }}
          style={{
            alignSelf: "flex-start",
            padding: 0,
            border: "none",
            background: "none",
            color: "var(--accent)",
            cursor: "pointer",
            ...mono(11),
          }}
        >
          展开更早的 {hidden} 次调用
        </button>
      )}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
        {shown.map((call, idx) => {
          const st = STATUS_STYLE[call.status] ?? STATUS_STYLE.ok;
          return (
            <li key={`${call.name}-${hidden + idx}`} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, minWidth: 0, ...mono(11) }}>
                <span title={st.title} style={{ color: st.color, width: 12, flex: "none", textAlign: "center" }}>
                  {st.icon}
                </span>
                <span style={{ color: "var(--text)", fontWeight: 600, flex: "none" }}>{call.name}</span>
                {call.args && (
                  <span style={{ color: "var(--text-dim)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {call.args}
                  </span>
                )}
                {typeof call.durationMs === "number" && (
                  <span style={{ color: "var(--text-dim)", flex: "none", marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>
                    {formatDuration(call.durationMs)}
                  </span>
                )}
              </div>
              {call.error && (
                <div style={{ ...mono(11), color: "var(--err-text)", paddingLeft: 18, wordBreak: "break-word" }}>
                  {call.error}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
