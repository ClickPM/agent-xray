// Notes 首页数据源(R5):真实 API 取代 demo-data,交互部分见 components/notes/NotesIndex。
import { api } from "@/lib/api";
import { requireVisibleTab } from "@/lib/tabs-server";
import { rssDisplay, rssHref } from "@/lib/site";
import { relTime } from "@/lib/time";
import { NotesIndex, type IndexCategory, type IndexLatestItem } from "@/components/notes/NotesIndex";
import type { RssCat } from "@/components/notes/RssModal";

// 内容随同步脚本变化,且 docker build 时后端不可达 —— 不允许构建期预渲染。
export const dynamic = "force-dynamic";

// 栏目圆点优先映射为 v2 design token,避免库内早期 v1 hex 直接穿透到界面。
const CAT_DOT: Record<string, string> = {
  pm: "var(--cat-pm)",
  "deep-dive": "var(--cat-deep-dive)",
  engineering: "var(--cat-engineering)",
  frontier: "var(--cat-frontier)",
};

export default async function NotesPage() {
  // R-TABS:Notes tab 被隐藏时,它的地址在站点上不存在(404,不重定向 —— 见 lib/tabs-server.ts)
  await requireVisibleTab("notes");

  const { categories, latest } = await api.notes.listSeries();
  const now = Date.now();

  const cats: IndexCategory[] = categories.map((c) => ({
    slug: c.slug,
    name: c.name,
    dot: CAT_DOT[c.slug] ?? c.dot,
    cards: c.series.map((s) => ({
      slug: s.slug,
      name: s.name,
      desc: s.description,
      // 设计稿卡片副标题形如「15 章 · 更新于 3d ago」;空系列只说整理中
      meta: s.chapterCount === 0 ? "整理中" : `${s.chapterCount} 章 · 更新于 ${relTime(s.updatedAt, now)}`,
    })),
  }));

  const latestItems: IndexLatestItem[] = latest.map((l) => ({
    title: l.title,
    seriesSlug: l.seriesSlug,
    chapterSlug: l.chapterSlug,
    updated: relTime(l.updatedAt, now),
  }));

  const rssCats: RssCat[] = [
    { name: "全站更新", url: rssDisplay(), href: rssHref(), dot: "var(--accent)", main: true },
    ...categories.map((c) => ({
      name: c.name,
      url: rssDisplay(c.slug),
      href: rssHref(c.slug),
      dot: CAT_DOT[c.slug] ?? c.dot,
    })),
  ];

  return <NotesIndex categories={cats} latest={latestItems} rssCats={rssCats} />;
}
