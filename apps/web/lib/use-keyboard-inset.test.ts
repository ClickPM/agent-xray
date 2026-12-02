import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeMobileViewport, KEYBOARD_MIN } from "./use-keyboard-inset";

describe("computeMobileViewport", () => {
  it("reports keyboard closed at rest or during minor address-bar resize", () => {
    assert.deepEqual(
      computeMobileViewport({ innerHeight: 852, vvHeight: 852, vvOffsetTop: 0 }),
      { keyboardOpen: false, viewportHeight: 0, offsetTop: 0, keyboardHeight: 0 },
    );
    assert.deepEqual(
      computeMobileViewport({ innerHeight: 852, vvHeight: 852 - KEYBOARD_MIN, vvOffsetTop: 0 }),
      { keyboardOpen: false, viewportHeight: 0, offsetTop: 0, keyboardHeight: 0 },
    );
  });

  it("detects keyboard open even when iOS pans visualViewport.offsetTop by full keyboard height", () => {
    assert.deepEqual(
      computeMobileViewport({ innerHeight: 852, vvHeight: 472, vvOffsetTop: 380 }),
      { keyboardOpen: true, viewportHeight: 472, offsetTop: 380, keyboardHeight: 380 },
    );
  });

  it("detects keyboard open when visualViewport shrinks without offsetTop panning", () => {
    assert.deepEqual(
      computeMobileViewport({ innerHeight: 852, vvHeight: 472, vvOffsetTop: 0 }),
      { keyboardOpen: true, viewportHeight: 472, offsetTop: 0, keyboardHeight: 380 },
    );
  });

  it("rounds fractional metrics and clamps negative values to 0", () => {
    assert.deepEqual(
      computeMobileViewport({ innerHeight: 852, vvHeight: 471.6, vvOffsetTop: -2.4 }),
      { keyboardOpen: true, viewportHeight: 472, offsetTop: 0, keyboardHeight: 380 },
    );
  });
});
