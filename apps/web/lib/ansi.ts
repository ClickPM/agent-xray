// 移植自 @agegr/pi-web@0.20.0 `lib/ansi.ts`:
// 清洗模型回复与工具输出中可能夹带的终端 ANSI 转义序列与 pi-tui 零宽光标标记,
// 避免网页聊天区出现 `[38;5;5m` 等原始控制序列。

const ANSI_ESCAPE_RE = /\x1B(?:\][^\x07\x1B]*(?:\x07|\x1B\\)|\[[0-?]*[ -/]*[@-~]|[@-Z\\-_])/g;
// pi-tui 零宽 APC 标记(\x1B_pi:c\x07 / \x1B_pi:fc\x07 / \x1B_pi:/fc\x07),不跨行匹配。
export const TUI_CURSOR_MARKER_RE = /\x1B_pi:[^\x07\x1B\n]*(?:\x07|\x1B\\)/g;

export function stripAnsi(text: string): string {
  // 高频调用(流式回复):不含 ESC 时零正则扫描开销。
  if (!text.includes("\x1B")) return text;
  return text.replace(TUI_CURSOR_MARKER_RE, "").replace(ANSI_ESCAPE_RE, "");
}
