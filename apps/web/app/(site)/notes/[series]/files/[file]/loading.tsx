// R-NOTES-RICH:附件在线预览页加载骨架(沿用 R-PERF 画板 2j 的骨架语汇)。
import { Bar, Line, LoadingNote, SkeletonScreen } from "@/components/Skeleton";
import { MobilePageBar } from "@/components/mobile/MobilePageBar";

export default function NotesFileLoading() {
  return (
    <SkeletonScreen>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "26px 32px 64px" }} className="m-page-wrap">
        <MobilePageBar backHref="/notes" backLabel="Notes" center={<LoadingNote />} />
        <div style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 17 }}>
          <Bar w={240} h={10} />
          <div style={{ flex: 1 }} />
          <LoadingNote className="m-hide-narrow" />
        </div>
        <Line h={31} style={{ marginTop: 18 }}><Bar w={360} h={22} radius={0} pulse /></Line>
        <Line h={15} style={{ marginTop: 8 }}><Bar w={240} h={10} /></Line>
        <div
          style={{
            marginTop: 20,
            border: "1px solid var(--border)",
            borderRadius: 0,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: 36,
              padding: "0 12px",
              display: "flex",
              alignItems: "center",
              background: "var(--bg-panel)",
              borderBottom: "1px solid var(--border)",
            }}
          >
            <Bar w={120} h={10} tone="onGrey" />
          </div>
          <div style={{ height: 420, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
            <Bar w="32%" h={11} pulse />
            <Bar w="100%" h={11} />
            <Bar w="78%" h={11} />
          </div>
        </div>
      </div>
    </SkeletonScreen>
  );
}
