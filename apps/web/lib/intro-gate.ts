/**
 * 首页开场视差动画的每日频控判据。
 * 每个浏览器访客按本地日历日每天最多自动播放 1 次；
 * 导航栏保留「重播开场」按钮，访客随时可手动重播。
 */

export const INTRO_SEEN_STORAGE_KEY = "xray-intro-seen-date";

/** 按浏览器本地日历日期返回 YYYY-MM-DD。 */
export function localDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export type IntroStorageReader = Pick<Storage, "getItem">;
export type IntroStorageWriter = Pick<Storage, "setItem">;

/** 今天尚未自动播放过开场动画时返回 true；storage 不可用或抛异常时安全回落为 true。 */
export function shouldAutoPlayIntro(
  storage: IntroStorageReader | null | undefined,
  now: Date = new Date(),
): boolean {
  try {
    if (!storage) return true;
    return storage.getItem(INTRO_SEEN_STORAGE_KEY) !== localDateKey(now);
  } catch {
    return true;
  }
}

/** 记录今天已自动播放（或重播）过开场动画；storage 不可用时静默忽略。 */
export function markIntroSeen(
  storage: IntroStorageWriter | null | undefined,
  now: Date = new Date(),
): void {
  try {
    storage?.setItem(INTRO_SEEN_STORAGE_KEY, localDateKey(now));
  } catch {
    // 隐私模式 / 配额异常不阻断页面交互
  }
}
