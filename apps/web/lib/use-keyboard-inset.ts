import { useEffect, useRef, useState } from "react";

/**
 * R-MOBILE:移动端可视视口与软件键盘状态。
 *
 * 【为什么不能减 `vv.offsetTop`】iOS Safari / standalone PWA 呼出底部输入框键盘时,
 * 系统会自动把 `visualViewport` 整块往上推(`vv.offsetTop ≈ innerHeight - vv.height`)。
 * 旧公式 `innerHeight - vv.height - vv.offsetTop` 算出来接近 0,导致键盘弹出判定静默失效、
 * 整页顶栏与聊天内容被顶出屏幕顶部,底部 Tab Bar 也被顶到键盘上方。
 * 真实键盘占用高度只看 `innerHeight - vv.height`;同时把 `vv.offsetTop` 与 `vv.height`
 * 暴露给 `.m-shell`,让 `.m-shell` 在键盘弹出时精确锁在可视视口内、底栏不动并被键盘盖在下方。
 */
export const KEYBOARD_MIN = 80;

export interface MobileViewportState {
  keyboardOpen: boolean;
  viewportHeight: number;
  offsetTop: number;
  keyboardHeight: number;
}

const CLOSED_STATE: MobileViewportState = {
  keyboardOpen: false,
  viewportHeight: 0,
  offsetTop: 0,
  keyboardHeight: 0,
};

export function computeMobileViewport({
  innerHeight,
  vvHeight,
  vvOffsetTop,
}: {
  innerHeight: number;
  vvHeight: number;
  vvOffsetTop: number;
}): MobileViewportState {
  const occluded = innerHeight - vvHeight;
  if (occluded <= KEYBOARD_MIN) return CLOSED_STATE;
  return {
    keyboardOpen: true,
    viewportHeight: Math.max(0, Math.round(vvHeight)),
    offsetTop: Math.max(0, Math.round(vvOffsetTop)),
    keyboardHeight: Math.round(occluded),
  };
}

export function useMobileViewport(): MobileViewportState {
  const [state, setState] = useState<MobileViewportState>(CLOSED_STATE);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : undefined;
    if (!vv) return;

    let frame = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const measure = (fromFocusOut = false) => {
      frame = 0;
      const next = computeMobileViewport({
        innerHeight: window.innerHeight,
        vvHeight: vv.height,
        vvOffsetTop: vv.offsetTop,
      });
      const transitioned = next.keyboardOpen !== wasOpenRef.current;
      wasOpenRef.current = next.keyboardOpen;

      if ((transitioned || (fromFocusOut && !next.keyboardOpen)) && window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }

      document.body.classList.toggle("m-keyboard", next.keyboardOpen);
      setState((cur) =>
        cur.keyboardOpen === next.keyboardOpen &&
        cur.viewportHeight === next.viewportHeight &&
        cur.offsetTop === next.offsetTop &&
        cur.keyboardHeight === next.keyboardHeight
          ? cur
          : next,
      );
    };

    const scheduleMeasure = (fromFocusOut = false) => {
      if (fromFocusOut) {
        measure(true);
        return;
      }
      if (!frame) frame = requestAnimationFrame(() => measure(false));
    };

    const onViewportChange = () => scheduleMeasure(false);

    const isField = (target: EventTarget | null) =>
      target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");

    const scheduleFollowUps = (fromFocusOut: boolean) => {
      for (const delay of [120, 300]) {
        const t = setTimeout(() => {
          timers.delete(t);
          scheduleMeasure(fromFocusOut);
        }, delay);
        timers.add(t);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (!isField(e.target)) return;
      scheduleMeasure(false);
      scheduleFollowUps(false);
    };

    const onFocusOut = (e: FocusEvent) => {
      if (!isField(e.target)) return;
      scheduleMeasure(true);
      scheduleFollowUps(true);
    };

    measure(false);
    vv.addEventListener("resize", onViewportChange);
    vv.addEventListener("scroll", onViewportChange);
    window.addEventListener("resize", onViewportChange);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      vv.removeEventListener("resize", onViewportChange);
      vv.removeEventListener("scroll", onViewportChange);
      window.removeEventListener("resize", onViewportChange);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      if (frame) cancelAnimationFrame(frame);
      for (const t of timers) clearTimeout(t);
      timers.clear();
      document.body.classList.remove("m-keyboard");
    };
  }, []);

  return state;
}

export function useKeyboardInset(): number {
  return useMobileViewport().keyboardHeight;
}
