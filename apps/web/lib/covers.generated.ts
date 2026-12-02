// 生成物，勿手改。由 apps/web/scripts/generate-covers.mjs 自动生成。
// 占位版本：供前置接线与类型检查使用，正式生成物将在全部 18 张封面就绪后替换。

export interface GeneratedCoverEntry {
  readonly src: string;
  readonly thumb: string;
  readonly category: string;
  readonly width: 960;
  readonly height: 540;
}

export interface GeneratedHeroCover {
  readonly src: string;
  readonly width: 1600;
  readonly height: 320;
}

export const HERO_COVER_IMG: GeneratedHeroCover = {
  src: "/covers/hero.webp",
  width: 1600,
  height: 320,
};

export const COVERS: Record<string, GeneratedCoverEntry> = {
  "agent-basics": { src: "/covers/pm-1.webp", thumb: "/covers/pm-1.webp", category: "pm", width: 960, height: 540 },
  "ai-native-engineering": { src: "/covers/pm-2.webp", thumb: "/covers/pm-2.webp", category: "pm", width: 960, height: 540 },
  "content-sharing": { src: "/covers/pm-3.webp", thumb: "/covers/pm-3.webp", category: "pm", width: 960, height: 540 },
  "thariq-column": { src: "/covers/pm-1.webp", thumb: "/covers/pm-1.webp", category: "pm", width: 960, height: 540 },
  "claude-code-harness-in-action": { src: "/covers/pm-2.webp", thumb: "/covers/pm-2.webp", category: "pm", width: 960, height: 540 },
  "claude-code-harness": { src: "/covers/dd-1.webp", thumb: "/covers/dd-1.webp", category: "deep-dive", width: 960, height: 540 },
  "codex-harness": { src: "/covers/dd-2.webp", thumb: "/covers/dd-2.webp", category: "deep-dive", width: 960, height: 540 },
  "deepseek-harness": { src: "/covers/dd-3.webp", thumb: "/covers/dd-3.webp", category: "deep-dive", width: 960, height: 540 },
  pi: { src: "/covers/dd-4.webp", thumb: "/covers/dd-4.webp", category: "deep-dive", width: 960, height: 540 },
  "harness-engineering": { src: "/covers/dd-5.webp", thumb: "/covers/dd-5.webp", category: "deep-dive", width: 960, height: 540 },
  "zed-agent": { src: "/covers/dd-1.webp", thumb: "/covers/dd-1.webp", category: "deep-dive", width: 960, height: 540 },
  "rust-deep-dive": { src: "/covers/eng-1.webp", thumb: "/covers/eng-1.webp", category: "engineering", width: 960, height: 540 },
  "typescript-deep-dive": { src: "/covers/eng-2.webp", thumb: "/covers/eng-2.webp", category: "engineering", width: 960, height: 540 },
  encore: { src: "/covers/eng-3.webp", thumb: "/covers/eng-3.webp", category: "engineering", width: 960, height: 540 },
  "big-tech-blog-archive": { src: "/covers/ft-1.webp", thumb: "/covers/ft-1.webp", category: "frontier", width: 960, height: 540 },
  "ai-blog-index": { src: "/covers/ft-2.webp", thumb: "/covers/ft-2.webp", category: "frontier", width: 960, height: 540 },
  "grok-bot": { src: "/covers/pm-3.webp", thumb: "/covers/pm-3.webp", category: "usage-notes", width: 960, height: 540 },
};
