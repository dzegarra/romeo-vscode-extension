import { describe, expect, it } from "vitest";
import { plannerFixture } from "./plannerFixture";
import { planIterationFix, planTeamValueFix, type ParentFixItem } from "./parentFix";

describe.each(["basic", "agile", "scrum", "cmmi"] as const)("the %s fixtures", (slug) => {
  const { process, levels } = plannerFixture(slug, { kind: "range", start: 0, end: 100_000 });
  const requirement = levels.requirement!.types[0]!;
  const card = levels.card!.types[0]!;
  const task = levels.task!.types[0]!;
  const state = (type: string, category: string): string | undefined =>
    process.types.find((t) => t.name === type)!.states.find((s) => s.category === category)?.name;

  const item = (
    id: number,
    type: string,
    category: string,
    more: Partial<ParentFixItem> = {},
  ): ParentFixItem => ({
    id,
    rev: id,
    type,
    state: state(type, category) ?? "?",
    iterationPath: "P\\R1\\S1",
    teamValue: "P\\X",
    parentId: 1,
    ...more,
  });
  const parent = {
    ...item(1, card, "Proposed", { iterationPath: "P\\R2", teamValue: "P\\A" }),
    title: "Feature",
  };
  const children = [
    item(2, requirement, "Proposed"),
    item(3, requirement, "InProgress"),
    item(4, requirement, "Completed"),
    item(5, requirement, "Proposed", { parentId: 9 }),
  ];
  const tasks = [
    item(20, task, "Proposed", { parentId: 2 }),
    item(21, task, "InProgress", { parentId: 2 }),
    item(22, task, "Completed", { parentId: 2 }),
    item(23, task, "Proposed", { parentId: 2, teamValue: "P\\A" }),
    item(30, task, "Proposed", { parentId: 3 }),
  ];
  const teams = [
    { name: "A", field: "Custom.Team", areas: [{ value: "P\\A", includeChildren: true }] },
  ];

  it("gives the children the parent's team field value, with the open Tasks that had the old one", () => {
    const childName = levels.task!.name;
    const plan = planTeamValueFix({ process, parent, children, tasks, teams, childName });
    expect(plan.ids).toEqual([2, 20, 21, 3, 30]);
    expect(plan.steps[0]?.request.ops).toEqual([
      { op: "test", path: "/rev", value: 2 },
      { op: "add", path: "/fields/Custom.Team", value: "P\\A" },
    ]);
    expect(plan.steps[0]?.revert).toEqual([
      { op: "add", path: "/fields/Custom.Team", value: "P\\X" },
    ]);
    expect(plan.dialog?.lines.map((l) => l.label)).toContain(`2 ${levels.task!.name}`);
  });

  it("writes nothing when the parent's value is not owned or the children's already is", () => {
    const other = { ...parent, teamValue: "P\\Y" };
    expect(planTeamValueFix({ process, parent: other, children, tasks, teams }).steps).toEqual([]);
    const owned = children.map((c) => ({ ...c, teamValue: "P\\A\\B" }));
    const plan = planTeamValueFix({ process, parent, children: owned, tasks, teams });
    expect(plan.refusal).toBeDefined();
  });

  it("moves the unstarted children and their Proposed Tasks, and names the started ones in amber", () => {
    const plan = planIterationFix({
      process,
      parent,
      children,
      tasks,
      inRelease: (path) => path.startsWith("P\\R1"),
    });
    expect(plan.ids).toEqual([2, 20, 23]);
    expect(plan.steps.map((s) => s.line.new)).toEqual(["P\\R2", "P\\R2", "P\\R2"]);
    expect(plan.dialog?.staying).toEqual([{ id: 3, why: state(requirement, "InProgress") }]);
    expect(plan.dialog?.lines.find((l) => l.tone === "warn")?.label).toBe("#3");
  });

  it("writes nothing once the parent is back in the release, or nothing is unstarted", () => {
    const read = { process, parent, children, tasks };
    expect(planIterationFix({ ...read, inRelease: () => true }).steps).toEqual([]);
    const started = planIterationFix({
      ...read,
      children: [item(3, requirement, "InProgress")],
      inRelease: () => false,
    });
    expect(started.refusal).toBeDefined();
  });

  it("says the Feature's dates are left alone, its items being out of the release", () => {
    const plan = planIterationFix({
      process,
      parent,
      children,
      tasks,
      inRelease: () => false,
      dates: {
        setting: { start: "F.Start", target: "F.Target" },
        typeFields: new Map([
          [
            card,
            new Map([
              ["F.Start", "dateTime"],
              ["F.Target", "dateTime"],
            ]),
          ],
        ]),
        range: { start: 100, end: 200 },
        items: new Map([
          [1, { id: 1, type: card, level: "card", childIds: [2] }],
          [2, { id: 2, type: requirement, level: "requirement", parentId: 1, from: 100, to: 110 }],
        ]),
        parents: [{ id: 1, rev: 1, type: card, title: "Feature" }],
      },
    });
    expect(plan.dialog?.lines.at(-1)?.text).toContain("outside the release");
  });
});
