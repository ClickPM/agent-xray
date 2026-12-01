// 系列目录(设计稿画板 2b)。数据来自 notes 服务;样式与拆分前一致(规则 7)。
import Link from "next/link";
import { api, notFoundOnBadRoute } from "@/lib/api";
import { requireVisibleTab } from "@/lib/tabs-server";
import { GhostButton } from "@/components/ui";
import { MobilePageBar } from "@/components/mobile/MobilePageBar";
import { mono } from "@/lib/styles";
import { relTime, tenThousand } from "@/lib/time";
import { fmtBytes } from "@/lib/notes-media";

// 内容随同步脚本变化,且 docker build 时后端不可达 —— 不允许构建期预渲染。
// (原先的 generateStaticParams 依赖 demo-data 的固定 slug 列表,已随数据源一并移除。)
export const dynamic = "force-dynamic";

export default async function SeriesPage({ params }: { params: Promise<{ series: string }> }) {
  // R-TABS:Notes tab 被隐藏时,它的地址在站点上不存在(404,不重定向 —— 见 lib/tabs-server.ts)
  await requireVisibleTab("notes");

  const { series } = await params;

  // 路由参数是访客可控的:认不出与形状不合法都渲染 404,真故障原样抛出。
  const data = await api.notes.getSeries(series).catch(notFoundOnBadRoute);

  const now = Date.now();
  const pinned = data.chapters.find((c) => c.pinned);
  const rest = data.chapters.filter((c) => !c.pinned);
  const hasChapters = data.chapters.length > 0;
  const attachments = data.attachments ?? [];
  const hasAttachments = attachments.length > 0;
  // 画板 2b 的按钮指向**第 1 章**(不是置顶的 README 行),文案也照抄
  const firstChapter = rest[0];

  const metaParts: string[] = [];
  if (hasChapters) {
    metaParts.push(`${data.chapterCount} 章`);
    metaParts.push(`约 ${tenThousand(data.wordCount)} 万字`);
  }
  if (hasAttachments) {
    metaParts.push(`${attachments.length} 个附件`);
  }
  if (data.updatedAt) {
    metaParts.push(`更新于 ${relTime(data.updatedAt, now)}`);
  }
  const meta = metaParts.join(" · ");

  return (
    <div style={{ flex: 1, minHeight: 0, overflow: "auto" }} className="m-page">
      <div style={{ maxWidth: 880, margin: "0 auto", padding: "30px 32px 64px" }} className="m-page-wrap">
        {/* R-MOBILE(画板 4l):二级页,左位子是带文字的返回(iOS 惯例:返回带上一级的名字) */}
        <MobilePageBar backHref="/notes" backLabel="Notes" />
        {/* 面包屑 */}
        <div style={{ fontSize: 12, color: "var(--text-dim)", display: "flex", alignItems: "center", gap: 6 }} className="m-hide-narrow">
          <Link href="/notes" style={{ color: "var(--accent)" }}>Notes</Link>
          <span>/</span>
          <Link href="/notes" style={{ color: "var(--accent)" }}>{data.categoryName}</Link>
          <span>/</span>
          <span style={{ color: "var(--text-muted)" }}>{data.name}</span>
        </div>

        <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginTop: 22 }} className="m-series-head">
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 22, fontWeight: 650 }} className="m-h2">{data.name}</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 6 }} className="m-sub">{data.description}</div>
            <div style={{ ...mono(11), color: "var(--text-dim)", marginTop: 10 }}>{meta}</div>
          </div>
          {firstChapter && (
            <Link href={`/notes/${series}/${firstChapter.slug}`} style={{ textDecoration: "none" }}>
              <GhostButton className="m-cta">从第 1 章开始读</GhostButton>
            </Link>
          )}
        </div>

        {hasChapters ? (
          <div style={{ marginTop: 26, border: "1px solid var(--border)", borderRadius: 7, overflow: "hidden" }} className="m-list">
            {pinned && (
              <Link
                href={`/notes/${series}/${pinned.slug}`}
                style={{
                  display: "flex", alignItems: "center", gap: 14, padding: "12px 16px",
                  background: "var(--bg-panel)", cursor: "pointer", color: "var(--text)", textDecoration: "none",
                }}
              >
                <span style={{ ...mono(12, 600), color: "var(--text-muted)", width: 52, flex: "none" }}>{pinned.label}</span>
                <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{pinned.title}</span>
                <span style={{ ...mono(10, 600), color: "var(--text-muted)", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 4, padding: "1px 6px" }} className="m-badge">置顶</span>
              </Link>
            )}
            {rest.map((ch, i) => (
              <Link
                key={ch.slug}
                href={`/notes/${series}/${ch.slug}`}
                className="chapter-row"
                style={{
                  display: "flex", alignItems: "center", gap: 14, padding: "11px 16px",
                  borderTop: pinned || i > 0 ? "1px solid var(--border)" : "none", cursor: "pointer",
                  color: "var(--text)", textDecoration: "none",
                }}
              >
                <span style={{ ...mono(12), color: "var(--text-dim)", width: 52, flex: "none" }}>{ch.label}</span>
                <span style={{ fontSize: 14, flex: 1 }}>{ch.title}</span>
                <span style={{ fontSize: 11, color: "var(--text-dim)", fontVariantNumeric: "tabular-nums" }}>
                  {relTime(ch.updatedAt, now)}
                </span>
              </Link>
            ))}
          </div>
        ) : !hasAttachments ? (
          <div
            style={{
              marginTop: 26, border: "1px dashed var(--border)", borderRadius: 7,
              padding: "36px 16px", textAlign: "center", fontSize: 13, color: "var(--text-dim)",
            }}
          >
            本系列章节整理中 — 内容管道接入后自动上线
          </div>
        ) : null}

        {hasAttachments && (
          <div style={{ marginTop: 26 }}>
            <div style={{ ...mono(11, 600), color: "var(--text-dim)", letterSpacing: "0.04em", marginBottom: 8 }}>
              附件与演示 · {attachments.length} 个文件
            </div>
            <div style={{ border: "1px solid var(--border)", borderRadius: 7, overflow: "hidden" }} className="m-list">
              {attachments.map((att, i) => (
                <Link
                  key={att.name}
                  href={`/notes/${series}/files/${encodeURIComponent(att.name)}`}
                  className="chapter-row"
                  style={{
                    display: "flex", alignItems: "center", gap: 14, padding: "11px 16px",
                    borderTop: i > 0 ? "1px solid var(--border)" : "none", cursor: "pointer",
                    color: "var(--text)", textDecoration: "none",
                  }}
                >
                  <span style={{ width: 52, flex: "none" }}>
                    <span
                      style={{
                        ...mono(10, 600), color: "var(--text-muted)", background: "var(--bg-panel)",
                        border: "1px solid var(--border)", borderRadius: 4, padding: "1px 6px",
                      }}
                    >
                      {att.kind.toUpperCase()}
                    </span>
                  </span>
                  <span style={{ fontSize: 14, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {att.title || att.name}
                  </span>
                  <span style={{ ...mono(11), color: "var(--text-dim)", flex: "none", fontVariantNumeric: "tabular-nums" }}>
                    {fmtBytes(att.byteSize)}
                  </span>
                  <span style={{ fontSize: 11, color: "var(--text-dim)", flex: "none", fontVariantNumeric: "tabular-nums" }} className="m-hide-narrow">
                    {relTime(att.updatedAt, now)}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
