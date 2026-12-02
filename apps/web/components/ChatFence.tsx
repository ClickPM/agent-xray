"use client";

// R-CARDS / R-CARDS-2 / R-PI-UPGRADE:会话区的围栏渲染器 ——
//   - ` ```xray-card ` / ` ```xray-html ` 围栏的三个出口(骨架 / 组件 / 代码块)与「每轮最多两个组件」硬限;
//   - R-PI-UPGRADE(对齐 pi-web v0.20.0):` ```plantuml ` / ` ```puml ` 默认源码 + 点击按需渲染;
//   - 普通代码块增加主站风格的轻量化「复制」按钮(只影响会话区,Notes / Skills / Source 仍走 CodeBlock.tsx)。
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { fenceUnterminated, parseCard } from "@/lib/xray-card";
import { HTML_LANG, declaredHeight, fenceInfo, htmlWithinLimit } from "@/lib/xray-html";
import { COMPONENT_ATTR } from "@/lib/remark-component-budget";
import { isPlantUmlLang } from "@/lib/plantuml";
import { mono } from "@/lib/styles";
import { codeText, fenceLang, type PreChild } from "@/components/CodeBlock";
import { PlantUmlBlock } from "@/components/PlantUmlBlock";
import { XrayCard, XrayCardSkeleton } from "@/components/XrayCard";
import { XrayHtml, XrayHtmlSkeleton } from "@/components/XrayHtml";

/** R-CARDS:信息卡片围栏的语言标签(` ```xray-card `);回落成代码块时头部条上显示的也是它 */
export const CARD_LANG = "xray-card";

export interface ChatFenceValue {
  /** 整篇正文(围栏未闭合的判据与 info string 都从它上面取) */
  source: string;
  cards: boolean;
  html: boolean;
  streaming: boolean;
  onAsk?: (text: string) => void;
}

const ChatFenceContext = createContext<ChatFenceValue | null>(null);

export function ChatFenceProvider({ value, children }: { value: ChatFenceValue; children: ReactNode }) {
  return <ChatFenceContext.Provider value={value}>{children}</ChatFenceContext.Provider>;
}

const shellStyle: CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: 0,
  marginTop: 14,
  overflow: "hidden",
  boxShadow: "0 1px 0 rgba(0,0,0,0.03)",
};

const headStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "6px 12px",
  background: "var(--bg-panel)",
  borderBottom: "1px solid var(--border)",
};

function ChatCodeBlock({ lang, raw, children }: { lang: string; raw: string; children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return;
    navigator.clipboard.writeText(raw).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      },
      () => {},
    );
  };
  return (
    <div style={shellStyle}>
      <div style={headStyle}>
        <span style={{ ...mono(11, 650), color: "var(--text-muted)", flex: 1 }}>{lang}</span>
        {raw.trim().length > 0 && (
          <button
            type="button"
            onClick={copy}
            style={{
              height: 20,
              padding: "0 7px",
              borderRadius: 0,
              border: "1px solid var(--border)",
              background: "var(--bg)",
              color: copied ? "var(--ok-text)" : "var(--text-muted)",
              fontSize: 10,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {copied ? "已复制" : "复制"}
          </button>
        )}
      </div>
      <pre style={{ margin: 0, padding: "12px 14px", font: "400 12px/1.7 var(--font-mono)", overflow: "auto" }}>
        {children}
      </pre>
    </div>
  );
}

export function ChatFencePre({ children, node }: { children?: ReactNode; node?: unknown }) {
  const ctx = useContext(ChatFenceContext);
  const child = children as PreChild;
  const lang = fenceLang(child);
  const raw = codeText(child?.props?.children);
  const isCard = !!ctx?.cards && lang === CARD_LANG;
  const isHtml = !!ctx?.html && lang === HTML_LANG;

  if (ctx && (isCard || isHtml) && child?.props?.[COMPONENT_ATTR] !== undefined) {
    const line = (node as { position?: { start?: { line?: number } } } | undefined)?.position?.start?.line;
    if (typeof line === "number") {
      if (fenceUnterminated(ctx.source, line)) {
        if (ctx.streaming) {
          return isCard ? (
            <XrayCardSkeleton />
          ) : (
            <XrayHtmlSkeleton declared={declaredHeight(fenceInfo(ctx.source, line))} />
          );
        }
      } else if (isCard) {
        const spec = parseCard(raw);
        if (spec) return <XrayCard spec={spec} onAsk={ctx.onAsk} />;
      } else if (htmlWithinLimit(raw)) {
        return <XrayHtml html={raw} declared={declaredHeight(fenceInfo(ctx.source, line))} />;
      }
    }
  }

  // R-PI-UPGRADE:PlantUML 代码块默认显示源码 + 点击在 plantuml.com 渲染(对齐 pi-web v0.20.0 #1741)
  if (isPlantUmlLang(lang)) {
    return <PlantUmlBlock code={raw.replace(/\n$/, "")} lang={lang} streaming={!!ctx?.streaming} />;
  }

  return (
    <ChatCodeBlock lang={lang} raw={raw.replace(/\n$/, "")}>
      {child?.props?.children}
    </ChatCodeBlock>
  );
}
