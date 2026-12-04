import { describe, expect, it, vi } from "vitest";
import { RulesStore } from "./rulesStore";

function make(initial: Record<string, unknown> = {}) {
  const values = { ...initial };
  const store = new RulesStore({ get: (k) => values[k] });
  return { values, store };
}

describe("RulesStore", () => {
  it("starts with every rule off and wants no reads", () => {
    const { store } = make();
    expect(store.wants("duplicates")).toBe(false);
    expect(store.settings.workItems.tasksOpenWhenFinished).toBe(false);
  });

  it("recomputes on refresh and fires only when something changed", () => {
    const { values, store } = make();
    const seen = vi.fn();
    store.onDidChange(seen);
    store.refresh();
    expect(seen).not.toHaveBeenCalled();
    values["tasksOpenWhenFinished"] = true;
    values["duplicates"] = true;
    store.refresh();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(store.settings.workItems.tasksOpenWhenFinished).toBe(true);
    expect(store.wants("duplicates")).toBe(true);
  });

  it("drops the cache of a rule that turns off (SC-003)", () => {
    const { values, store } = make({ duplicates: true });
    const drop = vi.fn();
    const other = vi.fn();
    store.registerCache("duplicates", drop);
    store.registerCache("notInSprintPlan", other);
    values["tasksOpenWhenFinished"] = true;
    store.refresh();
    expect(drop).not.toHaveBeenCalled();
    values["duplicates"] = false;
    store.refresh();
    expect(drop).toHaveBeenCalledTimes(1);
  });
});

describe("RulesStore reads (025 FR-008)", () => {
  const other = (id: number, rev = 1) => ({ id, rev, state: "Active", iterationPath: "P\\S1" });

  function withReads(initial: Record<string, unknown> = {}) {
    const values = { ...initial };
    const readOthers = vi.fn(async (_org: string, ids: readonly number[]) =>
      ids.map((i) => other(i)),
    );
    const readPlans = vi.fn(async () => [{ name: "T" }]);
    const store = new RulesStore({ get: (k) => values[k], readOthers, readPlans });
    return { values, store, readOthers, readPlans };
  }

  it("asks nothing while the rules are off", async () => {
    const { store, readOthers, readPlans } = withReads();
    await store.readDuplicates("org", [1, 2]);
    await store.readTeamPlans();
    expect(readOthers).not.toHaveBeenCalled();
    expect(readPlans).not.toHaveBeenCalled();
    expect(store.originals.size).toBe(0);
    expect(store.teamPlans).toBeUndefined();
  });

  it("reads the duplicate originals in one batch, with no request when there is no id", async () => {
    const { store, readOthers } = withReads({ duplicates: true });
    await store.readDuplicates("org", []);
    expect(readOthers).not.toHaveBeenCalled();
    await store.readDuplicates("org", [5, 5, 6]);
    expect(readOthers).toHaveBeenCalledTimes(1);
    expect(readOthers).toHaveBeenCalledWith("org", [5, 6]);
    expect([...store.originals.keys()]).toEqual([5, 6]);
  });

  it("fires only when an id or its revision changed", async () => {
    const { store, readOthers } = withReads({ duplicates: true });
    const seen = vi.fn();
    store.onDidChangeData(seen);
    await store.readDuplicates("org", [5]);
    await store.readDuplicates("org", [5]);
    expect(seen).toHaveBeenCalledTimes(1);
    readOthers.mockResolvedValueOnce([other(5, 2)]);
    await store.readDuplicates("org", [5]);
    expect(seen).toHaveBeenCalledTimes(2);
    expect(store.originals.get(5)?.rev).toBe(2);
  });

  it("keeps what it holds and stays silent when a read fails", async () => {
    const { store, readOthers } = withReads({ duplicates: true });
    await store.readDuplicates("org", [5]);
    readOthers.mockRejectedValueOnce(new Error("boom"));
    await store.readDuplicates("org", [5]);
    expect(store.originals.has(5)).toBe(true);
  });

  it("reads the team plans only while notInSprintPlan is on", async () => {
    const { store, readPlans } = withReads({ notInSprintPlan: true });
    await store.readTeamPlans();
    expect(store.teamPlans).toEqual([{ name: "T" }]);
    expect(readPlans).toHaveBeenCalledTimes(1);
  });

  it("drops the reads when their rule turns off, and keeps an answer that arrives late out", async () => {
    const { values, store } = withReads({ duplicates: true, notInSprintPlan: true });
    await store.readDuplicates("org", [5]);
    await store.readTeamPlans();
    values["duplicates"] = false;
    values["notInSprintPlan"] = false;
    store.refresh();
    expect(store.originals.size).toBe(0);
    expect(store.teamPlans).toBeUndefined();

    values["duplicates"] = true;
    store.refresh();
    const pending = store.readDuplicates("org", [9]);
    values["duplicates"] = false;
    store.refresh();
    await pending;
    expect(store.originals.size).toBe(0);
  });
});
