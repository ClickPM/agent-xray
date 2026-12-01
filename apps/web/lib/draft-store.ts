// 移植自 @agegr/pi-web@0.20.0 `lib/draft-store.ts`:
// 按会话维度在内存 + localStorage 持久化未发送草稿(刷新后保留,发送成功即立刻清除),
// 避免草稿刷爆存储(最多保留 20 条、单条上限 4000 字)。

export interface DraftStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const STORAGE_PREFIX = "xray:draft:";
const MAX_STORED_DRAFTS = 20;
const MAX_STORED_DRAFT_LENGTH = 4_000;
const STORE_INTERVAL_MS = 300;

const memDrafts = new Map<string, string>();
const pendingWrites = new Set<string>();
let writeTimer: ReturnType<typeof setTimeout> | null = null;
let listenersBound = false;

function defaultStorage(): DraftStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function draftKeyFor(sessionId: string | null): string {
  return sessionId ? `session:${sessionId}` : "new";
}

function storedKeys(storage: DraftStorage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith(STORAGE_PREFIX)) keys.push(k);
  }
  return keys;
}

function readTimestamp(storage: DraftStorage, storageKey: string): number {
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { at?: unknown };
    return typeof parsed?.at === "number" && Number.isFinite(parsed.at) ? parsed.at : 0;
  } catch {
    return 0;
  }
}

function evictOldest(storage: DraftStorage): void {
  const keys = storedKeys(storage);
  if (keys.length <= MAX_STORED_DRAFTS) return;
  keys
    .map((k) => ({ k, at: readTimestamp(storage, k) }))
    .sort((a, b) => b.at - a.at)
    .slice(MAX_STORED_DRAFTS)
    .forEach(({ k }) => {
      try {
        storage.removeItem(k);
      } catch {
        // best-effort
      }
    });
}

function writeNow(storage: DraftStorage, key: string): void {
  const storageKey = STORAGE_PREFIX + key;
  const text = memDrafts.get(key) ?? "";
  try {
    if (!text || text.length > MAX_STORED_DRAFT_LENGTH) {
      storage.removeItem(storageKey);
      return;
    }
    const isNew = storage.getItem(storageKey) === null;
    storage.setItem(storageKey, JSON.stringify({ text, at: Date.now() }));
    if (isNew) evictOldest(storage);
  } catch {
    try {
      storage.removeItem(storageKey);
    } catch {
      // storage quota / private mode
    }
  }
}

export function flushDrafts(storage: DraftStorage | null = defaultStorage()): void {
  if (writeTimer !== null) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  const keys = [...pendingWrites];
  pendingWrites.clear();
  if (!storage) return;
  for (const key of keys) writeNow(storage, key);
}

function bindFlushListeners(): void {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;
  window.addEventListener("pagehide", () => flushDrafts());
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushDrafts();
    });
  }
}

export function loadDraft(key: string, storage: DraftStorage | null = defaultStorage()): string {
  if (memDrafts.has(key)) return memDrafts.get(key) ?? "";
  if (!storage) return "";
  try {
    const raw = storage.getItem(STORAGE_PREFIX + key);
    if (!raw) return "";
    const parsed = JSON.parse(raw) as { text?: unknown };
    if (typeof parsed?.text !== "string" || parsed.text.length > MAX_STORED_DRAFT_LENGTH) return "";
    memDrafts.set(key, parsed.text);
    return parsed.text;
  } catch {
    return "";
  }
}

export function saveDraft(key: string, text: string, storage: DraftStorage | null = defaultStorage()): void {
  if (!text) {
    clearDraft(key, storage);
    return;
  }
  memDrafts.set(key, text);
  if (!storage) return;
  bindFlushListeners();
  pendingWrites.add(key);
  if (writeTimer === null) {
    writeTimer = setTimeout(() => flushDrafts(storage), STORE_INTERVAL_MS);
  }
}

export function clearDraft(key: string, storage: DraftStorage | null = defaultStorage()): void {
  memDrafts.delete(key);
  pendingWrites.delete(key);
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_PREFIX + key);
  } catch {
    // best-effort
  }
}

export function resetDraftMemoryForTests(): void {
  if (writeTimer !== null) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  memDrafts.clear();
  pendingWrites.clear();
}
