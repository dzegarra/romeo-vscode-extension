import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Snooze } from "../core/rules/snooze";
import { SNOOZES_KEY, SnoozeStore } from "./snoozeStore";

// The snoozes in the global state (054, FR-007, FR-008).

const snooze = (id: number, end: number, rule = "r"): Snooze => ({
  project: "P",
  kind: "wi",
  id,
  rule,
  end,
});

let now = 1_000;
function setup(initial?: unknown) {
  const data = new Map<string, unknown>();
  if (initial !== undefined) data.set(SNOOZES_KEY, initial);
  const storage = {
    get: <T>(k: string) => data.get(k) as T | undefined,
    update: vi.fn(async (k: string, v: unknown) => {
      data.set(k, v);
    }),
  };
  const store = new SnoozeStore({ storage, now: () => now });
  const changes = vi.fn();
  store.onDidChange(changes);
  return { store, data, storage, changes };
}

beforeEach(() => {
  vi.useFakeTimers();
  now = 1_000;
});
afterEach(() => vi.useRealTimers());

describe("SnoozeStore", () => {
  it("adds, lists and removes, firing onDidChange", () => {
    const { store, data, changes } = setup();
    store.add(snooze(1, 5_000), snooze(2, 6_000));
    expect(store.list().map((s) => s.id)).toEqual([1, 2]);
    expect(data.get(SNOOZES_KEY)).toHaveLength(2);
    expect(changes).toHaveBeenCalledTimes(1);
    store.remove((s) => s.id === 1);
    expect(store.list().map((s) => s.id)).toEqual([2]);
    expect(changes).toHaveBeenCalledTimes(2);
    store.remove((s) => s.id === 99);
    expect(changes).toHaveBeenCalledTimes(2);
  });

  it("a second snooze of the same alert replaces the first", () => {
    const { store } = setup();
    store.add(snooze(1, 5_000));
    store.add(snooze(1, 9_000));
    expect(store.list()).toEqual([snooze(1, 9_000)]);
  });

  it("prunes ended snoozes on read, and on write", () => {
    const { store, data, storage } = setup([snooze(1, 500), snooze(2, 5_000)]);
    expect(store.list().map((s) => s.id)).toEqual([2]);
    expect(storage.update).toHaveBeenCalled();
    expect(data.get(SNOOZES_KEY)).toEqual([snooze(2, 5_000)]);
    now = 6_000;
    store.add(snooze(3, 9_000));
    expect(data.get(SNOOZES_KEY)).toEqual([snooze(3, 9_000)]);
  });

  it("ignores damaged stored data", () => {
    expect(setup("nope").store.list()).toEqual([]);
    expect(setup([{ id: 1 }, snooze(2, 5_000)]).store.list()).toEqual([snooze(2, 5_000)]);
  });

  it("fires at the soonest end, prunes, and arms for the next", () => {
    const { store, data, changes } = setup();
    store.add(snooze(1, 3_000), snooze(2, 8_000));
    changes.mockClear();
    now = 3_000;
    vi.advanceTimersByTime(2_000);
    expect(changes).toHaveBeenCalledTimes(1);
    expect(data.get(SNOOZES_KEY)).toEqual([snooze(2, 8_000)]);
    expect(vi.getTimerCount()).toBe(1);
    now = 8_000;
    vi.advanceTimersByTime(5_000);
    expect(changes).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("re-arms when a sooner snooze is added or the soonest is removed", () => {
    const { store, changes } = setup();
    store.add(snooze(1, 9_000));
    store.add(snooze(2, 3_000));
    expect(vi.getTimerCount()).toBe(1);
    changes.mockClear();
    now = 3_000;
    vi.advanceTimersByTime(2_000);
    expect(changes).toHaveBeenCalledTimes(1);
    store.remove((s) => s.id === 1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("arms from what is already stored, and clears on dispose", () => {
    const { store, changes } = setup([snooze(1, 5_000)]);
    expect(vi.getTimerCount()).toBe(1);
    store.dispose();
    expect(vi.getTimerCount()).toBe(0);
    now = 5_000;
    vi.advanceTimersByTime(10_000);
    expect(changes).not.toHaveBeenCalled();
    store.add(snooze(2, 9_000));
    expect(vi.getTimerCount()).toBe(0);
  });
});
