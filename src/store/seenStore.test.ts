import { describe, expect, it, vi } from "vitest";
import type { MyWorkList, WorkItemCard } from "../core/myWork/model";
import { Emitter } from "../core/emitter";
import type { MyWorkState } from "./myWorkStore";
import { SeenStore, seenKey } from "./seenStore";

// The seen revisions in the global state (004 T024, 006 T018, FR-013).

const ME = "me-id";
const card = (id: number, rev: number, changedById = "someone"): WorkItemCard =>
  ({ id, rev, changedById }) as WorkItemCard;
const stateOf = (...cards: WorkItemCard[]): MyWorkState =>
  ({
    kind: "ready",
    data: {
      list: {
        groups: [{ cards: { open: cards, closed: [] }, other: { open: [], closed: [] } }],
      } as unknown as MyWorkList,
      connection: { org: "Example-Org" },
      me: { id: ME },
    },
  }) as unknown as MyWorkState;

function setup(initial: MyWorkState) {
  const emitter = new Emitter<MyWorkState>();
  const myWork = { state: initial, onDidChange: emitter.event };
  const data = new Map<string, unknown>();
  const storage = {
    get: <T>(k: string) => data.get(k) as T | undefined,
    update: vi.fn(async (k: string, v: unknown) => {
      data.set(k, v);
    }),
  };
  const store = new SeenStore({ myWork, storage });
  const next = (s: MyWorkState) => {
    myWork.state = s;
    emitter.fire(s);
  };
  return { store, data, storage, next };
}

describe("SeenStore", () => {
  it("first load: recorded per organization as id → revision, no dots", () => {
    const { store, data } = setup(stateOf(card(1, 3)));
    expect(store.changed.size).toBe(0);
    expect(data.get(seenKey("Example-Org"))).toEqual({ "1": 3 });
    expect(seenKey("Example-Org")).toBe("mywork.seen:example-org");
  });

  it("a refresh that brings someone else's change shows the dot; seeing it clears it", () => {
    const { store, next } = setup(stateOf(card(1, 3)));
    const changes = vi.fn();
    store.onDidChange(changes);
    next(stateOf(card(1, 4)));
    expect([...store.changed]).toEqual([1]);
    store.seen(1);
    expect(store.changed.size).toBe(0);
    expect(changes).toHaveBeenCalledTimes(2);
  });

  it("Mark all as seen", () => {
    const { store, next } = setup(stateOf(card(1, 3), card(2, 1)));
    next(stateOf(card(1, 4), card(2, 2)));
    expect(store.changed.size).toBe(2);
    store.markAll();
    expect(store.changed.size).toBe(0);
  });

  it("no write when nothing changed; a damaged entry starts again", () => {
    const { storage, next, data } = setup(stateOf(card(1, 3)));
    storage.update.mockClear();
    next(stateOf(card(1, 3)));
    expect(storage.update).not.toHaveBeenCalled();
    data.set(seenKey("Example-Org"), { "1": "x" });
    next(stateOf(card(1, 5)));
    expect(data.get(seenKey("Example-Org"))).toEqual({ "1": 5 });
  });

  it("no list, no dots", () => {
    const { store, next } = setup(stateOf(card(1, 3)));
    next(stateOf(card(1, 4)));
    next({ kind: "loading" });
    expect(store.changed.size).toBe(0);
  });
});
