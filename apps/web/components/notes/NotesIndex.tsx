"use client";

import Link from "next/link";
import { useState } from "react";
import { GhostButton } from "@/components/ui";
import { RssModal, type RssCat } from "@/components/notes/RssModal";
import { MobilePageBar, MobileBarButton } from "@/components/mobile/MobilePageBar";
import {
  HERO_COVER,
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
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <span
              style={{
                width: 12,
                height: 12,
                background: "var(--accent)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flex: "none",
              }}
            >
              <span style={{ width: 4, height: 4, background: "#ffffff" }} />
            </span>
            <span style={{ fontSize: 14, fontWeight: 500, color: "var(--text)" }}>Notes</span>
          </div>

          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1
                style={{
                  fontSize: 32,
                  lineHeight: "40px",
                  fontWeight: 500,
                  letterSpacing: "-0.01em",
                  margin: 0,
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
              style={{ padding: "0 10px 0 8px", fontSize: 14, flex: "none", marginTop: 4 }}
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
              marginTop: 24,
              overflow: "hidden",
              background: "#000000",
              border: "1px solid var(--border)",
            }}
          >
            <img
              src={HERO_COVER}
              alt=""
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                display: "block",
              }}
            />

            {/* 左下高亮句(真实计数) */}
            <div
              style={{
                position: "absolute",
                left: 20,
                bottom: 20,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 6,
                zIndex: 1,
              }}
            >
              <span
                style={{
                  background: "var(--bg-panel)",
                  color: "var(--text)",
                  padding: "3px 8px",
                  fontSize: 14,
                  lineHeight: "22px",
                  fontWeight: 500,
                }}
              >
                {categories.length} 个栏目 · {totalSeries} 个系列，从产品认知读到源码细节。
              </span>
              <span
                style={{
                  background: "var(--bg-panel)",
                  color: "var(--text)",
                  padding: "3px 8px",
                  fontSize: 14,
                  lineHeight: "22px",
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
                  right: 20,
                  bottom: 20,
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
                      gap: 4,
                      padding: "10px 12px",
                      textDecoration: "none",
                      minWidth: 0,
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <span style={{ ...mono(11, 500), color: "var(--text-dim)" }}>
                        {String(k.cards.length).padStart(2, "0")}
                      </span>
                      <span style={{ width: 6, height: 6, background: k.dot, flex: "none" }} />
                    </span>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 500,
                        color: "var(--text)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {k.name}
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* 栏目 × 系列图文块 */}
          {categories.map((cat) => {
            const cols =
              cat.cards.length === 2 &&
              cat.cards.every((_, i) => seriesCardVariant(cat.slug, i, cat.cards.length) === "horizontal")
                ? 2
                : 3;
            return (
              <section key={cat.slug} id={`cat-${cat.slug}`} style={{ marginTop: 56 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 12, height: 12, background: cat.dot, flex: "none" }} />
                  <span style={{ ...mono(12, 500), color: "var(--text-muted)" }}>{cat.slug}</span>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    marginTop: 8,
                    gap: 12,
                  }}
                >
                  <h2 style={{ fontSize: 24, lineHeight: "32px", fontWeight: 500, margin: 0, color: "var(--text)" }}>
                    {cat.name}
                  </h2>
                  <span style={{ ...mono(12, 500), color: "var(--text-dim)" }}>
                    {cat.cards.length} 个系列
                  </span>
                </div>

                <RedTickRule marginTop={14} />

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
                            gridTemplateColumns: "1fr 1.15fr",
                            minHeight: 280,
                            textDecoration: "none",
                            color: "inherit",
                          }}
                        >
                          <div style={{ position: "relative", overflow: "hidden", background: "#0b1220" }}>
                            <img
                              src={cover}
                              alt=""
                              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                            />
                            <span
                              style={{
                                position: "absolute",
                                top: 12,
                                left: 12,
                                ...mono(10, 500),
                                padding: "2px 6px",
                                background: "var(--bg-panel)",
                                color: "var(--text)",
                                border: "1px solid var(--border)",
                              }}
                            >
                              FEATURED
                            </span>
                          </div>
                          <div
                            style={{
                              padding: 24,
                              display: "flex",
                              flexDirection: "column",
                              justifyContent: "space-between",
                              minWidth: 0,
                            }}
                          >
                            <div>
                              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                                <span
                                  style={{
                                    ...mono(11, 500),
                                    padding: "2px 6px",
                                    border: "1px solid var(--border)",
                                    color: "var(--text-muted)",
                                  }}
                                >
                                  {chip}
                                </span>
                                {updated && (
                                  <span style={{ ...mono(11, 500), color: "var(--text-dim)" }}>{updated}</span>
                                )}
                              </div>
                              <div
                                style={{
                                  fontSize: 20,
                                  lineHeight: "28px",
                                  fontWeight: 500,
                                  color: "var(--text)",
                                  marginTop: 16,
                                }}
                              >
                                {card.name}
                              </div>
                              <div
                                style={{
                                  fontSize: 14,
                                  lineHeight: "22px",
                                  color: "var(--text-muted)",
                                  marginTop: 8,
                                }}
                              >
                                {card.desc}
                              </div>
                            </div>
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                alignSelf: "flex-start",
                                height: 30,
                                padding: "0 10px",
                                background: "var(--text)",
                                color: "var(--bg-panel)",
                                fontSize: 13,
                                fontWeight: 500,
                                marginTop: 18,
                              }}
                            >
                              从第 1 章开始读 ›
                            </span>
                          </div>
                        </Link>
                      );
                    }

                    if (variant === "dark") {
                      return (
                        <Link
                          key={card.slug}
                          href={`/notes/${card.slug}`}
                          className="notes-card-dark"
                          style={{
                            position: "relative",
                            minHeight: 280,
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "space-between",
                            padding: 20,
                            overflow: "hidden",
                            background: "#000000",
                            textDecoration: "none",
                            color: "#ffffff",
                          }}
                        >
                          <img
                            src={cover}
                            alt=""
                            style={{
                              position: "absolute",
                              inset: 0,
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              display: "block",
                            }}
                          />
                          <div
                            style={{
                              position: "absolute",
                              inset: 0,
                              background:
                                "linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.72) 100%)",
                            }}
                          />
                          <div
                            style={{
                              position: "relative",
                              zIndex: 1,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                            }}
                          >
                            <span
                              style={{
                                ...mono(11, 500),
                                padding: "2px 6px",
                                background: "rgba(0,0,0,0.6)",
                                border: "1px solid rgba(255,255,255,0.24)",
                                color: "#ffffff",
                              }}
                            >
                              {chip}
                            </span>
                            {updated && (
                              <span style={{ ...mono(11, 500), color: "rgba(255,255,255,0.72)" }}>
                                {updated}
                              </span>
                            )}
                          </div>
                          <div style={{ position: "relative", zIndex: 1 }}>
                            <div style={{ fontSize: 18, lineHeight: "26px", fontWeight: 500, color: "#ffffff" }}>
                              {card.name}
                            </div>
                            <div
                              style={{
                                fontSize: 13,
                                lineHeight: "20px",
                                color: "rgba(255,255,255,0.8)",
                                marginTop: 6,
                              }}
                            >
                              {card.desc}
                            </div>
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
                            gridTemplateColumns: "200px minmax(0, 1fr)",
                            minHeight: 168,
                            textDecoration: "none",
                            color: "inherit",
                          }}
                        >
                          <div style={{ position: "relative", overflow: "hidden", background: "#0b1220" }}>
                            <img
                              src={cover}
                              alt=""
                              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                            />
                          </div>
                          <div
                            style={{
                              padding: 20,
                              display: "flex",
                              flexDirection: "column",
                              justifyContent: "space-between",
                              minWidth: 0,
                            }}
                          >
                            <div>
                              <div style={{ fontSize: 17, lineHeight: "24px", fontWeight: 500, color: "var(--text)" }}>
                                {card.name}
                              </div>
                              <div style={{ fontSize: 13, lineHeight: "20px", color: "var(--text-muted)", marginTop: 6 }}>
                                {card.desc}
                              </div>
                            </div>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                marginTop: 14,
                              }}
                            >
                              <span
                                style={{
                                  ...mono(11, 500),
                                  padding: "2px 6px",
                                  border: "1px solid var(--border)",
                                  color: "var(--text-muted)",
                                }}
                              >
                                {chip}
                              </span>
                              {updated && (
                                <span style={{ ...mono(11, 500), color: "var(--text-dim)" }}>{updated}</span>
                              )}
                            </div>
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
                        <div style={{ aspectRatio: "16 / 9", overflow: "hidden", background: "#0b1220" }}>
                          <img
                            src={cover}
                            alt=""
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                        </div>
                        <div
                          style={{
                            flex: 1,
                            padding: "16px 20px 20px",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "space-between",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 17, lineHeight: "24px", fontWeight: 500, color: "var(--text)" }}>
                              {card.name}
                            </div>
                            <div style={{ fontSize: 13, lineHeight: "20px", color: "var(--text-muted)", marginTop: 6 }}>
                              {card.desc}
                            </div>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                              marginTop: 16,
                            }}
                          >
                            <span
                              style={{
                                ...mono(11, 500),
                                padding: "2px 6px",
                                border: "1px solid var(--border)",
                                color: "var(--text-muted)",
                              }}
                            >
                              {chip}
                            </span>
                            {updated && (
                              <span style={{ ...mono(11, 500), color: "var(--text-dim)" }}>{updated}</span>
                            )}
                          </div>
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
                marginTop: 56,
                display: "grid",
                gridTemplateColumns: `120px repeat(${latest.length}, minmax(0, 1fr))`,
                gap: 1,
                background: "var(--border)",
                border: "1px solid var(--border)",
              }}
            >
              <div
                style={{
                  padding: "14px 16px",
                  background: "var(--bg-panel)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  gap: 4,
                }}
              >
                <span style={{ ...mono(11, 500), color: "var(--signal)" }}>LATEST</span>
                <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text)" }}>最新更新</span>
              </div>
              {latest.map((item) => (
                <Link
                  key={`${item.seriesSlug}/${item.chapterSlug}`}
                  href={`/notes/${item.seriesSlug}/${item.chapterSlug}`}
                  className="notes-latest-cell"
                  style={{
                    padding: "14px 16px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    gap: 4,
                    textDecoration: "none",
                    minWidth: 0,
                  }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 500,
                      color: "var(--text)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.title}
                  </span>
                  <span style={{ ...mono(11, 500), color: "var(--text-dim)" }}>{item.updated}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* ──────────── 移动 4k / 5c③ ──────────── */}
        <div className="m-show-narrow">
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }} className="m-page-head">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ ...mono(11, 500), color: "var(--text-dim)" }}>研习笔记</div>
              <div className="m-h1" style={{ fontSize: 34, fontWeight: 500 }}>
                Notes
              </div>
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 6 }} className="m-sub">
                从产品视角到源码拆解的 harness 工程研习库。
              </div>
            </div>
            <div style={{ flex: "none", margin: "5px -7px 0 0" }}>
              <MobileBarButton label="RSS 订阅" onClick={() => setRssOpen(true)}>
                <RssIcon size={15} />
              </MobileBarButton>
            </div>
          </div>

          {categories.map((cat) => {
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
              <section key={cat.slug} style={{ marginTop: 28 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 8, height: 8, background: cat.dot, flex: "none" }} />
                  <span style={{ fontSize: 14, fontWeight: 500, color: "var(--text)" }}>{cat.name}</span>
                  <span style={{ marginLeft: "auto", ...mono(11, 500), color: "var(--text-dim)" }}>
                    {cat.cards.length}
                  </span>
                </div>

                <RedTickRule marginTop={8} />

                <div style={{ border: "1px solid var(--border)", borderTop: 0, background: "var(--bg-panel)" }}>
                  <Link
                    href={`/notes/${lead.slug}`}
                    style={{ display: "block", textDecoration: "none", color: "inherit" }}
                  >
                    <div style={{ aspectRatio: "16 / 9", overflow: "hidden", background: "#0b1220" }}>
                      <img
                        src={leadCover}
                        alt=""
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                    </div>
                    <div style={{ padding: "12px 14px 14px" }}>
                      <div style={{ fontSize: 16, lineHeight: "22px", fontWeight: 500, color: "var(--text)" }}>
                        {lead.name}
                      </div>
                      <div style={{ fontSize: 13, lineHeight: "19px", color: "var(--text-muted)", marginTop: 4 }}>
                        {lead.desc}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginTop: 10,
                        }}
                      >
                        <span
                          style={{
                            ...mono(11, 500),
                            padding: "1px 6px",
                            border: "1px solid var(--border)",
                            color: "var(--text-muted)",
                          }}
                        >
                          {leadMeta.chip}
                        </span>
                        {leadMeta.updated && (
                          <span style={{ ...mono(11, 500), color: "var(--text-dim)" }}>{leadMeta.updated}</span>
                        )}
                      </div>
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
                          alignItems: "center",
                          gap: 12,
                          padding: "12px 14px",
                          borderTop: "1px solid var(--border)",
                          textDecoration: "none",
                          color: "inherit",
                        }}
                      >
                        <div
                          style={{
                            width: 96,
                            height: 54,
                            flex: "none",
                            overflow: "hidden",
                            background: "#0b1220",
                          }}
                        >
                          <img
                            src={cover}
                            alt=""
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                          />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 15,
                              lineHeight: "20px",
                              fontWeight: 500,
                              color: "var(--text)",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {card.name}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              lineHeight: "17px",
                              color: "var(--text-muted)",
                              marginTop: 2,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {card.desc}
                          </div>
                          <div style={{ ...mono(11, 500), color: "var(--text-dim)", marginTop: 4 }}>
                            {m.chip}
                            {m.updated ? ` · ${m.updated}` : ""}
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

      <RssModal open={rssOpen} cats={rssCats} onClose={() => setRssOpen(false)} />
    </div>
  );
}
