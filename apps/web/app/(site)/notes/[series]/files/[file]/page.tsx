// R-NOTES-RICH:Notes 系列附件(HTML / PPTX)独立整页在线预览。
// 路由 `/notes/[series]/files/[file]` 为三段式,与两段式文章页(`/notes/[series]/[chapter]`)
// 及两段式原始资源 rewrite(`/notes/<series>/<file>.<ext>`)互不碰撞。
import Link from "next/link";
import { api, notFoundOnBadRoute } from "@/lib/api";
import { requireVisibleTab } from "@/lib/tabs-server";
import { MobilePageBar } from "@/components/mobile/MobilePageBar";
import { HtmlPreview } from "@/components/notes/HtmlPreview";
import { PptxPreview } from "@/components/notes/PptxPreview";
import { fmtBytes } from "@/lib/notes-media";
import { mono } from "@/lib/styles";
import { isoDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function NotesFilePreviewPage({
  params,
}: {
  params: Promise<{ series: string; file: string }>;
}) {
  await requireVisibleTab("notes");

  const { series, file } = await params;
  const decodedFile = decodeURIComponent(file);
  const data = await api.notes.getAssetMeta(series, decodedFile).catch(notFoundOnBadRoute);
  const displayTitle = data.title || data.name;
  const typeLabel = data.kind === "html" ? "HTML 网页演示" : "PPTX 幻灯片";

  return (
    <div style={{ flex: 1, minHeight: 0, overflow: "auto" }} className="m-page">
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "26px 32px 64px" }} className="m-page-wrap">
        <MobilePageBar backHref={`/notes/${data.seriesSlug}`} backLabel={data.seriesName} />

        <div
          style={{ fontSize: 12, color: "var(--text-dim)", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}
          className="m-hide-narrow"
        >
          <Link href="/notes" style={{ color: "var(--accent)" }}>Notes</Link>
          <span>/</span>
          <Link href="/notes" style={{ color: "var(--accent)" }}>{data.categoryName}</Link>
          <span>/</span>
          <Link href={`/notes/${data.seriesSlug}`} style={{ color: "var(--accent)" }}>{data.seriesName}</Link>
          <span>/</span>
          <span style={{ color: "var(--text-muted)" }}>{displayTitle}</span>
        </div>

        <h1 style={{ fontSize: 22, fontWeight: 650, lineHeight: 1.4, marginTop: 18, marginBottom: 0 }}>
          {displayTitle}
        </h1>
        <div style={{ ...mono(11), color: "var(--text-dim)", marginTop: 8 }}>
          {typeLabel} · {fmtBytes(data.byteSize)} · 更新于 {isoDate(data.updatedAt)}
          {" · "}
          <a href={`${data.url}?download=1`} download style={{ color: "var(--accent)" }}>
            下载原文件
          </a>
        </div>

        <div style={{ marginTop: 20 }}>
          {data.kind === "html" ? (
            <HtmlPreview url={data.url} title={displayTitle} mode="page" />
          ) : (
            <PptxPreview url={data.url} title={displayTitle} mode="page" />
          )}
        </div>
      </div>
    </div>
  );
}
