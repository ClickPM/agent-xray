"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { markIntroSeen, shouldAutoPlayIntro } from "@/lib/intro-gate";

const INTRO_DURATION_MS = 13000;
const INTRO_AUTO_DONE_MS = INTRO_DURATION_MS + 900;
const INTRO_CLOSE_MS = 650;

interface IntroContextValue {
  isHome: boolean;
  playing: boolean;
  closing: boolean;
  playKey: number;
  close: () => void;
  replay: () => void;
}

const IntroContext = createContext<IntroContextValue | null>(null);

export function useIntro(): IntroContextValue | null {
  return useContext(IntroContext);
}

export function IntroProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const isHome = pathname === "/";

  const [playing, setPlaying] = useState(false);
  const [closing, setClosing] = useState(false);
  const [playKey, setPlayKey] = useState(0);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoTriggeredRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const done = useCallback(() => {
    clearTimer();
    setPlaying(false);
    setClosing(false);
  }, [clearTimer]);

  const arm = useCallback(
    (ms: number) => {
      clearTimer();
      timerRef.current = setTimeout(done, ms);
    },
    [clearTimer, done],
  );

  useEffect(() => {
    if (!isHome) {
      done();
      return;
    }
    if (autoTriggeredRef.current) return;
    autoTriggeredRef.current = true;
    try {
      if (shouldAutoPlayIntro(window.localStorage)) {
        markIntroSeen(window.localStorage);
        setClosing(false);
        setPlaying(true);
        setPlayKey((k) => k + 1);
        arm(INTRO_AUTO_DONE_MS);
      }
    } catch {
      // ignore storage errors
    }
  }, [isHome, arm, done]);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  const close = useCallback(() => {
    if (!playing || closing) return;
    try {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        done();
        return;
      }
    } catch {
      // ignore
    }
    setClosing(true);
    arm(INTRO_CLOSE_MS);
  }, [playing, closing, arm, done]);

  const replay = useCallback(() => {
    clearTimer();
    try {
      markIntroSeen(window.localStorage);
    } catch {
      // ignore
    }
    setClosing(false);
    setPlaying(true);
    setPlayKey((k) => k + 1);
    arm(INTRO_AUTO_DONE_MS);
  }, [clearTimer, arm]);

  const value = useMemo<IntroContextValue>(
    () => ({ isHome, playing, closing, playKey, close, replay }),
    [isHome, playing, closing, playKey, close, replay],
  );

  return <IntroContext.Provider value={value}>{children}</IntroContext.Provider>;
}

const STREAM_EVENTS = [
  "session_start",
  "before_agent_start",
  "context",
  "context_with_system",
  "before_provider_request",
  "LLM",
  "provider_stream_event",
  "tool_call",
  "tool_execution",
  "tool_result",
  "message_update",
  "turn_end",
  "agent_before_settle",
  "agent_end",
  "session_shutdown",
] as const;

const COVER_ROW_1 = [
  "/intro/pm-1.webp",
  "/intro/dd-1.webp",
  "/intro/eng-1.webp",
  "/intro/ft-1.webp",
  "/intro/pm-2.webp",
  "/intro/dd-2.webp",
  "/intro/eng-2.webp",
] as const;

const COVER_ROW_2 = [
  "/intro/dd-3.webp",
  "/intro/ft-2.webp",
  "/intro/pm-3.webp",
  "/intro/dd-4.webp",
  "/intro/eng-3.webp",
  "/intro/dd-5.webp",
  "/intro/pm-1.webp",
] as const;

const SKILL_ROW_1 = [
  ["worktree-round", "自研", true],
  ["encore-api", "精选", false],
  ["codex-review-loop", "自研", true],
  ["pdf", "精选", false],
  ["release-ship", "自研", true],
] as const;

const SKILL_ROW_2 = [
  ["security-review", "精选", false],
  ["notes-publish", "自研", true],
  ["encore-database", "精选", false],
  ["worktree-round", "自研", true],
  ["encore-testing", "精选", false],
] as const;

const SKILL_ROW_3 = [
  ["encore-testing", "精选", false],
  ["release-ship", "自研", true],
  ["pdf", "精选", false],
  ["codex-review-loop", "自研", true],
  ["security-review", "精选", false],
] as const;

const MONO_FONT = "var(--font-mono)";
const UI_FONT = "var(--font-ui)";

const chipDimStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  height: 28,
  padding: "0 10px",
  boxSizing: "border-box",
  border: "1px solid rgba(255,255,255,0.16)",
  background: "rgba(0,0,0,0.55)",
  font: `400 12px ${MONO_FONT}`,
  color: "#a9b2bc",
};

const chipLitStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  height: 28,
  padding: "0 10px",
  boxSizing: "border-box",
  border: "1px solid #0055ff",
  background: "#0055ff",
  font: `500 12px ${MONO_FONT}`,
  color: "#ffffff",
};

const skillCardStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  height: 32,
  padding: "0 12px",
  flex: "none",
  border: "1px solid rgba(255,255,255,0.16)",
  background: "rgba(0,0,0,0.6)",
  font: `400 13px ${MONO_FONT}`,
};

function SkillBadge({ label, own }: { label: string; own: boolean }) {
  return (
    <span
      style={{
        font: `500 10px/16px ${MONO_FONT}`,
        color: own ? "#6d9bff" : "#a9b2bc",
        boxShadow: `inset 0 0 0 1px ${own ? "#6d9bff" : "#7d8187"}`,
        padding: "0 5px",
      }}
    >
      {label}
    </span>
  );
}

export function IntroBannerSlot() {
  const ctx = useIntro();
  if (!ctx || !ctx.isHome || !ctx.playing) return null;

  const { closing, playKey, close } = ctx;

  return (
    <section
      key={playKey}
      className={closing ? "xi closing" : "xi"}
      id="xi"
      aria-label="Agent X-Ray 开场介绍"
      style={{
        position: "relative",
        flex: "none",
        height: 256,
        overflow: "hidden",
        background: "#000000",
        color: "#ffffff",
        borderBottom: "1px solid #000000",
        animation: "var(--xi-band)",
      }}
    >
      {/* L0 · 远景: 粒子波(最慢,贯穿五幕) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: -12,
          bottom: -12,
          left: 0,
          width: "130%",
          animation: "var(--xi-far)",
        }}
      >
        <img
          src="/intro/panel.webp"
          alt=""
          style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", opacity: 0.9 }}
        />
      </div>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(90deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.6) 50%, rgba(0,0,0,0.25) 100%)",
        }}
      />

      {/* L1 · 中景: 每一幕自己的画面(中速) */}
      <div className="xi-mid-layer" style={{ position: "absolute", inset: 0, animation: "var(--xi-mid)" }}>
        {/* 第 1 幕: 四块导航方格 */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "60%",
            right: 24,
            top: 72,
            opacity: 0,
            animation: "xiM1 13s linear both",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 1,
              background: "rgba(255,255,255,0.16)",
              border: "1px solid rgba(255,255,255,0.16)",
              animation: "xiD1 13s linear both",
            }}
          >
            {[
              ["01", "Runtime", "对话 + 内核"],
              ["02", "Notes", "研习笔记"],
              ["03", "Skills", "技能库"],
              ["04", "Source", "本站源码"],
            ].map(([num, title, desc]) => (
              <div
                key={num}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  padding: 12,
                  background: "rgba(0,0,0,0.6)",
                  height: 64,
                  boxSizing: "border-box",
                }}
              >
                <span style={{ font: `500 11px ${MONO_FONT}`, color: "#7d8187" }}>{num}</span>
                <span style={{ fontSize: 15, fontWeight: 500 }}>
                  {title}{" "}
                  <span style={{ fontSize: 12, fontWeight: 400, color: "#a9b2bc" }}>{desc}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 第 2 幕: 事件流 + 红色 X 光扫描线 */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            opacity: 0,
            animation: "xiM2 13s linear both",
          }}
        >
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 22, height: 28 }}>
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                display: "flex",
                gap: 8,
                whiteSpace: "nowrap",
                animation: "xiStream 13s linear both",
              }}
            >
              {STREAM_EVENTS.map((ev) => (
                <span key={`dim-${ev}`} style={chipDimStyle}>
                  <span style={{ color: "#7d8187" }}>○</span>
                  {ev}
                </span>
              ))}
            </div>
            <div style={{ position: "absolute", inset: 0, clipPath: "inset(0 38% 0 0)" }}>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  display: "flex",
                  gap: 8,
                  whiteSpace: "nowrap",
                  animation: "xiStream 13s linear both",
                }}
              >
                {STREAM_EVENTS.map((ev) => (
                  <span key={`lit-${ev}`} style={chipLitStyle}>
                    <span>✓</span>
                    {ev}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: "62%",
              width: 1,
              background: "#ff1a1a",
              boxShadow: "0 0 18px 2px rgba(255,26,26,0.45)",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 64,
              left: "62%",
              marginLeft: 8,
              font: `500 10px ${MONO_FONT}`,
              letterSpacing: "0.1em",
              color: "#ff1a1a",
            }}
          >
            X-RAY · LIVE
          </div>
        </div>

        {/* 第 3 幕: Notes 封面双行错位滚动 */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "58%",
            right: 0,
            top: 64,
            bottom: 20,
            overflow: "hidden",
            opacity: 0,
            animation: "xiM3 13s linear both",
          }}
        >
          <div style={{ display: "flex", gap: 8, animation: "xiDL 13s linear both" }}>
            {COVER_ROW_1.map((src, idx) => (
              <img
                key={`r1-${idx}`}
                src={src}
                alt=""
                style={{
                  width: 136,
                  height: 76,
                  objectFit: "cover",
                  flex: "none",
                  border: "1px solid rgba(255,255,255,0.16)",
                }}
              />
            ))}
          </div>
          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 8,
              marginLeft: -72,
              animation: "xiDR 13s linear both",
            }}
          >
            {COVER_ROW_2.map((src, idx) => (
              <img
                key={`r2-${idx}`}
                src={src}
                alt=""
                style={{
                  width: 136,
                  height: 76,
                  objectFit: "cover",
                  flex: "none",
                  border: "1px solid rgba(255,255,255,0.16)",
                }}
              />
            ))}
          </div>
        </div>

        {/* 第 4 幕: Skills 卡片墙 */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "58%",
            right: 0,
            top: 60,
            bottom: 20,
            overflow: "hidden",
            opacity: 0,
            animation: "xiM4 13s linear both",
          }}
        >
          <div style={{ display: "flex", gap: 8, animation: "xiDL 13s linear both" }}>
            {SKILL_ROW_1.map(([name, badge, own], idx) => (
              <span key={`s1-${idx}`} style={skillCardStyle}>
                {name}
                <SkillBadge label={badge} own={own} />
              </span>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 8,
              marginLeft: -120,
              animation: "xiDR 13s linear both",
            }}
          >
            {SKILL_ROW_2.map(([name, badge, own], idx) => (
              <span key={`s2-${idx}`} style={skillCardStyle}>
                {name}
                <SkillBadge label={badge} own={own} />
              </span>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 8,
              marginLeft: -40,
              animation: "xiDL 13s linear both",
            }}
          >
            {SKILL_ROW_3.map(([name, badge, own], idx) => (
              <span key={`s3-${idx}`} style={skillCardStyle}>
                {name}
                <SkillBadge label={badge} own={own} />
              </span>
            ))}
          </div>
          <div style={{ marginTop: 12, font: `400 12px ${MONO_FONT}`, color: "#7d8187" }}>
            → Claude Code / Codex
          </div>
        </div>

        {/* 第 5 幕: 源码只读窗 */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: "60%",
            right: 24,
            top: 64,
            bottom: 20,
            opacity: 0,
            animation: "xiM5 13s linear both",
          }}
        >
          <div
            style={{
              height: "100%",
              display: "flex",
              flexDirection: "column",
              background: "#121212",
              border: "1px solid rgba(255,255,255,0.14)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                height: 28,
                flex: "none",
                padding: "0 12px",
                borderBottom: "1px solid rgba(255,255,255,0.1)",
                font: `400 11px ${MONO_FONT}`,
                color: "#a9b2bc",
              }}
            >
              <span>apps/api/agent/loop.ts</span>
              <span>be6c074 · 294 个文件</span>
            </div>
            <div style={{ flex: 1, minHeight: 0, overflow: "hidden", padding: "8px 12px" }}>
              <div
                style={{
                  font: `400 11px/18px ${MONO_FONT}`,
                  color: "#d5d9e2",
                  animation: "xiCode 13s linear both",
                }}
              >
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>1</span>
                  <span>
                    <span style={{ color: "#7d8187" }}>
                      {"// loop.ts —— agent loop 本体:一个 while,没有调度器也没有状态机。"}
                    </span>
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>2</span>
                  <span>
                    <span style={{ color: "#6d9bff" }}>import</span> {"{ callModel }"}{" "}
                    <span style={{ color: "#6d9bff" }}>from</span>{" "}
                    <span style={{ color: "#4ade80" }}>&quot;./provider&quot;</span>;
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>3</span>
                  <span>
                    <span style={{ color: "#6d9bff" }}>import</span> {"{ tools, runTool }"}{" "}
                    <span style={{ color: "#6d9bff" }}>from</span>{" "}
                    <span style={{ color: "#4ade80" }}>&quot;./tools&quot;</span>;
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>4</span>
                  <span> </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>5</span>
                  <span>
                    <span style={{ color: "#6d9bff" }}>export async function</span> runTurn(messages: Message[], emit: Emit) {"{"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>6</span>
                  <span>
                    {"  "}
                    <span style={{ color: "#6d9bff" }}>let</span> steps = 0;
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>7</span>
                  <span>
                    {"  "}
                    <span style={{ color: "#6d9bff" }}>while</span> (steps++ &lt; MAX_STEPS) {"{"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>8</span>
                  <span>
                    {"    "}
                    <span style={{ color: "#6d9bff" }}>const</span> res ={" "}
                    <span style={{ color: "#6d9bff" }}>await</span> callModel(messages, tools, emit);
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>9</span>
                  <span>
                    {"    "}
                    <span style={{ color: "#6d9bff" }}>if</span> (res.toolCalls.length === 0) {"{"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>10</span>
                  <span>
                    {"      "}emit({"{"} type: <span style={{ color: "#4ade80" }}>&quot;turn_end&quot;</span>, tokens: res.usage.total {"}"});
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>11</span>
                  <span>
                    {"      "}
                    <span style={{ color: "#6d9bff" }}>return</span> res.text;
                  </span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>12</span>
                  <span>{"    }"}</span>
                </div>
                <div style={{ display: "flex", gap: 12, whiteSpace: "pre" }}>
                  <span style={{ width: 18, textAlign: "right", color: "#474747", flex: "none" }}>13</span>
                  <span>
                    <span style={{ color: "#7d8187" }}>{"    // 工具结果按原顺序回灌,模型下一轮才看得到。"}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* L2 · 近景: 五幕文案(最快) */}
      <div
        className="xi-near-layer"
        style={{
          position: "absolute",
          left: 32,
          top: 28,
          width: "min(54%, 760px)",
          height: 180,
          animation: "var(--xi-near)",
        }}
      >
        <div style={{ position: "absolute", inset: 0, animation: "xiS1 13s linear both" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              fontWeight: 500,
              lineHeight: "16px",
              color: "#ffffff",
            }}
          >
            <span
              style={{
                width: 12,
                height: 12,
                background: "#0055ff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flex: "none",
              }}
            >
              <span style={{ width: 4, height: 4, background: "#ffffff" }} />
            </span>
            Agent X-Ray
          </div>
          <div
            className="xi-hero-title"
            style={{
              marginTop: 14,
              fontSize: 40,
              lineHeight: "48px",
              fontWeight: 500,
              letterSpacing: "-0.01em",
            }}
          >
            给 agent 拍一张 X 光片。
          </div>
          <div
            style={{
              marginTop: 14,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 4,
              animation: "xiL1 13s linear both",
            }}
          >
            <span className="xi-sub-line" style={{ background: "#272727", fontSize: 17, lineHeight: "28px", padding: "0 8px" }}>
              本站本身就是一件作品:Runtime 里的每一条事件轨迹,
            </span>
            <span className="xi-sub-line" style={{ background: "#272727", fontSize: 17, lineHeight: "28px", padding: "0 8px" }}>
              都来自背后真实运行的 agent 内核。
            </span>
          </div>
        </div>

        <div style={{ position: "absolute", inset: 0, opacity: 0, animation: "xiS2 13s linear both" }}>
          <div style={{ font: `500 11px ${MONO_FONT}`, letterSpacing: "0.08em", color: "#a9b2bc" }}>
            01 · RUNTIME
          </div>
          <div
            className="xi-act-title"
            style={{
              marginTop: 14,
              fontSize: 32,
              lineHeight: "40px",
              fontWeight: 500,
              letterSpacing: "-0.01em",
            }}
          >
            和 agent 说点什么,看它的内核如何运转。
          </div>
          <div
            style={{
              marginTop: 14,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 4,
              animation: "xiL2 13s linear both",
            }}
          >
            <span className="xi-sub-line" style={{ background: "#272727", fontSize: 17, lineHeight: "28px", padding: "0 8px" }}>
              对话进行时,内核的每一步都在右侧实时亮起。
            </span>
          </div>
        </div>

        <div style={{ position: "absolute", inset: 0, opacity: 0, animation: "xiS3 13s linear both" }}>
          <div style={{ font: `500 11px ${MONO_FONT}`, letterSpacing: "0.08em", color: "#a9b2bc" }}>
            02 · NOTES
          </div>
          <div
            className="xi-act-title"
            style={{
              marginTop: 14,
              fontSize: 32,
              lineHeight: "40px",
              fontWeight: 500,
              letterSpacing: "-0.01em",
            }}
          >
            研习笔记:从产品视角读到源码拆解。
          </div>
          <div
            style={{
              marginTop: 14,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 4,
              animation: "xiL3 13s linear both",
            }}
          >
            <span className="xi-sub-line" style={{ background: "#272727", fontSize: 17, lineHeight: "28px", padding: "0 8px" }}>
              4 个栏目 · 13 个系列 · 全部提供 RSS 订阅
            </span>
          </div>
        </div>

        <div style={{ position: "absolute", inset: 0, opacity: 0, animation: "xiS4 13s linear both" }}>
          <div style={{ font: `500 11px ${MONO_FONT}`, letterSpacing: "0.08em", color: "#a9b2bc" }}>
            03 · SKILLS
          </div>
          <div
            className="xi-act-title"
            style={{
              marginTop: 14,
              fontSize: 32,
              lineHeight: "40px",
              fontWeight: 500,
              letterSpacing: "-0.01em",
            }}
          >
            反复用到的 skill,一条命令装进 Claude Code / Codex。
          </div>
          <div
            style={{
              marginTop: 14,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 4,
              animation: "xiL4 13s linear both",
            }}
          >
            <span className="xi-sub-line" style={{ background: "#272727", fontSize: 17, lineHeight: "28px", padding: "0 8px" }}>
              自己写的与精选的第三方,每个都能看目录、读文件。
            </span>
          </div>
        </div>

        <div style={{ position: "absolute", inset: 0, opacity: 0, animation: "xiS5 13s linear both" }}>
          <div style={{ font: `500 11px ${MONO_FONT}`, letterSpacing: "0.08em", color: "#a9b2bc" }}>
            04 · SOURCE
          </div>
          <div
            className="xi-act-title"
            style={{
              marginTop: 14,
              fontSize: 32,
              lineHeight: "40px",
              fontWeight: 500,
              letterSpacing: "-0.01em",
            }}
          >
            本站源码,只读公开。
          </div>
          <div
            style={{
              marginTop: 14,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 4,
              animation: "xiL5 13s linear both",
            }}
          >
            <span className="xi-sub-line" style={{ background: "#272727", fontSize: 17, lineHeight: "28px", padding: "0 8px" }}>
              左边点文件,右边看内容 · MIT
            </span>
          </div>
        </div>
      </div>

      {/* 控制: 五段进度 + 跳过 / 开始对话 */}
      <div
        className="xi-controls"
        style={{
          position: "absolute",
          right: 24,
          top: 20,
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <div aria-hidden="true" style={{ display: "flex", gap: 4 }}>
          {["xiP1", "xiP2", "xiP3", "xiP4", "xiP5"].map((anim) => (
            <span
              key={anim}
              className="xi-prog-seg"
              style={{
                width: 24,
                height: 2,
                background: "rgba(255,255,255,0.2)",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "#ffffff",
                  transformOrigin: "left",
                  animation: `${anim} 13s linear both`,
                }}
              />
            </span>
          ))}
        </div>
        <button
          type="button"
          id="xi-skip"
          onClick={close}
          className="xi-btn-dark"
          style={{
            height: 30,
            padding: "0 10px",
            border: 0,
            background: "#272727",
            color: "#ffffff",
            font: `500 14px ${UI_FONT}`,
            cursor: "pointer",
          }}
        >
          跳过
        </button>
        <button
          type="button"
          id="xi-start"
          onClick={close}
          className="xi-btn-light"
          style={{
            height: 30,
            padding: "0 8px 0 10px",
            border: 0,
            background: "#ffffff",
            color: "#000000",
            font: `500 14px ${UI_FONT}`,
            cursor: "pointer",
          }}
        >
          开始对话 ›
        </button>
      </div>
    </section>
  );
}

export function IntroReplayButton() {
  const ctx = useIntro();
  if (!ctx || !ctx.isHome || ctx.playing) return null;
  return (
    <button type="button" id="xi-replay" onClick={ctx.replay}>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
        <path d="M2 1 L9 5 L2 9 Z" fill="currentColor" />
      </svg>
      重播开场
    </button>
  );
}

export function MobileIntroReplayButton() {
  const ctx = useIntro();
  if (!ctx || !ctx.isHome || ctx.playing) return null;
  return (
    <button
      type="button"
      className="m-tap"
      aria-label="重播开场"
      onClick={ctx.replay}
      style={{
        width: 36,
        height: 44,
        flex: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "var(--text-muted)",
        background: "none",
        border: "none",
        padding: 0,
      }}
    >
      <svg width="12" height="12" viewBox="0 0 10 10" aria-hidden="true">
        <path d="M2 1 L9 5 L2 9 Z" fill="currentColor" />
      </svg>
    </button>
  );
}
