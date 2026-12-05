import { describe, expect, it } from "vitest";
import type { ProcessModel } from "../process/model";
import { ITERATION_FIELD, planMove, type MoveItem, type MoveTask } from "./move";

const process: ProcessModel = {
  types: [
    {
      name: "Req",
      disabled: false,
      states: [
        { name: "New", category: "Proposed" },
        { name: "Doing", category: "InProgress" },
      ],
    },
    {
      name: "Job",
      disabled: false,
      states: [
        { name: "Open", category: "Proposed" },
        { name: "Active", category: "InProgress" },
        { name: "Finished", category: "Completed" },
      ],
    },
  ],
  bugTypes: [],
  hiddenTypes: [],
};
const from = "P\\R\\Sprint 1";
const target = { path: "P\\R\\Sprint 2", name: "Sprint 2" };
const item: MoveItem = { id: 1, rev: 7, type: "Req", state: "New", iterationPath: from };
const task = (id: number, state: string, path = from): MoveTask => ({
  id,
  rev: id * 10,
  type: "Job",
  state,
  title: `t${String(id)}`,
  iterationPath: path,
});

describe("planMove", () => {
  it("moves the item and the Proposed Tasks, each PATCH with test /rev", () => {
    const plan = planMove({ process, item, tasks: [task(2, "Open"), task(3, "Active")], target });
    expect(plan.ids).toEqual([1, 2]);
    expect(plan.steps[0]?.request.ops).toEqual([
      { op: "test", path: "/rev", value: 7 },
      { op: "add", path: `/fields/${ITERATION_FIELD}`, value: target.path },
    ]);
    expect(plan.steps[1]?.request.ops[0]).toEqual({ op: "test", path: "/rev", value: 20 });
    expect(plan.steps[0]?.revert).toEqual([
      { op: "add", path: `/fields/${ITERATION_FIELD}`, value: from },
    ]);
  });

  it("names the children from the task level, or neutrally", () => {
    const base = { process, item, tasks: [task(2, "Open")], target };
    expect(planMove({ ...base, childName: "Jobs" }).dialog?.lines[1]?.label).toBe("1 Job");
    expect(planMove(base).dialog?.lines[1]?.label).toBe("1 child item");
    expect(planMove(base).steps[1]?.request.describe).toBe("Move child item #2 to Sprint 2");
  });

  it("lists the Tasks in another category as staying and asks for the dialog", () => {
    const plan = planMove({
      process,
      item,
      tasks: [task(3, "Active"), task(4, "Finished")],
      target,
    });
    expect(plan.ids).toEqual([1]);
    expect(plan.needsDialog).toBe(true);
    expect(plan.dialog?.staying.map((t) => t.id)).toEqual([3, 4]);
    expect(plan.dialog?.lines[1]?.tone).toBe("warn");
  });

  it("an unknown state stays (never guessed by name)", () => {
    const plan = planMove({ process, item, tasks: [task(5, "Weird")], target });
    expect(plan.ids).toEqual([1]);
    expect(plan.dialog?.staying[0]?.category).toBe("Unknown");
  });

  it("no Tasks and a Proposed item: no dialog", () => {
    const plan = planMove({ process, item, tasks: [], target });
    expect(plan.needsDialog).toBe(false);
    expect(plan.dialog).toBeUndefined();
    expect(plan.ids).toEqual([1]);
  });

  it("a started item asks for the dialog", () => {
    const plan = planMove({ process, item: { ...item, state: "Doing" }, tasks: [], target });
    expect(plan.dialog?.started).toBe(true);
  });

  it("a Proposed Task already in the target is not written", () => {
    const plan = planMove({ process, item, tasks: [task(2, "Open", target.path)], target });
    expect(plan.ids).toEqual([1]);
  });

  it("refuses a move to the sprint it is in, case aside", () => {
    const plan = planMove({
      process,
      item: { ...item, iterationPath: target.path.toUpperCase() },
      tasks: [],
      target,
    });
    expect(plan.steps).toEqual([]);
    expect(plan.refusal).toMatch(/already/);
  });

  it("writes no Feature or Epic dates", () => {
    const plan = planMove({ process, item, tasks: [task(2, "Open")], target });
    const fields = plan.steps.flatMap((s) => s.request.ops.map((o) => o.path));
    expect(fields.filter((p) => p !== "/rev")).toEqual([
      `/fields/${ITERATION_FIELD}`,
      `/fields/${ITERATION_FIELD}`,
    ]);
  });
});
