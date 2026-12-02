"use client";

import Link from "next/link";
import { useState } from "react";
import { GhostButton } from "@/components/ui";
import { RssModal, type RssCat } from "@/components/notes/RssModal";
import { MobilePageBar, MobileBarButton } from "@/components/mobile/MobilePageBar";
import { MobileRssSheet } from "@/components/mobile/MobileRssSheet";
import {
  HERO_COVER_IMG,
  getSeriesCover,
  seriesCardVariant,
  splitSeriesMeta,
} from "@/lib/notes-cover";
import { mono } from "@/lib/styles";

export interface IndexSeries {
  slug: string;
  name: string;
  desc: string;
  meta: string;
}

export interface IndexCategory {
  slug: string;
  name: string;
  dot: string;
  cards: IndexSeries[];
}

export interface IndexLatestItem {
  title: string;
  seriesSlug: string;
  chapterSlug: string;
  updated: string;
}

function RssIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 11a9 9 0 0 1 9 9" />
      <path d="M4 4a16 16 0 0 1 16 16" />
      <circle cx="5" cy="19" r="1" />
    </svg>
  );
}

function EyebrowMark({ accent = false, color }: { accent?: boolean; color?: string }) {
  return (
    <span
      style={{
        width: 12,
        height: 12,
        background: color ?? "var(--accent)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "none",
      }}
    >
      {accent && <span style={{ width: 4, height: 4, background: "#ffffff" }} />}
    </span>
  );
}

function RedTickRule({ marginTop }: { marginTop: number }) {
  return (
    <div style={{ position: "relative", height: 1, background: "var(--border)", marginTop }}>
      <span
        style={{
          position: "absolute",
          left: 0,
          top: -1,
          width: 10,
          height: 2,
          background: "var(--signal)",
        }}
      />
    </div>
  );
}

// 窄屏下 .m-hide-narrow 为 display:none;用于阻止无 loading="lazy" 的桌面首屏图在移动端被 preload scanner 提前拉取
const MOBILE_SKIP_SRC =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export function NotesIndex({
  categories,
  latest,
  rssCats,
}: {
  categories: IndexCategory[];
  latest: IndexLatestItem[];
  rssCats: RssCat[];
}) {
  const [rssOpen, setRssOpen] = useState(false);
  const totalSeries = categories.reduce((sum, c) => sum + c.cards.length, 0);
  const seriesInfo = new Map<string, { name: string; categorySlug: string }>();
  for (const c of categories) {
    for (const s of c.cards) {
      seriesInfo.set(s.slug, { name: s.name, categorySlug: c.slug });
    }
  }

  return (
    <div style={{ flex: 1, minHeight: 0, overflow: "auto" }} className="m-page">
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 32px 72px" }} className="m-page-wrap">
        {/* R-MOBILE / 5c③:顶栏滚过大标题后淡入;collapseTitle 按 .m-h1 测量 */}
        <MobilePageBar
          collapseTitle="Notes"
          right={
            <MobileBarButton label="RSS 订阅" onClick={() => setRssOpen(true)}>
              <RssIcon size={15} />
            </MobileBarButton>
          }
        />

        {/* ──────────── 桌面 2a ──────────── */}
        <div className="m-hide-narrow">
          <div style={{ display: "flex", alignItems: "flex-end", gap: 24 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 14,
                  fontWeight: 500,
                  lineHeight: "16px",
                  color: "var(--accent)",
                }}
              >
                <EyebrowMark accent />
                <span>Notes</span>
              </div>
              <h1
                style={{
                  fontSize: 32,
                  lineHeight: "40px",
                  fontWeight: 500,
                  letterSpacing: "-0.01em",
                  margin: "12px 0 0",
                  color: "var(--text)",
                }}
              >
                研习笔记
              </h1>
              <p style={{ fontSize: 15, lineHeight: "24px", color: "var(--text-muted)", margin: "8px 0 0" }}>
                从产品视角到源码拆解的 harness 工程研习库，全部内容提供 RSS 订阅。
              </p>
            </div>
            <GhostButton
              height={30}
              style={{ padding: "0 10px 0 8px", fontSize: 14, flex: "none" }}
              onClick={() => setRssOpen(true)}
            >
              <RssIcon size={14} />
              <span>RSS</span>
            </GhostButton>
          </div>

          <RedTickRule marginTop={24} />

          {/* Hero 横幅 (248px) */}
          <div
            style={{
              position: "relative",
              height: 248,
              marginTop: 0,
              overflow: "hidden",
              background: "#000000",
            }}
          >
            <picture style={{ display: "contents" }}>
              <source media="(max-width: 768px)" srcSet={MOBILE_SKIP_SRC} />
              <img
                src={HERO_COVER_IMG.src}
                alt=""
                width={HERO_COVER_IMG.width}
                height={HERO_COVER_IMG.height}
                decoding="async"
                fetchPriority="high"
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                }}
              />
            </picture>

            {/* 左下高亮句(真实计数) */}
            <div
              style={{
                position: "absolute",
                left: 0,
                bottom: 24,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 4,
                zIndex: 1,
              }}
            >
              <span
                style={{
                  background: "var(--bg-panel)",
                  color: "var(--text)",
                  padding: "0 8px",
                  fontSize: 20,
                  lineHeight: "32px",
                  fontWeight: 500,
                }}
              >
                {categories.length} 个栏目 · {totalSeries} 个系列，从产品认知读到源码细节。
              </span>
              <span
                style={{
                  background: "var(--bg-panel)",
                  color: "var(--text)",
                  padding: "0 8px",
                  fontSize: 20,
                  lineHeight: "32px",
                  fontWeight: 500,
                }}
              >
                每个栏目一条 RSS，更新即推送。
              </span>
            </div>

            {/* 右下栏目索引块 */}
            {categories.length > 0 && (
              <div
                style={{
                  position: "absolute",
                  right: 0,
                  bottom: 24,
                  width: Math.min(448, Math.max(1, categories.length) * 112),
                  display: "grid",
                  gridTemplateColumns: `repeat(${Math.min(4, categories.length)}, minmax(0, 1fr))`,
                  gap: 1,
                  background: "var(--border)",
                  border: "1px solid var(--border)",
                  zIndex: 1,
                }}
              >
                {categories.slice(0, 4).map((k) => (
                  <a
                    key={k.slug}
                    href={`#cat-${k.slug}`}
                    className="notes-hero-idx"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                      padding: 12,
                      textDecoration: "none",
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 12,
                        color: "var(--text-muted)",
                        minWidth: 0,
                      }}
                    >
                      <span style={{ width: 8, height: 8, background: k.dot, flex: "none" }} />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {k.name}
                      </span>
                    </span>
                    <span
                      style={{
                        ...mono(22, 500),
                        lineHeight: 1,
                        fontVariantNumeric: "tabular-nums",
                        color: "var(--text)",
                      }}
                    >
                      {String(k.cards.length).padStart(2, "0")}
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* 栏目 × 系列图文块 */}
          {categories.map((cat, catIdx) => {
            const isFirstCategory = catIdx === 0;
            const cols =
              cat.cards.length === 2 &&
              cat.cards.every((_, i) => seriesCardVariant(cat.slug, i, cat.cards.length) === "horizontal")
                ? 2
                : 3;
            return (
              <section key={cat.slug} id={`cat-${cat.slug}`} style={{ marginTop: 64 }}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 16 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 14,
                        fontWeight: 500,
                        lineHeight: "16px",
                        color: "var(--text-muted)",
                      }}
                    >
                      <EyebrowMark color={cat.dot} />
                      <span>{cat.slug}</span>
                    </div>
                    <h2
                      style={{
                        fontSize: 24,
                        lineHeight: "32px",
                        fontWeight: 500,
                        margin: "10px 0 0",
                        color: "var(--text)",
                      }}
                    >
                      {cat.name}
                    </h2>
                  </div>
                  <span style={{ ...mono(12, 400), color: "var(--text-dim)" }}>
                    {cat.cards.length} 个系列
                  </span>
                </div>

                <RedTickRule marginTop={16} />

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    gap: 1,
                    background: "var(--border)",
                    border: "1px solid var(--border)",
                    borderTop: 0,
                  }}
                >
                  {cat.cards.map((card, i) => {
                    const variant = seriesCardVariant(cat.slug, i, cat.cards.length);
                    const cover = getSeriesCover({
                      slug: card.slug,
                      name: card.name,
                      categorySlug: cat.slug,
                    });
                    const { chip, updated } = splitSeriesMeta(card.meta);

                    if (variant === "featured") {
                      return (
                        <Link
                          key={card.slug}
                          href={`/notes/${card.slug}`}
                          className="notes-card"
                          style={{
                            gridColumn: "span 2",
                            display: "grid",
                            gridTemplateColumns: "minmax(0, 1.35fr) minmax(0, 1fr)",
                            textDecoration: "none",
                            color: "inherit",
                          }}
                        >
                          <div style={{ position: "relative", minHeight: 300, borderRight: "1px solid var(--border)", overflow: "hidden", background: "#0b1220" }}>
                            <picture style={{ display: "contents" }}>
                              {isFirstCategory && <source media="(max-width: 768px)" srcSet={MOBILE_SKIP_SRC} />}
                              <img
                                src={cover.src}
                                alt=""
                                width={cover.width}
                                height={cover.height}
                                decoding="async"
                                loading={isFirstCategory ? undefined : "lazy"}
                                style={{ position: "absolute", inset: 0, display: "block", width: "100%", height: "100%", objectFit: "cover" }}
                              />
                            </picture>
                            <span
                              style={{
                                position: "absolute",
                                left: 16,
                                top: 16,
                                ...mono(11, 500),
                                lineHeight: "20px",
                                background: "#000000",
                                color: "#ffffff",
                                padding: "0 6px",
                                letterSpacing: "0.04em",
                              }}
                            >
                              FEATURED
                            </span>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", padding: 24, minWidth: 0 }}>
                            <span
                              style={{
                                alignSelf: "flex-start",
                                ...mono(12, 500),
                                lineHeight: "20px",
                                background: "var(--bg-hover)",
                                color: "var(--text)",
                                padding: "0 6px",
                              }}
                            >
                              {chip}
                            </span>
                            <span style={{ fontSize: 22, lineHeight: "30px", fontWeight: 500, marginTop: 14, color: "var(--text)" }}>
                              {card.name}
                            </span>
                            <span style={{ fontSize: 14, lineHeight: "24px", color: "var(--text-muted)", marginTop: 8, flex: 1 }}>
                              {card.desc}
                            </span>
                            <span
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                marginTop: 20,
                                ...mono(11, 400),
                                color: "var(--text-dim)",
                              }}
                            >
                              <span>{updated}</span>
                              <span
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  height: 30,
                                  padding: "0 8px 0 10px",
                                  background: "var(--text)",
                                  color: "var(--bg-panel)",
                                  fontFamily: "var(--font-ui)",
                                  fontSize: 14,
                                  fontWeight: 500,
                                }}
                              >
                                从第 1 章开始读 ›
                              </span>
                            </span>
                          </div>
                        </Link>
                      );
                    }

                    if (variant === "dark") {
                      // 形态 C（engineering 深图压标题）：白底卡片 + 16:9 图左下角黑条白字标题 + 下半白底正文
                      return (
                        <Link
                          key={card.slug}
                          href={`/notes/${card.slug}`}
                          className="notes-card"
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            textDecoration: "none",
                            color: "inherit",
                            minWidth: 0,
                          }}
                        >
                          <div style={{ position: "relative", background: "#000000" }}>
                            <picture style={{ display: "contents" }}>
                              {isFirstCategory && <source media="(max-width: 768px)" srcSet={MOBILE_SKIP_SRC} />}
                              <img
                                src={cover.src}
                                alt=""
                                width={cover.width}
                                height={cover.height}
                                decoding="async"
                                loading={isFirstCategory ? undefined : "lazy"}
                                style={{ display: "block", width: "100%", height: "auto", aspectRatio: "16 / 9", objectFit: "cover" }}
                              />
                            </picture>
                            <span
                              style={{
                                position: "absolute",
                                left: 16,
                                bottom: 16,
                                background: "#000000",
                                color: "#ffffff",
                                fontSize: 16,
                                lineHeight: "28px",
                                fontWeight: 500,
                                padding: "0 8px",
                                outline: "1px solid rgba(255,255,255,0.18)",
                              }}
                            >
                              {card.name}
                            </span>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "16px 20px 18px" }}>
                            <span style={{ fontSize: 13, lineHeight: "22px", color: "var(--text-muted)", flex: 1 }}>
                              {card.desc}
                            </span>
                            <span
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                marginTop: 16,
                                ...mono(11, 400),
                                color: "var(--text-dim)",
                              }}
                            >
                              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span
                                  style={{
                                    fontWeight: 500,
                                    color: "var(--text)",
                                    background: "var(--bg-hover)",
                                    padding: "0 6px",
                                    lineHeight: "20px",
                                  }}
                                >
                                  {chip}
                                </span>
                                {updated}
                              </span>
                              <span style={{ fontFamily: "var(--font-ui)", fontSize: 13, fontWeight: 500, color: "var(--text)" }}>
                                阅读 ›
                              </span>
                            </span>
                          </div>
                        </Link>
                      );
                    }

                    if (variant === "horizontal") {
                      return (
                        <Link
                          key={card.slug}
                          href={`/notes/${card.slug}`}
                          className="notes-card"
                          style={{
                            display: "grid",
                            gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
                            textDecoration: "none",
                            color: "inherit",
                          }}
                        >
                          <div style={{ position: "relative", minHeight: 200, borderRight: "1px solid var(--border)", overflow: "hidden", background: "#0b1220" }}>
                            <picture style={{ display: "contents" }}>
                              {isFirstCategory && <source media="(max-width: 768px)" srcSet={MOBILE_SKIP_SRC} />}
                              <img
                                src={cover.src}
                                alt=""
                                width={cover.width}
                                height={cover.height}
                                decoding="async"
                                loading={isFirstCategory ? undefined : "lazy"}
                                style={{ position: "absolute", inset: 0, display: "block", width: "100%", height: "100%", objectFit: "cover" }}
                              />
                            </picture>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", padding: 20, minWidth: 0 }}>
                            <span
                              style={{
                                alignSelf: "flex-start",
                                ...mono(12, 500),
                                lineHeight: "20px",
                                background: "var(--bg-hover)",
                                color: "var(--text)",
                                padding: "0 6px",
                              }}
                            >
                              {chip}
                            </span>
                            <span style={{ fontSize: 18, lineHeight: "26px", fontWeight: 500, marginTop: 12, color: "var(--text)" }}>
                              {card.name}
                            </span>
                            <span style={{ fontSize: 13, lineHeight: "22px", color: "var(--text-muted)", marginTop: 6, flex: 1 }}>
                              {card.desc}
                            </span>
                            <span
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                marginTop: 16,
                                ...mono(11, 400),
                                color: "var(--text-dim)",
                              }}
                            >
                              <span>{updated}</span>
                              <span style={{ fontFamily: "var(--font-ui)", fontSize: 13, fontWeight: 500, color: "var(--text)" }}>
                                阅读 ›
                              </span>
                            </span>
                          </div>
                        </Link>
                      );
                    }

                    // Variant A · 标准图文块
                    return (
                      <Link
                        key={card.slug}
                        href={`/notes/${card.slug}`}
                        className="notes-card"
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          textDecoration: "none",
                          color: "inherit",
                          minWidth: 0,
                        }}
                      >
                        <picture style={{ display: "contents" }}>
                          {isFirstCategory && <source media="(max-width: 768px)" srcSet={MOBILE_SKIP_SRC} />}
                          <img
                            src={cover.src}
                            alt=""
                            width={cover.width}
                            height={cover.height}
                            decoding="async"
                            loading={isFirstCategory ? undefined : "lazy"}
                            style={{
                              display: "block",
                              width: "100%",
                              height: "auto",
                              aspectRatio: "16 / 9",
                              objectFit: "cover",
                              borderBottom: "1px solid var(--border)",
                            }}
                          />
                        </picture>
                        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "16px 20px 18px" }}>
                          <span
                            style={{
                              alignSelf: "flex-start",
                              ...mono(12, 500),
                              lineHeight: "20px",
                              background: "var(--bg-hover)",
                              color: "var(--text)",
                              padding: "0 6px",
                            }}
                          >
                            {chip}
                          </span>
                          <span style={{ fontSize: 16, lineHeight: "24px", fontWeight: 500, marginTop: 12, color: "var(--text)" }}>
                            {card.name}
                          </span>
                          <span style={{ fontSize: 13, lineHeight: "22px", color: "var(--text-muted)", marginTop: 4, flex: 1 }}>
                            {card.desc}
                          </span>
                          <span
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              marginTop: 16,
                              ...mono(11, 400),
                              color: "var(--text-dim)",
                            }}
                          >
                            <span>{updated}</span>
                            <span style={{ fontFamily: "var(--font-ui)", fontSize: 13, fontWeight: 500, color: "var(--text)" }}>
                              阅读 ›
                            </span>
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {/* 底部「最新」区 */}
          {latest.length > 0 && (
            <div
              style={{
                marginTop: categories.length > 0 ? 0 : 32,
                display: "grid",
                gridTemplateColumns: `120px repeat(${latest.length}, minmax(0, 1fr))`,
                gap: 1,
                background: "var(--border)",
                border: "1px solid var(--border)",
                borderTop: categories.length > 0 ? 0 : "1px solid var(--border)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "0 16px",
                  background: "var(--bg)",
                  ...mono(11, 500),
                  color: "var(--text-muted)",
                  letterSpacing: "0.06em",
                }}
              >
                <span style={{ width: 6, height: 6, background: "var(--signal)", flex: "none" }} />
                <span>最新</span>
              </div>
              {latest.map((item) => {
                const info = seriesInfo.get(item.seriesSlug);
                const latestCover = getSeriesCover({
                  slug: item.seriesSlug,
                  name: info?.name,
                  categorySlug: info?.categorySlug,
                });
                return (
                  <Link
                    key={`${item.seriesSlug}/${item.chapterSlug}`}
                    href={`/notes/${item.seriesSlug}/${item.chapterSlug}`}
                    className="notes-latest-cell"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "12px 16px",
                      textDecoration: "none",
                      minWidth: 0,
                    }}
                  >
                    <img
                      src={latestCover.thumb}
                      alt=""
                      width={64}
                      height={36}
                      decoding="async"
                      loading="lazy"
                      style={{
                      width: 64,
                      height: 36,
                      objectFit: "cover",
                      flex: "none",
                      border: "1px solid var(--border)",
                    }}
                  />
                  <span
                    style={{
                      fontSize: 13,
                      lineHeight: "20px",
                      fontWeight: 500,
                      color: "var(--text)",
                      minWidth: 0,
                      flex: 1,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.title}
                  </span>
                </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* ──────────── 移动 4k / 5c③ ──────────── */}
        <div className="m-show-narrow" style={{ flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }} className="m-page-head">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 500,
                  lineHeight: "16px",
                  color: "var(--accent)",
                  marginBottom: 8,
                }}
              >
                <EyebrowMark accent />
                <span>研习笔记</span>
              </div>
              <div className="m-h1" style={{ fontSize: 34, fontWeight: 500 }}>
                Notes
              </div>
              <div style={{ fontSize: 15, lineHeight: 1.75, color: "var(--text-muted)", marginTop: 6 }} className="m-sub">
                从产品视角到源码拆解的 harness 工程研习库，全部内容提供 RSS 订阅。
              </div>
            </div>
            <div style={{ flex: "none", margin: "5px -7px 0 0" }}>
              <MobileBarButton label="RSS 订阅" onClick={() => setRssOpen(true)}>
                <RssIcon size={15} />
              </MobileBarButton>
            </div>
          </div>

          {categories.map((cat, catIdx) => {
            const lead = cat.cards[0];
            const rest = cat.cards.slice(1);
            if (!lead) return null;
            const leadCover = getSeriesCover({
              slug: lead.slug,
              name: lead.name,
              categorySlug: cat.slug,
            });
            const leadMeta = splitSeriesMeta(lead.meta);

            return (
              <section key={cat.slug}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 8, padding: "0 0 10px" }}>
                  <span style={{ width: 10, height: 10, background: cat.dot, flex: "none", marginBottom: 5 }} />
                  <span style={{ fontSize: 20, lineHeight: "26px", fontWeight: 500, flex: "none", color: "var(--text)" }}>
                    {cat.name}
                  </span>
                  <span style={{ ...mono(11, 400), lineHeight: "20px", color: "var(--text-dim)", flex: 1, minWidth: 0 }}>
                    {cat.slug}
                  </span>
                  <span style={{ ...mono(11, 400), lineHeight: "20px", color: "var(--text-dim)", flex: "none" }}>
                    {cat.cards.length} 个系列
                  </span>
                </div>

                <RedTickRule marginTop={0} />

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 1,
                    background: "var(--border)",
                    border: "1px solid var(--border)",
                    borderTop: 0,
                  }}
                >
                  <Link
                    href={`/notes/${lead.slug}`}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      background: "var(--bg-panel)",
                      textDecoration: "none",
                      color: "inherit",
                    }}
                  >
                    <picture style={{ display: "contents" }}>
                      {catIdx === 0 && <source media="(min-width: 769px)" srcSet={MOBILE_SKIP_SRC} />}
                      <img
                        src={leadCover.src}
                        alt=""
                        width={leadCover.width}
                        height={leadCover.height}
                        decoding="async"
                        loading={catIdx === 0 ? undefined : "lazy"}
                        style={{
                          display: "block",
                          width: "100%",
                          height: "auto",
                          aspectRatio: "16 / 9",
                          objectFit: "cover",
                          borderBottom: "1px solid var(--border)",
                        }}
                      />
                    </picture>
                    <div style={{ display: "flex", flexDirection: "column", padding: "14px 16px 16px" }}>
                      <span
                        style={{
                          alignSelf: "flex-start",
                          ...mono(11, 500),
                          lineHeight: "20px",
                          background: "var(--bg-hover)",
                          color: "var(--text)",
                          padding: "0 6px",
                        }}
                      >
                        {leadMeta.chip}
                      </span>
                      <span style={{ fontSize: 17, lineHeight: "24px", fontWeight: 500, color: "var(--text)", marginTop: 10 }}>
                        {lead.name}
                      </span>
                      <span style={{ fontSize: 14, lineHeight: "22px", color: "var(--text-muted)", marginTop: 4 }}>
                        {lead.desc}
                      </span>
                      <span
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginTop: 12,
                          ...mono(11, 400),
                          color: "var(--text-dim)",
                        }}
                      >
                        <span>{leadMeta.updated}</span>
                        <span style={{ fontFamily: "var(--font-ui)", fontSize: 14, fontWeight: 500, color: "var(--text)" }}>
                          阅读 ›
                        </span>
                      </span>
                    </div>
                  </Link>

                  {rest.map((card) => {
                    const cover = getSeriesCover({
                      slug: card.slug,
                      name: card.name,
                      categorySlug: cat.slug,
                    });
                    const m = splitSeriesMeta(card.meta);
                    return (
                      <Link
                        key={card.slug}
                        href={`/notes/${card.slug}`}
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: 12,
                          minHeight: 76,
                          boxSizing: "border-box",
                          padding: "12px 16px",
                          background: "var(--bg-panel)",
                          textDecoration: "none",
                          color: "inherit",
                        }}
                      >
                        <img
                          src={cover.thumb}
                          alt=""
                          width={96}
                          height={54}
                          decoding="async"
                          loading="lazy"
                          style={{
                            width: 96,
                            height: 54,
                            objectFit: "cover",
                            flex: "none",
                            border: "1px solid var(--border)",
                          }}
                        />
                        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                          <div style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.4, color: "var(--text)" }}>
                            {card.name}
                          </div>
                          <div style={{ fontSize: 13, lineHeight: 1.55, color: "var(--text-muted)" }}>
                            {card.desc}
                          </div>
                          <div style={{ ...mono(11, 400), lineHeight: 1.8, color: "var(--text-dim)" }}>
                            <span style={{ color: "var(--text)", background: "var(--bg-hover)", padding: "0 4px" }}>
                              {m.chip}
                            </span>
                            {m.updated ? ` ${m.updated}` : ""}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <div className="m-hide-narrow">
        <RssModal open={rssOpen} cats={rssCats} onClose={() => setRssOpen(false)} />
      </div>
      <div className="m-show-narrow" style={{ flexDirection: "column" }}>
        <MobileRssSheet open={rssOpen} cats={rssCats} onClose={() => setRssOpen(false)} />
      </div>
    </div>
  );
}
