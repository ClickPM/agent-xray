import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

export const STICKY_REENGAGE_PX = 24;
export const STICKY_DETACH_PX = 4;

export interface StickyScrollSample {
  wasStuck: boolean;
  prevScrollTop: number;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

/**
 * Pure state machine deciding whether a scrollable pane remains pinned to the bottom.
 *
 * Ignores asynchronous `scroll` events racing against rapid SSE `scrollHeight` growth
 * while still detaching immediately on genuine upward user scrolling (including
 * sub-pixel precision-touchpad movements once past `STICKY_DETACH_PX`).
 */
export function stepStickyState(sample: StickyScrollSample): {
  stuck: boolean;
  prevScrollTop: number;
} {
  const { wasStuck, prevScrollTop, scrollTop, scrollHeight, clientHeight } = sample;
  const distanceFromBottom = Math.max(0, scrollHeight - scrollTop - clientHeight);

  if (wasStuck) {
    if (distanceFromBottom <= 1) {
      return { stuck: true, prevScrollTop: scrollTop };
    }
    if (scrollTop < prevScrollTop - 0.5 && distanceFromBottom > STICKY_DETACH_PX) {
      return { stuck: false, prevScrollTop: scrollTop };
    }
    return { stuck: true, prevScrollTop: Math.max(prevScrollTop, scrollTop) };
  }

  return {
    stuck: distanceFromBottom <= STICKY_REENGAGE_PX,
    prevScrollTop: scrollTop,
  };
}

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export interface UseStickyScrollOptions {
  pinNonce?: number;
  detachNonce?: number;
  resetKey?: string | null;
  contentDeps?: unknown;
}

/**
 * Keeps a scroll container pinned to its bottom across streaming content updates,
 * async child height changes (ResizeObserver), and session switches without smooth-scroll lag.
 */
export function useStickyScroll({
  pinNonce = 0,
  detachNonce = 0,
  resetKey,
  contentDeps,
}: UseStickyScrollOptions) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const stuckRef = useRef(true);
  const prevScrollTopRef = useRef(0);
  const lastPinNonceRef = useRef(pinNonce);
  const lastDetachNonceRef = useRef(detachNonce);
  const lastResetKeyRef = useRef(resetKey);

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    prevScrollTopRef.current = el.scrollTop;
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (detachNonce !== lastDetachNonceRef.current) {
      lastDetachNonceRef.current = detachNonce;
      stuckRef.current = false;
      return;
    }

    if (pinNonce !== lastPinNonceRef.current || resetKey !== lastResetKeyRef.current) {
      lastPinNonceRef.current = pinNonce;
      lastResetKeyRef.current = resetKey;
      stuckRef.current = true;
    }

    if (stuckRef.current) {
      scrollToBottom();
    }
  }, [pinNonce, detachNonce, resetKey, contentDeps, scrollToBottom]);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const scrollEl = scrollRef.current;
    const contentEl = contentRef.current;
    if (!scrollEl && !contentEl) return;

    const observer = new ResizeObserver(() => {
      if (stuckRef.current) {
        scrollToBottom();
      }
    });
    if (scrollEl) observer.observe(scrollEl);
    if (contentEl) observer.observe(contentEl);
    return () => observer.disconnect();
  }, [scrollToBottom]);

  const onScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const next = stepStickyState({
      wasStuck: stuckRef.current,
      prevScrollTop: prevScrollTopRef.current,
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    });
    stuckRef.current = next.stuck;
    prevScrollTopRef.current = next.prevScrollTop;
  }, []);

  const detach = useCallback(() => {
    stuckRef.current = false;
  }, []);

  return { scrollRef, contentRef, onScroll, detach };
}
