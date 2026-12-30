import { describe, expect, it } from "vitest";
import { dropTarget, featureDropTarget, sprintAtDay } from "./drop";
import type { TeamSprint } from "./release";

// 2026-11-02 is a Monday; day numbers only need to be consistent: 20759 = 2026-11-02.
const D = 20759;
const sp = (
  name: string,
  start: number,
  end: number,
  extra: Partial<TeamSprint> = {},
): TeamSprint => ({
  team: "Apps",
  path: `P\\${name}`,
  name,
  start,
  end,
  ...extra,
});
const sprints = [
  sp("Sprint 1", D, D + 13),
  sp("Sprint 2", D + 14, D + 27),
  sp("Sprint 4", D + 42, D + 55, { projected: true }),
  { ...sp("Other 1", D, D + 13), team: "Web" },
];
const item = { lane: "Apps", iterationPath: "P\\Sprint 1" };
const at = (day: number, over = {}) => dropTarget({ lane: "Apps", sprints, day, item, ...over });

describe("sprintAtDay", () => {
  it("is half open on the end day", () => {
    const apps = sprints.filter((s) => s.team === "Apps");
    expect(sprintAtDay(apps, D + 13)?.name).toBe("Sprint 1");
    expect(sprintAtDay(apps, D + 14)?.name).toBe("Sprint 2");
    expect(sprintAtDay(apps, D - 1)).toBeUndefined();
  });
});

describe("slots of the axis", () => {
  // Monday to Friday of two weeks, then a sprint that starts three days after the Monday that follows.
  const fri = [sp("A", D, D + 11), sp("B", D + 17, D + 28)];
  const on = (day: number) => dropTarget({ lane: "Apps", sprints: fri, day, item });
  it("a weekend day after a sprint belongs to it, up to Monday", () => {
    expect(on(D + 12).sprint?.name).toBe("A");
    expect(on(D + 13).sprint?.name).toBe("A");
    expect(on(D + 12).highlight).toEqual({ from: D, to: D + 14 });
  });
  it("a real gap stays a gap", () => {
    expect(on(D + 14).sprint).toBeUndefined();
    expect(on(D + 16).refused).toMatch(/no sprint/i);
    expect(on(D + 17).sprint?.name).toBe("B");
  });
});

describe("dropTarget", () => {
  it("targets the sprint of the lane's team with highlight and label", () => {
    const r = at(D + 15);
    expect(r.refused).toBeUndefined();
    expect(r.sprint?.name).toBe("Sprint 2");
    expect(r.highlight).toEqual({ from: D + 14, to: D + 28 });
    expect(r.label).toBe("Drop: Sprint 2 · 10 wd");
  });
  it("uses the team's working days and days off", () => {
    const r = at(D + 15, {
      workingDays: ["monday"],
      daysOff: [{ start: "2026-11-16", end: "2026-11-16" }],
    });
    expect(r.label).toBe("Drop: Sprint 2 · 1 wd");
  });
  it("ignores other teams' sprints", () => {
    expect(
      dropTarget({ lane: "Web", sprints, day: D + 15, item: { lane: "Web", iterationPath: "" } })
        .sprint,
    ).toBeUndefined();
  });
  it("refuses a gap", () => {
    const r = at(D + 30);
    expect(r.sprint).toBeUndefined();
    expect(r.label).toBeUndefined();
    expect(r.refused).toMatch(/no sprint/i);
  });
  it("refuses a projected sprint, keeping the label", () => {
    const r = at(D + 45);
    expect(r.refused).toMatch(/not created/);
    expect(r.label).toContain("Sprint 4");
  });
  it("asks for a projected sprint of a cadence, after the other checks", () => {
    const creatable = sprints.map((s) =>
      s.projected ? { ...s, path: "", cadence: { key: "c", start: s.start } } : s,
    );
    const r = at(D + 45, { sprints: creatable });
    expect(r.refused).toBeUndefined();
    expect(r.needs).toEqual({ cadence: "c", starts: [D + 42] });
    expect(at(D + 45, { sprints: creatable, outside: true }).refused).toMatch(/of the plan/);
    expect(at(D + 15, { sprints: creatable }).needs).toBeUndefined();
  });
  it("refuses the sprint the item is in", () => {
    expect(at(D + 3).refused).toMatch(/already in Sprint 1/);
    expect(
      at(D + 3, { item: { lane: "Apps", iterationPath: "p\\sprint 1" } }).refused,
    ).toBeDefined();
  });
  it("refuses an item loaded only for a link", () => {
    expect(at(D + 15, { outside: true }).refused).toBeDefined();
  });
  it("refuses another lane", () => {
    expect(at(D + 15, { item: { lane: "Web", iterationPath: "P\\Sprint 1" } }).refused).toMatch(
      /lane/,
    );
  });
});

describe("featureDropTarget", () => {
  const feature = { lane: "Apps" };
  const all = [...sprints, sp("Sprint 3", D + 28, D + 41)];
  const at = (grabDay: number, day: number, over = {}) =>
    featureDropTarget({ lane: "Apps", sprints: all, grabDay, day, feature, ...over });
  it("shifts by the sprints between the grab and the pointer", () => {
    const r = at(D + 1, D + 30);
    expect(r.refused).toBeUndefined();
    expect(r.by).toBe(2);
    expect(r.label).toBe("Shift +2 sprints \u00b7 Sprint 3");
    expect(r.highlight).toEqual({ from: D + 28, to: D + 42 });
  });
  it("shifts earlier, by one sprint in the singular", () => {
    expect(at(D + 15, D + 1).label).toBe("Shift \u22121 sprint \u00b7 Sprint 1");
  });
  it("refuses the same sprint", () => {
    expect(at(D + 1, D + 5).refused).toMatch(/another sprint/i);
  });
  it("refuses another lane", () => {
    expect(at(D + 1, D + 15, { feature: { lane: "Web" } }).refused).toMatch(/change lane/i);
  });
  it("refuses a day with no sprint, and before the first", () => {
    expect(at(D + 1, D - 5).refused).toMatch(/no sprint/i);
    expect(at(D - 5, D + 15).refused).toMatch(/no sprint/i);
  });
  it("refuses a projected sprint", () => {
    expect(at(D + 1, D + 43).refused).toMatch(/not created yet/i);
  });
  it("asks for a projected sprint of a cadence, unless the shift is refused", () => {
    const creatable = all.map((s) =>
      s.projected ? { ...s, cadence: { key: "c", start: s.start } } : s,
    );
    const r = at(D + 1, D + 43, { sprints: creatable });
    expect(r.refused).toBeUndefined();
    expect(r.needs).toEqual({ cadence: "c", starts: [D + 42] });
    const same = at(D + 43, D + 44, { sprints: creatable });
    expect(same.refused).toMatch(/another sprint/i);
    expect(same.needs).toBeUndefined();
  });
});
