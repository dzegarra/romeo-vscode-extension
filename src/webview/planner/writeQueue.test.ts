import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  daysOffKey,
  parseWriteKey,
  WRITE_DELAY_MS,
  WriteQueue,
  writeKey,
  type Batch,
  type QueueItem,
} from "./writeQueue.ts";

const hours = (n: number, p = "ana", s = "s1"): QueueItem => ({
  kind: "hours",
  personId: p,
  teamId: "t",
  sprintId: s,
  hours: { Dev: n },
});
const K = writeKey("ana", "t", "s1");

let sent: Batch[];
let q: WriteQueue;
beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  q = new WriteQueue((b) => sent.push(b));
});
afterEach(() => {
  q.dispose();
  vi.useRealTimers();
});

describe("WriteQueue", () => {
  it("holds an hours edit with no timer until flush: the steps of one visit are one write", () => {
    q.hold(K, hours(1));
    q.hold(K, hours(2));
    vi.advanceTimersByTime(WRITE_DELAY_MS * 5);
    expect(sent).toHaveLength(0);
    expect(q.waiting()).toEqual([K]);
    expect(q.sending().size).toBe(0);
    q.flush([K]);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.items).toEqual([hours(2)]);
  });

  it("a held key in flight sends its next edit after the result", () => {
    q.hold(K, hours(1));
    q.flush([K]);
    q.hold(K, hours(2));
    q.flush([K]);
    expect(sent).toHaveLength(1);
    q.settle(1);
    expect(sent.map((b) => b.items)).toEqual([[hours(1)], [hours(2)]]);
  });

  it("flush of several keys is one message", () => {
    const k2 = writeKey("ana", "t", "s2");
    q.hold(K, hours(1));
    q.hold(k2, hours(1, "ana", "s2"));
    q.flush(q.waiting());
    expect(sent).toHaveLength(1);
    expect(sent[0]?.keys).toEqual([K, k2]);
  });

  it("days off: written 1.5 s after the last step: the steps of one pause are one write", () => {
    q.put(K, hours(1));
    vi.advanceTimersByTime(1000);
    q.put(K, hours(2));
    vi.advanceTimersByTime(1000);
    expect(sent).toHaveLength(0);
    vi.advanceTimersByTime(WRITE_DELAY_MS - 1000);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.items).toEqual([hours(2)]);
    expect(sent[0]?.keys).toEqual([K]);
  });

  it("sends keys that are due together in one message", () => {
    q.put(K, hours(1));
    q.put(writeKey("ana", "t", "s2"), hours(1, "ana", "s2"));
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.keys).toHaveLength(2);
  });

  it("flush writes everything at once, a key's flush only that key", () => {
    const other = daysOffKey("ana");
    q.put(K, hours(1));
    q.put(other, { kind: "daysOff", personId: "ana", ranges: [] });
    q.flush(K);
    expect(sent.map((b) => b.keys)).toEqual([[K]]);
    q.settle(1);
    q.flush();
    expect(sent.map((b) => b.keys)).toEqual([[K], [other]]);
    vi.advanceTimersByTime(WRITE_DELAY_MS * 2);
    expect(sent).toHaveLength(2);
  });

  it("sends a join at once", () => {
    q.put(
      "join|1",
      { kind: "join", edit: { personId: "a", teamId: "t", fromSprintId: "s1" } as never },
      true,
    );
    expect(sent).toHaveLength(1);
  });

  it("queues the next edit of a key in flight until its result", () => {
    q.put(K, hours(1));
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    expect(sent).toHaveLength(1);
    q.put(K, hours(2));
    vi.advanceTimersByTime(WRITE_DELAY_MS * 3);
    expect(sent).toHaveLength(1);
    expect(q.hasWaiting()).toBe(true);
    expect(q.settle(1)?.items).toEqual([hours(1)]);
    expect(sent).toHaveLength(2);
    expect(sent[1]?.items).toEqual([hours(2)]);
  });

  it("does not hold a flush of a key in flight, and sends it after the result", () => {
    q.put(K, hours(1));
    q.flush();
    q.put(K, hours(2));
    q.flush();
    expect(sent).toHaveLength(1);
    q.settle(1);
    expect(sent).toHaveLength(2);
  });

  it("cancel drops a waiting edit", () => {
    q.put(K, hours(1));
    q.cancel(K);
    vi.advanceTimersByTime(WRITE_DELAY_MS * 2);
    expect(sent).toHaveLength(0);
    expect(q.keys().size).toBe(0);
  });

  it("takePending returns the waiting edits and writes nothing", () => {
    q.put(K, hours(1));
    expect(q.takePending()).toEqual([[K, hours(1)]]);
    vi.advanceTimersByTime(WRITE_DELAY_MS * 2);
    expect(sent).toHaveLength(0);
  });

  it("keys lists waiting and in-flight keys; settle of an unknown seq does nothing", () => {
    q.put(K, hours(1));
    q.flush();
    q.put("x|daysOff", { kind: "daysOff", personId: "x", ranges: [] });
    expect([...q.keys()].sort()).toEqual([K, "x|daysOff"].sort());
    expect(q.inFlight(K)).toBe(true);
    expect([...q.sending()]).toEqual([K]);
    expect(q.settle(99)).toBeUndefined();
    expect(q.settleAll()).toHaveLength(1);
    expect(q.inFlight(K)).toBe(false);
  });
});

describe("keys", () => {
  it("parses a host key", () => {
    expect(parseWriteKey(K)).toEqual({ personId: "ana", teamId: "t", sprintId: "s1" });
    expect(parseWriteKey("ana|daysOff")).toBeUndefined();
  });
});
