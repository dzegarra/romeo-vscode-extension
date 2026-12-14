import { describe, expect, it } from "vitest";
import { canAssign, capacityLine, dropLabel, planAssign, ASSIGNEE_FIELD } from "./assign";
import { meterOf } from "./load";

const ann = { kind: "person", person: "ann", team: "T1", activities: ["Design"] } as const;

describe("canAssign", () => {
  const item = { team: "T1", activity: "Design" };
  it("allows a person of the team with the activity", () => {
    expect(canAssign("pbiEstimates", item, ann)).toEqual({ ok: true });
  });
  it("refuses with no mode and in Task hours", () => {
    expect(canAssign(undefined, item, ann)).toMatchObject({ ok: false });
    expect(canAssign("taskHours", item, ann)).toMatchObject({ ok: false });
  });
  it("refuses another team and a missing activity", () => {
    expect(canAssign("pbiEstimates", item, { ...ann, team: "T2" })).toEqual({
      ok: false,
      why: "Another team.",
    });
    expect(canAssign("pbiEstimates", item, { ...ann, activities: ["Dev"] }, () => "Ann")).toEqual({
      ok: false,
      why: "Ann has no Design capacity.",
    });
  });
  it("allows any person when the item has no activity", () => {
    expect(canAssign("pbiEstimates", { team: "T1" }, { ...ann, activities: [] })).toEqual({
      ok: true,
    });
  });
  it("allows a pool of its activity or the any-activity pool only", () => {
    expect(
      canAssign("pbiEstimates", item, { kind: "pool", team: "T1", activity: "Design" }).ok,
    ).toBe(true);
    expect(canAssign("pbiEstimates", item, { kind: "pool", team: "T1", activity: "Dev" }).ok).toBe(
      false,
    );
    expect(canAssign("pbiEstimates", { team: "T1" }, { kind: "pool", team: "T1" }).ok).toBe(true);
    expect(
      canAssign("pbiEstimates", { team: "T1" }, { kind: "pool", team: "T1", activity: "Dev" }).ok,
    ).toBe(false);
  });
});

describe("dropLabel", () => {
  it("names the person and sprint, or says why not", () => {
    expect(dropLabel({ ok: true }, "Bo", "Sprint 7")).toBe("Give to Bo · Sprint 7");
    expect(dropLabel({ ok: true }, undefined, "Sprint 7")).toBe("Unassign · Sprint 7");
    expect(dropLabel({ ok: true }, "Bo", undefined)).toBe("Give to Bo");
    expect(dropLabel({ ok: false, why: "Another team." }, "Bo", "Sprint 7")).toBe("Another team.");
  });
});

describe("capacityLine", () => {
  it("shows the load before and after, over in warn", () => {
    const meter = meterOf([{ id: 1, amount: 6, category: "Proposed" }], 8, "");
    expect(capacityLine("Bo", "Sprint 7", meter, 1)).toEqual({
      label: "Bo · Sprint 7",
      text: "6/8 → 7/8",
      tone: "plain",
    });
    expect(capacityLine("Bo", "Sprint 7", meter, 3)).toMatchObject({
      text: "6/8 → 9/8, over",
      tone: "warn",
    });
  });
  it("says so with no capacity", () => {
    const line = capacityLine("Bo", "Sprint 7", meterOf([], undefined, ""), 2);
    expect(line).toMatchObject({ text: "Bo has no capacity in Sprint 7", tone: "warn" });
  });
});

describe("planAssign", () => {
  const read = (id: number, over: object = {}) => ({
    id,
    rev: 5,
    assignee: "ann@x",
    iterationPath: "P\\R\\Sprint 6",
    state: "Active",
    started: false,
    ...over,
  });
  it("plans one PATCH with the assignee and the sprint, and a dialog", () => {
    const plan = planAssign({
      items: [read(10)],
      to: "bo@x",
      toName: "Bo",
      nameOf: () => "Ann",
      sprint: { path: "P\\R\\Sprint 7" },
      capacity: [{ sprint: "P\\R\\Sprint 7", meter: meterOf([], 8, ""), estimate: 3 }],
    });
    expect(plan.refusal).toBeUndefined();
    expect(plan.ids).toEqual([10]);
    const step = plan.steps[0]!;
    expect(step.request.ops).toEqual([
      { op: "test", path: "/rev", value: 5 },
      { op: "replace", path: `/fields/${ASSIGNEE_FIELD}`, value: "bo@x" },
      { op: "add", path: "/fields/System.IterationPath", value: "P\\R\\Sprint 7" },
    ]);
    expect(step.revert).toEqual([
      { op: "add", path: `/fields/${ASSIGNEE_FIELD}`, value: "ann@x" },
      { op: "add", path: "/fields/System.IterationPath", value: "P\\R\\Sprint 6" },
    ]);
    expect(step.lines).toHaveLength(2);
    expect(plan.dialog.lines.map((l) => l.text)).toEqual([
      "Ann → Bo · Sprint 6 → Sprint 7",
      "0/8 → 3/8",
    ]);
  });
  it("keeps the sprint when none is given and warns for a started item", () => {
    const plan = planAssign({ items: [read(10, { started: true })], to: "bo@x" });
    expect(plan.steps[0]!.request.ops).toHaveLength(2);
    expect(plan.steps[0]!.lines).toBeUndefined();
    expect(plan.dialog.started).toBe(true);
    expect(plan.dialog.lines[1]).toMatchObject({ label: "started", tone: "warn" });
  });
  it("leaves an item unassigned on a pool, restoring the old one on undo", () => {
    const plan = planAssign({ items: [read(10)] });
    expect(plan.steps[0]!.request.ops[1]).toEqual({
      op: "remove",
      path: `/fields/${ASSIGNEE_FIELD}`,
    });
    expect(plan.dialog.lines[0]!.text).toBe("ann@x → unassigned");
  });
  it("skips an item that already has it and refuses when nothing changes", () => {
    const plan = planAssign({ items: [read(10, { assignee: "bo@x" })], to: "bo@x" });
    expect(plan.steps).toEqual([]);
    expect(plan.refusal).toBeDefined();
    const several = planAssign({ items: [read(10, { assignee: "bo@x" }), read(11)], to: "bo@x" });
    expect(several.ids).toEqual([11]);
  });
  it("removes the field on undo when the item was unassigned", () => {
    const plan = planAssign({ items: [read(10, { assignee: undefined })], to: "bo@x" });
    expect(plan.steps[0]!.revert).toEqual([{ op: "remove", path: `/fields/${ASSIGNEE_FIELD}` }]);
  });
  it("gives no iteration move when the target is the item's own path (the release node)", () => {
    const node = "My Scrum project\\Release 1";
    const plan = planAssign({
      items: [read(10, { iterationPath: node })],
      to: "bo@x",
      toName: "Bo",
      nameOf: () => "Ann",
      sprint: { path: node.toLowerCase(), name: "Release 1" },
      capacity: [{ sprint: node, meter: meterOf([], 6, ""), estimate: 3 }],
    });
    const step = plan.steps[0]!;
    expect(step.request.ops).toHaveLength(2);
    expect(step.revert).toHaveLength(1);
    expect(step.lines).toBeUndefined();
    expect(plan.dialog.lines.map((l) => l.text)).toEqual(["Ann → Bo", "0/6 → 3/6"]);
  });
});
