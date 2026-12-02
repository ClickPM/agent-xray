import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mergeTraceEvents } from "./trace-api";
import type { TraceEvent } from "./types";

const ev = (seq: number, eventType = "message_update"): TraceEvent => ({
  seq,
  eventType,
  mode: "notify",
  timestamp: 1000 + seq * 10,
  data: { type: eventType },
});

describe("mergeTraceEvents", () => {
  it("appends incoming events when previous list is empty", () => {
    const batch = [ev(1), ev(2), ev(3)];
    const result = mergeTraceEvents([], batch, 10);
    assert.deepEqual(result, batch);
  });

  it("deduplicates overlapping or out-of-order seqs", () => {
    const prev = [ev(1), ev(2), ev(3)];
    const incoming = [ev(2), ev(3), ev(4), ev(4), ev(5)];
    const result = mergeTraceEvents(prev, incoming, 10);
    assert.deepEqual(
      result.map((e) => e.seq),
      [1, 2, 3, 4, 5],
    );
  });

  it("returns original reference when incoming is empty or all duplicates", () => {
    const prev = [ev(1), ev(2)];
    assert.equal(mergeTraceEvents(prev, [], 10), prev);
    assert.equal(mergeTraceEvents(prev, [ev(1), ev(2)], 10), prev);
  });

  it("truncates oldest events when total exceeds max", () => {
    const prev = [ev(1), ev(2), ev(3)];
    const incoming = [ev(4), ev(5), ev(6)];
    const result = mergeTraceEvents(prev, incoming, 4);
    assert.deepEqual(
      result.map((e) => e.seq),
      [3, 4, 5, 6],
    );
  });
});
