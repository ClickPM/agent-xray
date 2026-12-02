// About 页数据源(R8):真实 API 取代 demo-data。
//
// 内容全部来自 `about_content` 表,由所有者经 MCP 管理面的 `about_set` 维护
// (`apps/api/mcp/tools.ts`)。**样式零改动**(CLAUDE.md 规则 7):相对 R5 的实现,
// 这里只做两件事 ——
//   1. 数据从 `@/lib/demo-data` 的常量换成 `api.about.get()`;
//   2. 头部 GitHub 按钮旁按需并排一个同款 ghost 按钮「origin ↗」
//      (ROUNDS.md R8「github/origin 双链」;所有者裁定 2026-09-01)。
//      `originUrl` 为空时整个按钮不渲染,此时页面与画板 2e 一字不差。
//
// 每一块都按「有数据才渲染」处理:新环境部署完、所有者还没写过内容时,
// About 页应该是一个空页,而不是一堆破图与空框(githubUser 为空时
// `https://github.com/.png` 会是一张 404 的头像)。
import Link from "next/link";
import { api } from "@/lib/api";
import { requireVisibleTab } from "@/lib/tabs-server";
import { mono } from "@/lib/styles";
import { MobilePageBar } from "@/components/mobile/MobilePageBar";
import { MobileThemeRow } from "@/components/mobile/MobileThemeRow";
import { MobileBeianRows } from "@/components/SiteFooter";

// 内容随 MCP 写入变化,且 docker build 时后端不可达 —— 不允许构建期预渲染。
export const dynamic = "force-dynamic";

const ghostLink = {
  display: "flex", alignItems: "center", height: 32, padding: "0 14px",
  background: "var(--border)", border: "1px solid transparent", color: "var(--text)",
  borderRadius: 0, fontSize: 12, fontWeight: 500, whiteSpace: "nowrap", boxSizing: "border-box",
  textDecoration: "none",
} as const;

/**
 * 外链白名单。`originUrl` 在服务端已被 `about_set` 校验过,这里是第二道 ——
 * 库是可以绕过 tool 直接改的,而这个值会进 `<a href>`。
 * React 会转义属性值,但它不会替你判断协议:`javascript:` 照样能点。
 *
 * 与服务端 `mcp/tools.ts` 的 `isHttpUrl` 同一口径,两处必须同步改
 * (web 与 api 不共享源码,规则 6)。**不能退回成前缀匹配**:
 * `https://` 与 `http://?x` 都能通过前缀检查,却渲染成点不开的链接
 * (codex 第 2 轮 P3);而 `new URL("javascript:…")` 解析得成功,
 * 所以协议白名单同样不能省。
 */
function safeExternal(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== ""
    ? value
    : null;
}

export default async function AboutPage() {
  // R-TABS:About tab 被隐藏时,它的地址在站点上不存在(404,不重定向 —— 见 lib/tabs-server.ts)
  await requireVisibleTab("about");

  const about = await api.about.get();
  const gh = about.githubUser ? `https://github.com/${about.githubUser}` : null;
  const origin = safeExternal(about.originUrl);

  return (
    <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
      <div style={{ maxWidth: 880, margin: "0 auto", padding: "40px 32px 64px" }} className="m-page-wrap">
        {/* R-MOBILE(画板 4r):About 是一级页,功能条两侧都空。
            R-MOBILE-2(画板 5c①②):到顶不出条,滚过大标题后条里是 17/600 的「About」。 */}
        <MobilePageBar collapseTitle="About" />
        {/* R-MOBILE-2(画板 4r / 5c①):移动端的 iOS 大标题。桌面 About 没有页标题
            (画板 2e 就是从头像行起),所以这一块**只在窄屏渲染** —— 桌面逐像素不变。
            `.m-h1` 是三个一级页共用的大标题类,收起判定也按它找(MobilePageBar)。 */}
        <div className="m-h1 m-show-narrow">About</div>
        {/* 头部 — 仅 GitHub 公开信息,无姓名/公司/经历。
            三项任一有值就渲染:about_set 的每个字段都可省略,只配了 originUrl 的
            库行是合法状态,漏掉它会让那条链接**永远不出现**(codex 第 1 轮 P2)。 */}
        {(gh || origin || about.intro) && (
          <div style={{ display: "flex", alignItems: "flex-start", gap: 18 }} className="m-about-head">
            {gh && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`${gh}.png`}
                alt="GitHub avatar"
                width={64}
                height={64}
                className="m-avatar"
                style={{ width: 64, height: 64, borderRadius: "50%", border: "1px solid var(--border)", flex: "none" }}
              />
            )}
            <div style={{ flex: 1 }}>
              {gh && (
                <a href={gh} target="_blank" rel="noreferrer" style={{ ...mono(15, 600) }}>
                  @{about.githubUser}
                </a>
              )}
              {/* 移动端(画板 4r / 5c):@名 下面是 repo 数,与头像并成一行 */}
              {gh && about.repos.length > 0 && (
                <div className="m-show-narrow" style={{ fontSize: 13, color: "var(--text-dim)", marginTop: 4 }}>
                  {about.repos.length} repositories
                </div>
              )}
              {/* 桌面这一段留在头像行里(画板 2e);移动端的简介是行外独立的一段,见下面那块 */}
              <div className="m-hide-narrow" style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.7, marginTop: 6, maxWidth: 560 }}>
                {about.intro}
              </div>
            </div>
            {/* 移动端不渲染这枚按钮(所有者裁定 2026-09-10,按画板 4r):@名 本身就是同一个链接,
                358 宽里再挂一枚 ghost 按钮只会把头像行挤成三段。桌面照旧。 */}
            {gh && (
              <a href={gh} target="_blank" rel="noreferrer" className="m-hide-narrow ghost-v2-link" style={ghostLink}>
                GitHub ↗
              </a>
            )}
            {origin && (
              <a href={origin} target="_blank" rel="noreferrer" className="ghost-v2-link" style={ghostLink}>
                origin ↗
              </a>
            )}
          </div>
        )}
        {/* 移动端的简介:画板 4r / 5c 里它是头像行之外独立的一段(15/1.75)。
            与上面那一段是**同一份文本的两处呈现**,各带断点类,永不同时出现 ——
            与 Notes 的 RssModal / MobileRssSheet 同一手法(桌面那份一个字节没动)。 */}
        {about.intro && (
          <div
            className="m-show-narrow"
            style={{ fontSize: 15, lineHeight: 1.75, color: "var(--text-muted)", marginTop: 20 }}
          >
            {about.intro}
          </div>
        )}

        {/* 本站如何构建 */}
        {about.buildPoints.length > 0 && (
          <div style={{ marginTop: 42 }}>
            <div style={{ fontSize: 13, fontWeight: 600, paddingBottom: 8, borderBottom: "1px solid var(--border)" }}>本站如何构建</div>
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 2 }} className="m-points">
              {about.buildPoints.map((p) => (
                <div key={p} style={{ display: "flex", gap: 10, padding: "5px 0", fontSize: 13, lineHeight: 1.7 }}>
                  <span style={{ color: "var(--text-dim)", flex: "none" }}>·</span>
                  <span>{p}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* R-MOBILE(画板 4r):主题切换从导航条搬到这里。
            桌面 GlobalNav 在窄屏整条 display:none,不搬过来移动端就没有切主题的入口。
            组件自带 m-show-narrow,桌面不渲染。 */}
        <MobileThemeRow />

        {/* 公开仓库 */}
        {gh && about.repos.length > 0 && (
          <div style={{ marginTop: 42 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, paddingBottom: 8, borderBottom: "1px solid var(--border)" }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>公开仓库</span>
              <span style={{ ...mono(11), color: "var(--text-dim)" }}>{about.repos.length} repositories</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12, marginTop: 14 }}>
              {about.repos.map((r) => (
                <a
                  key={r.name}
                  href={`${gh}/${r.name}`}
                  target="_blank"
                  rel="noreferrer"
                  className="repo-card"
                  style={{
                    border: "1px solid var(--border)", borderRadius: 0, padding: 14,
                    boxSizing: "border-box", color: "var(--text)", display: "block", textDecoration: "none",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ ...mono(13, 600), color: "var(--accent)", flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</span>
                    <span style={{ fontSize: 11, color: "var(--text-dim)", fontVariantNumeric: "tabular-nums", flex: "none" }}>★ {r.stars}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6, marginTop: 6, minHeight: 38 }}>{r.desc}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 10 }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--text-muted)" }}>
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: r.dot, display: "inline-block" }} />
                      {r.lang}
                    </span>
                    <span style={{ ...mono(11), color: "var(--text-dim)", marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>{r.pushed}</span>
                  </div>
                </a>
              ))}
              <a
                href={gh}
                target="_blank"
                rel="noreferrer"
                style={{
                  border: "1px dashed var(--border)", borderRadius: 0, display: "flex",
                  alignItems: "center", justifyContent: "center", minHeight: 110, textDecoration: "none",
                }}
              >
                <span style={{ ...mono(11), color: "var(--text-dim)" }}>github.com/{about.githubUser} ↗</span>
              </a>
            </div>
          </div>
        )}

        {/* 语言构成 + 导流 */}
        <div style={{ marginTop: 42 }}>
          {about.langBar.length > 0 && (
            <>
              <div style={{ display: "flex", height: 8, borderRadius: 0, overflow: "hidden", border: "1px solid var(--border)" }} className="m-langbar">
                {about.langBar.map((l) => (
                  <div key={l.name} style={{ height: 8, background: l.color, width: `${l.pct}%` }} />
                ))}
              </div>
              <div style={{ display: "flex", gap: 18, marginTop: 8, flexWrap: "wrap" }}>
                {about.langBar.map((l) => (
                  <span key={l.name} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--text-muted)" }}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", background: l.color, display: "inline-block" }} />
                    {l.name} {l.pct}%
                  </span>
                ))}
              </div>
            </>
          )}
          <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 20 }}>
            教程库全部内容开源并提供 RSS 订阅 → <Link href="/notes" style={{ color: "var(--accent)" }}>Notes</Link>
          </div>
          {/* R-MOBILE-2(画板 5d ③):移动端的备案两号挂在这里 —— 屏底让给 Tab Bar。
              组件自带 `m-show-narrow`,桌面不渲染(桌面仍是 SiteFooter 那条底栏);
              两个 env 都没配时整块不出现。 */}
          <MobileBeianRows />
        </div>
      </div>
    </div>
  );
}
