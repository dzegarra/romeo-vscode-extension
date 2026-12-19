import { describe, expect, it } from "vitest";
import { createCapacityUi } from "./capacityUiStore.ts";

describe("capacityUi store", () => {
  it("toggles folds, people and rows by key", () => {
    const { getState } = createCapacityUi();
    getState().toggleFold("a");
    getState().toggleFold("b");
    getState().toggleFold("a");
    expect(Object.keys(getState().folds)).toEqual(["b"]);
    getState().togglePerson("p");
    getState().toggleRow("r");
    expect(getState().openPeople).toEqual({ p: true });
    expect(getState().openRows).toEqual({ r: true });
    getState().toggleUnassigned();
    expect(getState().unassignedOpen).toBe(true);
  });

  it("replaces folds as one update and keeps the object when only reading", () => {
    const store = createCapacityUi();
    store.getState().setFolds(["x", "y"]);
    expect(store.getState().folds).toEqual({ x: true, y: true });
    let seen = 0;
    store.subscribe((s, prev) => {
      if (s.folds !== prev.folds) seen += 1;
    });
    store.getState().toggleRow("r");
    expect(seen).toBe(0);
    store.getState().setFolds([]);
    expect(seen).toBe(1);
  });

  it("holds and clears pending hours", () => {
    const store = createCapacityUi();
    store.getState().setPending({ p: { "t/s": { a: 2 } } });
    expect(store.getState().pending.p?.["t/s"]).toEqual({ a: 2 });
    store.getState().clearPending();
    expect(store.getState().pending).toEqual({});
  });

  it("sets, adds and clears marks", () => {
    const store = createCapacityUi();
    store.getState().setMark("k", { state: "writing" });
    store.getState().addMarks({ j: { state: "notSaved", message: "m" } });
    expect(Object.keys(store.getState().marks)).toEqual(["k", "j"]);
    const before = store.getState();
    store.getState().clearMark("none");
    expect(store.getState()).toBe(before);
    store.getState().clearMark("k");
    expect(Object.keys(store.getState().marks)).toEqual(["j"]);
    store.getState().clearMarks();
    expect(store.getState().marks).toEqual({});
  });

  it("resets with the saved rows", () => {
    const store = createCapacityUi();
    store.getState().toggleFold("a");
    store.getState().reset(["r1", "r2"]);
    expect(store.getState().folds).toEqual({});
    expect(store.getState().openRows).toEqual({ r1: true, r2: true });
  });
});
