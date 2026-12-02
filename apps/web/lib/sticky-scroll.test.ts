import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { STICKY_DETACH_PX, STICKY_REENGAGE_PX, stepStickyState } from "./sticky-scroll";

describe("stepStickyState", () => {
  it("keeps sticky true when SSE content grows faster than async scroll event", () => {
    const next = stepStickyState({
      wasStuck: true,
      prevScrollTop: 1000,
      scrollTop: 1000,
      scrollHeight: 1600, // grew by 200px before scroll event fired
      clientHeight: 400,
    });
    assert.deepEqual(next, { stuck: true, prevScrollTop: 1000 });
  });

  it("detaches immediately when user wheels or drags upward past threshold", () => {
    const next = stepStickyState({
      wasStuck: true,
      prevScrollTop: 1000,
      scrollTop: 940,
      scrollHeight: 1400,
      clientHeight: 400,
    });
    assert.deepEqual(next, { stuck: false, prevScrollTop: 940 });
  });

  it("accumulates sub-pixel precision touchpad upward scrolls and detaches past STICKY_DETACH_PX", () => {
    let state = { stuck: true, prevScrollTop: 1000 };
    const scrollHeight = 1400;
    const clientHeight = 400;

    // Step upward by 0.5px each event until distanceFromBottom > STICKY_DETACH_PX
    for (let scrollTop = 999.5; scrollTop >= 996; scrollTop -= 0.5) {
      state = stepStickyState({
        wasStuck: state.stuck,
        prevScrollTop: state.prevScrollTop,
        scrollTop,
        scrollHeight,
        clientHeight,
      });
      assert.equal(state.stuck, true);
      // Once past the 1px bottom-clamp tolerance, prevScrollTop stays anchored so sub-pixel steps accumulate
      assert.ok(state.prevScrollTop >= 999);
    }

    // One more 0.5px upward puts distanceFromBottom at 4.5 > STICKY_DETACH_PX (4)
    state = stepStickyState({
      wasStuck: state.stuck,
      prevScrollTop: state.prevScrollTop,
      scrollTop: 995.5,
      scrollHeight,
      clientHeight,
    });
    assert.equal(STICKY_DETACH_PX, 4);
    assert.deepEqual(state, { stuck: false, prevScrollTop: 995.5 });
  });

  it("stays stuck and updates prevScrollTop when content shrinks/folds and clamps scrollTop to bottom", () => {
    const next = stepStickyState({
      wasStuck: true,
      prevScrollTop: 1200,
      scrollTop: 600, // clamped downward because turn folded
      scrollHeight: 1000,
      clientHeight: 400,
    });
    assert.deepEqual(next, { stuck: true, prevScrollTop: 600 });
  });

  it("re-engages sticky state when user scrolls back within STICKY_REENGAGE_PX", () => {
    const far = stepStickyState({
      wasStuck: false,
      prevScrollTop: 900,
      scrollTop: 975,
      scrollHeight: 1400,
      clientHeight: 400,
    });
    assert.deepEqual(far, { stuck: false, prevScrollTop: 975 });

    const near = stepStickyState({
      wasStuck: false,
      prevScrollTop: 975,
      scrollTop: 1400 - 400 - STICKY_REENGAGE_PX,
      scrollHeight: 1400,
      clientHeight: 400,
    });
    assert.deepEqual(near, { stuck: true, prevScrollTop: 1000 - STICKY_REENGAGE_PX });
  });
});
