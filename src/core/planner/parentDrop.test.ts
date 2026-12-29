import { describe, expect, it } from "vitest";
import type { ProcessModel, StateCategory } from "../process/model";
import { parentDrop, laneValue, type ParentDropInput, type ParentDropTeam } from "./parentDrop";
import type { PlannerLevels } from "./levels";
import type { TeamSprint } from "./release";
import { buildPlannerModel } from "./model";
import { plannerFixture } from "./plannerFixture";

const states = (names: [string, StateCategory][]) =>
  names.map(([name, category]) => ({ name, category }));
const type = (name: string, list: ReturnType<typeof states>) => ({
  name,
  disabled: false,
  states: list,
});
const process: ProcessModel = {
  types: [
    type(
      "Story",
      states([
        ["New", "Proposed"],
        ["Doing", "InProgress"],
        ["Done", "Completed"],
      ]),
    ),
    type(
      "Job",
      states([
        ["To Do", "Proposed"],
        ["Active", "InProgress"],
        ["Closed", "Completed"],
        ["Gone", "Removed"],
      ]),
    ),
    type("Group", states([["New", "Proposed"]])),
  ],
  bugTypes: [],
  hiddenTypes: [],
};
const levels = {
  card: { id: "card", name: "Groups", types: ["Group"] },
  requirement: { id: "req", name: "Stories", types: ["Story"] },
} as unknown as PlannerLevels;

const sprint = (
  team: string,
  n: number,
  start: number,
  extra: Partial<TeamSprint> = {},
): TeamSprint => ({
  team,
  path: `P\\${team}\\S${String(n)}`,
  name: `S${String(n)}`,
  start,
  end: start + 13,
  ...extra,
});
const sprints = [
  sprint("A", 1, 100),
  sprint("A", 2, 114),
  sprint("B", 1, 100),
  sprint("B", 2, 114, { projected: true }),
  sprint("C", 5, 300),
];
const area = (value: string) => ({ value, includeChildren: true });
const teams: ParentDropTeam[] = [
  { name: "A", field: "System.AreaPath", areas: [area("P\\A")], defaultValue: "P\\A" },
  { name: "B", field: "System.AreaPath", areas: [area("P\\B")], defaultValue: "P\\B" },
  { name: "C", field: "System.AreaPath", areas: [area("P\\C")], defaultValue: "P\\C" },
  { name: "D", field: "System.AreaPath", areas: [area("P\\D")], defaultValue: null },
];
const item = {
  id: 10,
  type: "Story",
  state: "New",
  iterationPath: "P\\A\\S1",
  team: "A",
  parentId: 2,
  level: "requirement" as const,
  outside: false,
  teamValue: "P\\A\\x",
};
const make = (over: Partial<ParentDropInput> = {}): ParentDropInput => ({
  process,
  levels,
  item,
  parent: { id: 3, type: "Group", outside: false, teamValue: "P\\A" },
  lane: "A",
  teams,
  sprints,
  tasks: [],
  ...over,
});

describe("parentDrop (FR-007, FR-008)", () => {
  it("in the own lane only the parent changes", () => {
    expect(parentDrop(make())).toEqual({
      id: 10,
      oldParent: 2,
      newParent: 3,
      reparent: true,
      tasks: [],
    });
  });

  it("another lane: the Feature's value when the team owns it, the team's sprint of the same start day, open Tasks follow", () => {
    const tasks = [
      {
        id: 100,
        type: "Job",
        state: "To Do",
        iterationPath: "P\\A\\S1",
        teamValue: "P\\A\\x",
        parentId: 10,
      },
      {
        id: 101,
        type: "Job",
        state: "Active",
        iterationPath: "P\\A\\S1",
        teamValue: "P\\A\\x",
        parentId: 10,
      },
      {
        id: 102,
        type: "Job",
        state: "Closed",
        iterationPath: "P\\A\\S1",
        teamValue: "P\\A\\x",
        parentId: 10,
      },
      {
        id: 103,
        type: "Job",
        state: "To Do",
        iterationPath: "P\\A\\S1",
        teamValue: "P\\Other",
        parentId: 10,
      },
    ];
    const drop = parentDrop(
      make({
        lane: "B",
        parent: { id: 3, type: "Group", outside: false, teamValue: "P\\B\\f" },
        tasks,
      }),
    );
    expect(drop.refused).toBeUndefined();
    expect(drop.teamValue).toEqual({ old: "P\\A\\x", new: "P\\B\\f" });
    expect(drop.to).toBe(sprints[2]);
    expect(drop.tasks).toEqual([
      { id: 100, teamValue: drop.teamValue, to: sprints[2] },
      { id: 101, teamValue: drop.teamValue },
      { id: 103, to: sprints[2] },
    ]);
  });

  it("takes the team's default value when it does not own the Feature's", () => {
    expect(laneValue(teams[1]!, "P\\A")).toBe("P\\B");
    expect(laneValue(teams[1]!, "P\\B\\x")).toBe("P\\B\\x");
    expect(laneValue(teams[3]!, "P\\A")).toBeUndefined();
  });

  it("an item with no sprint keeps its iteration", () => {
    const drop = parentDrop(make({ lane: "B", item: { ...item, iterationPath: "P" } }));
    expect(drop.to).toBeUndefined();
    expect(drop.teamValue).toBeDefined();
  });

  it("only the lane changes on its own Feature", () => {
    const drop = parentDrop(make({ lane: "B", item: { ...item, parentId: 3 } }));
    expect(drop).toMatchObject({ reparent: false, to: sprints[2] });
  });

  it("refuses", () => {
    expect(parentDrop(make({ parent: { id: 3, type: "Story", outside: false } })).refused).toMatch(
      /card level/,
    );
    expect(parentDrop(make({ parent: { id: 3, type: "Group", outside: true } })).refused).toMatch(
      /card level/,
    );
    expect(parentDrop(make({ item: { ...item, outside: true } })).refused).toMatch(
      /can get a new parent/,
    );
    expect(parentDrop(make({ item: { ...item, level: "card" } })).refused).toMatch(
      /can get a new parent/,
    );
    expect(parentDrop(make({ lane: "Z" })).refused).toBe("Z is not a planner team.");
    expect(parentDrop(make({ item: { ...item, parentId: 3 } })).refused).toBe(
      "It is under #3 already.",
    );
    expect(parentDrop(make({ lane: "D" })).refused).toMatch(/no default value/);
    expect(parentDrop(make({ lane: "C" })).refused).toMatch(/no sprint on S1/);
    // B's second sprint is projected
    const late = { ...item, iterationPath: "P\\A\\S2" };
    expect(parentDrop(make({ lane: "B", item: late })).refused).toBe("#10: S2 is not created yet.");
  });
});

describe("parentDrop from the release iteration (060/FR-013)", () => {
  const whole = sprint("C", 9, 100, { path: "P\\R", name: "R", end: 200, wholeRelease: true });
  const drop = (team: string, lane: string, iterationPath: string) => {
    const base = make();
    return parentDrop({
      ...base,
      item: { ...base.item, team, iterationPath },
      lane,
      sprints: [...sprints.filter((s) => s.team !== "C"), whole],
    });
  };

  it("keeps the iteration of a release-long team's item in another lane", () => {
    const result = drop("C", "B", "P\\R");
    expect(result.refused).toBeUndefined();
    expect(result.to).toBeUndefined();
  });
  it("keeps the iteration of another team's item with no sprint", () => {
    const result = drop("A", "B", "P\\R");
    expect(result.refused).toBeUndefined();
    expect(result.to).toBeUndefined();
  });
  it("takes a sprint item to the release iteration in the release-long lane", () => {
    expect(drop("A", "C", "P\\A\\S2").to?.path).toBe("P\\R");
  });
});

describe("parentDrop on the four recorded processes", () => {
  const ROOT = {
    basic: "My basic project",
    agile: "My Agile Project",
    scrum: "My Scrum project",
    cmmi: "My CMMI project",
  } as const;
  for (const slug of ["basic", "agile", "scrum", "cmmi"] as const) {
    it(`${slug}: every drop is refused with a reason or lands in the lane's own sprint`, () => {
      const input = plannerFixture(slug, { kind: "node", path: ROOT[slug] });
      const model = buildPlannerModel(input);
      const owners = input.teams.map((t) => ({
        name: t.name,
        field: t.field,
        areas: t.areas,
        defaultValue: t.areas[0]?.value ?? null,
      }));
      const sprints = input.teams.flatMap((t) => t.sprints);
      const cards = model.items.filter((i) => i.level === "card" && !i.outside);
      const work = model.items.filter(
        (i) => !i.outside && i.team && (i.level === "requirement" || i.level === "bug"),
      );
      let done = 0;
      let refused = 0;
      for (const w of work) {
        for (const card of cards) {
          for (const t of owners) {
            const drop = parentDrop({
              process: input.process,
              levels: input.levels,
              item: w,
              parent: card,
              lane: t.name,
              teams: owners,
              sprints,
              tasks: [],
            });
            if (drop.refused) {
              refused++;
              expect(drop.refused).not.toBe("");
              expect(drop.tasks).toEqual([]);
              continue;
            }
            done++;
            expect(drop.newParent).toBe(card.id);
            if (drop.to) {
              expect(drop.to.team).toBe(t.name);
              expect(drop.to.projected).toBeUndefined();
            }
            if (w.team === t.name) expect(drop.teamValue).toBeUndefined();
          }
        }
      }
      expect(done + refused).toBeGreaterThan(0);
    });
  }
});
