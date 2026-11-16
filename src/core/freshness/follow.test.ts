import { describe, expect, it, vi } from "vitest";
import { RecordFollower, ThrottleShare, type PauseHolder } from "./follow";
import { SharedRecords } from "./sharedRecord";
import { MemoryFs } from "./testing/memoryFs";

const ROOT = "/storage/shared-fetch";
const T0 = Date.parse("2026-11-16T09:00:00Z");
const WHERE = { org: "Contoso", project: "Fabrikam", kind: "fast" };

function machine() {
  const fs = new MemoryFs(() => T0);
  return {
    a: new SharedRecords(fs, ROOT, "a"),
    b: new SharedRecords(fs, ROOT, "b"),
  };
}

const write = (r: SharedRecords, writtenAt: number, ids: number[]) =>
  r.write({ ...WHERE, writtenAt, answer: { ids } });

describe("RecordFollower (006 T024, FR-017)", () => {
  it("a newer record written by another window reaches this window at once", async () => {
    const { a, b } = machine();
    const news = vi.fn();
    const follower = new RecordFollower(b, WHERE, news);
    await write(a, T0, [1]);
    await follower.changed();
    expect(news).toHaveBeenCalledTimes(1);
    expect(news.mock.calls[0]?.[0]).toMatchObject({ writer: "a", answer: { ids: [1] } });
  });

  it("once: the several file events of one write are one piece of news", async () => {
    const { a, b } = machine();
    const news = vi.fn();
    const follower = new RecordFollower(b, WHERE, news);
    await write(a, T0, [1]);
    await Promise.all([follower.changed(), follower.changed(), follower.changed()]);
    expect(news).toHaveBeenCalledTimes(1);
    await write(a, T0 + 1, [2]);
    await follower.changed();
    expect(news).toHaveBeenCalledTimes(2);
  });

  it("no echo of its own write", async () => {
    const { b } = machine();
    const news = vi.fn();
    const follower = new RecordFollower(b, WHERE, news);
    await write(b, T0, [1]);
    await follower.changed();
    expect(news).not.toHaveBeenCalled();
  });

  it("a record this window already used is not news; an older one neither", async () => {
    const { a, b } = machine();
    const news = vi.fn();
    const follower = new RecordFollower(b, WHERE, news);
    await write(a, T0, [1]);
    follower.seen(T0);
    await follower.changed();
    expect(news).not.toHaveBeenCalled();
    await write(a, T0 - 1, [0]);
    await follower.changed();
    expect(news).not.toHaveBeenCalled();
  });

  it("a removed or damaged record is not news", async () => {
    const { b } = machine();
    const news = vi.fn();
    await new RecordFollower(b, WHERE, news).changed();
    expect(news).not.toHaveBeenCalled();
  });
});

function fakeGateway(now: () => number) {
  const paused = new Map<string, number>();
  const listeners = new Set<(s: { org: string; until: number | undefined }) => void>();
  const g: PauseHolder & { hit429(org: string, until: number): void } = {
    throttledUntil: (org) => {
      const u = paused.get(org.toLowerCase());
      return u !== undefined && u > now() ? u : undefined;
    },
    pauseUntil: (org, until) => {
      if (until <= (paused.get(org.toLowerCase()) ?? 0)) return;
      paused.set(org.toLowerCase(), until);
      for (const l of listeners) l({ org, until });
    },
    onThrottleChange: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    hit429: (org, until) => g.pauseUntil(org, until),
  };
  return g;
}

describe("ThrottleShare (006 T025, FR-016, SC-004)", () => {
  it("a 429 in one window pauses the other until the same time", async () => {
    const { a, b } = machine();
    const gA = fakeGateway(() => T0);
    const gB = fakeGateway(() => T0);
    const shareA = new ThrottleShare(a, gA, () => T0);
    const shareB = new ThrottleShare(b, gB, () => T0);
    shareA.start();
    shareB.start();
    const writes = vi.spyOn(b, "writeThrottle");

    gA.hit429("Contoso", T0 + 30_000);
    await vi.waitFor(async () => expect(await b.readThrottle("Contoso", T0)).toBeDefined());
    await shareB.changed("Contoso");
    expect(gB.throttledUntil("Contoso")).toBe(T0 + 30_000);
    expect(writes).not.toHaveBeenCalled(); // a pause taken from the file is not written back
  });

  it("its own pause read back changes nothing", async () => {
    const { a } = machine();
    const gA = fakeGateway(() => T0);
    const shareA = new ThrottleShare(a, gA, () => T0);
    shareA.start();
    gA.hit429("Contoso", T0 + 30_000);
    const pause = vi.spyOn(gA, "pauseUntil");
    await shareA.changed("Contoso");
    expect(pause).not.toHaveBeenCalled();
  });

  it("a shorter pause from another window does not shorten this one", async () => {
    const { a, b } = machine();
    const gB = fakeGateway(() => T0);
    gB.hit429("Contoso", T0 + 60_000);
    await a.writeThrottle("Contoso", T0 + 10_000);
    await new ThrottleShare(b, gB, () => T0).changed("Contoso");
    expect(gB.throttledUntil("Contoso")).toBe(T0 + 60_000);
  });

  it("a pause that has passed is ignored", async () => {
    const { a, b } = machine();
    const gB = fakeGateway(() => T0 + 31_000);
    await a.writeThrottle("Contoso", T0 + 30_000);
    await new ThrottleShare(b, gB, () => T0 + 31_000).changed("Contoso");
    expect(gB.throttledUntil("Contoso")).toBeUndefined();
  });
});
