import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  clearDraft,
  draftKeyFor,
  flushDrafts,
  loadDraft,
  resetDraftMemoryForTests,
  saveDraft,
  type DraftStorage,
} from "./draft-store";

function createMemoryStorage(): DraftStorage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
  };
}

describe("draft-store", () => {
  beforeEach(() => {
    resetDraftMemoryForTests();
  });

  it("按 sessionId 区分草稿 key,保存并刷新后可跨内存恢复", () => {
    const storage = createMemoryStorage();
    const k1 = draftKeyFor("sess-1");
    const kNew = draftKeyFor(null);
    assert.notEqual(k1, kNew);

    saveDraft(k1, "未发完的问题", storage);
    flushDrafts(storage);

    resetDraftMemoryForTests();
    assert.equal(loadDraft(k1, storage), "未发完的问题");
    assert.equal(loadDraft(kNew, storage), "");

    clearDraft(k1, storage);
    assert.equal(loadDraft(k1, storage), "");
  });

  it("超长草稿不落盘且清理旧值", () => {
    const storage = createMemoryStorage();
    const key = draftKeyFor("sess-long");
    saveDraft(key, "short", storage);
    flushDrafts(storage);
    saveDraft(key, "x".repeat(5000), storage);
    flushDrafts(storage);
    resetDraftMemoryForTests();
    assert.equal(loadDraft(key, storage), "");
  });
});
