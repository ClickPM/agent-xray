import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  INTRO_SEEN_STORAGE_KEY,
  localDateKey,
  markIntroSeen,
  shouldAutoPlayIntro,
} from "./intro-gate";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe("intro-gate", () => {
  it("首次访问返回 true，标记后同日不再自动播放，跨日恢复播放", () => {
    const storage = createMemoryStorage();
    const day1Morning = new Date(2026, 11, 2, 9, 30, 0);
    const day1Night = new Date(2026, 11, 2, 23, 59, 59);
    const day2Morning = new Date(2026, 11, 3, 0, 0, 1);

    assert.equal(localDateKey(day1Morning), "2026-12-02");
    assert.equal(shouldAutoPlayIntro(storage, day1Morning), true);

    markIntroSeen(storage, day1Morning);
    assert.equal(storage.getItem(INTRO_SEEN_STORAGE_KEY), "2026-12-02");
    assert.equal(shouldAutoPlayIntro(storage, day1Morning), false);
    assert.equal(shouldAutoPlayIntro(storage, day1Night), false);

    assert.equal(shouldAutoPlayIntro(storage, day2Morning), true);
  });

  it("storage 为空或抛异常时安全兜底不崩溃", () => {
    const broken = {
      getItem() {
        throw new Error("SecurityError");
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };
    const now = new Date(2026, 11, 2, 12, 0, 0);

    assert.equal(shouldAutoPlayIntro(null, now), true);
    assert.equal(shouldAutoPlayIntro(undefined, now), true);
    assert.equal(shouldAutoPlayIntro(broken, now), true);
    assert.doesNotThrow(() => markIntroSeen(null, now));
    assert.doesNotThrow(() => markIntroSeen(broken, now));
  });
});
