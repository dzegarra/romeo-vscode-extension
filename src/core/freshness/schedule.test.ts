import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RefreshSchedule, type CycleKind } from "./schedule";

const FAST = 120_000;
const SLOW = 600_000;

function setup(opts: { throttledUntil?: () => number | undefined } = {}) {
  const runs: CycleKind[] = [];
  const cleared = vi.fn();
  const s = new RefreshSchedule({
    fastMs: FAST,
    slowMs: SLOW,
    run: (kind) => {
      runs.push(kind);
    },
    clearCaches: cleared,
    now: () => Date.now(),
    throttledUntil: opts.throttledUntil,
  });
  return { s, runs, cleared };
}

describe("RefreshSchedule (006 FR-006, FR-007)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-16T09:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("the fast cycle runs only while a view is visible", () => {
    const { s, runs } = setup();
    s.start();
    vi.advanceTimersByTime(FAST * 3);
    expect(runs.filter((k) => k === "fast")).toHaveLength(0);
    s.setVisible(true);
    runs.length = 0; // the refresh on becoming visible is tested below
    vi.advanceTimersByTime(FAST);
    expect(runs.filter((k) => k === "fast")).toHaveLength(1);
    s.setVisible(false);
    vi.advanceTimersByTime(FAST * 3);
    expect(runs.filter((k) => k === "fast")).toHaveLength(1);
    s.stop();
  });

  it("the slow cycle runs every 10 minutes", () => {
    const { s, runs } = setup();
    s.start();
    s.setVisible(true);
    vi.advanceTimersByTime(SLOW * 2);
    expect(runs.filter((k) => k === "slow")).toHaveLength(2);
    s.stop();
  });

  it("pauses while the organization is throttled and resumes after", () => {
    let until: number | undefined = Date.now() + FAST * 2 + 1;
    const { s, runs } = setup({ throttledUntil: () => until });
    s.start();
    s.setVisible(true);
    vi.advanceTimersByTime(FAST * 2);
    expect(runs).toHaveLength(0);
    until = undefined;
    vi.advanceTimersByTime(FAST);
    expect(runs.filter((k) => k === "fast")).toHaveLength(1);
    s.stop();
  });

  it("wake from sleep: one refresh, not the missed ones", () => {
    const { s, runs } = setup();
    s.start();
    s.setVisible(true);
    runs.length = 0;
    s.wake();
    expect(runs).toEqual(["fast"]);
    s.stop();
  });

  it("wake while no view is visible does nothing", () => {
    const { s, runs } = setup();
    s.start();
    s.wake();
    expect(runs).toEqual([]);
    s.stop();
  });

  it("Refresh runs a full cycle and clears the process and team caches", () => {
    const { s, runs, cleared } = setup();
    s.start();
    s.refresh();
    expect(cleared).toHaveBeenCalledTimes(1);
    expect(runs).toEqual(["full"]);
    s.stop();
  });

  it("a visible view showing up after a long hidden time refreshes at once", () => {
    const { s, runs } = setup();
    s.start();
    vi.advanceTimersByTime(FAST * 5);
    s.setVisible(true);
    expect(runs).toEqual(["fast"]);
    s.stop();
  });

  it("stop() cancels every timer", () => {
    const { s, runs } = setup();
    s.start();
    s.setVisible(true);
    runs.length = 0;
    s.stop();
    vi.advanceTimersByTime(SLOW * 2);
    expect(runs).toEqual([]);
  });
});
