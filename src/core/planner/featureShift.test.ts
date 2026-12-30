import { describe, expect, it } from "vitest";
import type { ProcessModel } from "../process/model";
import { shiftBy, shiftFeature, type ShiftItem, type ShiftTask } from "./featureShift";
import { buildPlannerModel } from "./model";
import { plannerFixture } from "./plannerFixture";
import type { TeamSprint } from "./release";
import { teamSprintsInOrder } from "./cadences";

const SLUGS = ["basic", "agile", "scrum", "cmmi"] as const;
const ROOT = {
  basic: "My basic project",
  agile: "My Agile Project",
  scrum: "My Scrum project",
  cmmi: "My CMMI project",
} as const;

function load(slug: (typeof SLUGS)[number]) {
  const input = plannerFixture(slug, { kind: "node", path: ROOT[slug] });
  const model = buildPlannerModel(input);
  const sprints = input.teams.flatMap((t) => t.sprints);
  return { input, model, sprints, process: input.process };
}

describe("shiftFeature on the four processes", () => {
  for (const slug of SLUGS) {
    it(`${slug}: unstarted items of the lane move, the rest stays with a reason`, () => {
      const { model, sprints, process } = load(slug);
      let checked = 0;
      const refused: string[] = [];
      for (const card of model.items.filter((i) => i.level === "card" && !i.outside)) {
        for (const lane of new Set(model.items.map((i) => i.team))) {
          if (!lane) continue;
          for (const by of [1, -1]) {
            const r = shiftFeature({
              process,
              featureId: card.id,
              lane,
              by,
              sprints,
              items: model.items,
              tasks: [],
            });
            const ids = new Set([...r.moves, ...r.staying].map((m) => m.id));
            // Every lane item of the Feature is either moved, staying (with a reason) or the whole shift is refused.
            if (r.refused) {
              refused.push(r.refused);
              expect(r.moves).toEqual([]);
              continue;
            }
            checked++;
            const ordered = teamSprintsInOrder(sprints.filter((s) => s.team === lane));
            for (const m of r.moves) {
              const item = model.items.find((i) => i.id === m.id)!;
              const at = ordered.findIndex((s) => s.path === item.iterationPath);
              expect(ordered[at + by]).toBe(m.to);
              expect(m.to.projected).toBeUndefined();
            }
            for (const s of r.staying) expect(s.why).not.toBe("");
            expect(ids.size).toBe(r.moves.length + r.staying.length);
          }
        }
      }
      // The CMMI recording holds no unstarted item in a created sprint: every shift is refused for that.
      expect(checked + refused.length).toBeGreaterThan(0);
      if (checked === 0) for (const why of refused) expect(why).toMatch(/nothing to shift/);
    });
  }
});

// A small process and one lane with three created sprints and a projected one, for the rules.
const process: ProcessModel = {
  types: [
    {
      name: "Req",
      disabled: false,
      states: [
        { name: "New", category: "Proposed" },
        { name: "Doing", category: "InProgress" },
        { name: "Done", category: "Completed" },
      ],
    },
    {
      name: "Job",
      disabled: false,
      states: [
        { name: "Open", category: "Proposed" },
        { name: "Active", category: "InProgress" },
      ],
    },
  ],
  bugTypes: [],
  hiddenTypes: [],
};
const D = 20759; // a Monday
const sp = (team: string, n: number, projected = false): TeamSprint => ({
  team,
  path: `P\\${team} ${String(n)}`,
  name: `${team} ${String(n)}`,
  start: D + (n - 1) * 14,
  end: D + (n - 1) * 14 + 13,
  ...(projected ? { projected: true as const } : {}),
});
const sprints = [sp("A", 1), sp("A", 2), sp("A", 3), sp("A", 4, true), sp("B", 1), sp("B", 2)];
const req = (id: number, state: string, n: number | undefined, team = "A"): ShiftItem => ({
  id,
  type: "Req",
  state,
  iterationPath: n === undefined ? "P" : `P\\${team} ${String(n)}`,
  team,
  parentId: 1,
  level: "requirement",
  outside: false,
});
const job = (id: number, parentId: number, state = "Open"): ShiftTask => ({
  id,
  type: "Job",
  state,
  parentId,
});
const run = (by: number, items: ShiftItem[], tasks: ShiftTask[] = [], lane = "A") =>
  shiftFeature({ process, featureId: 1, lane, by, sprints, items, tasks });

describe("shiftFeature rules", () => {
  it("moves Proposed items by index, Proposed Tasks follow, the rest stays", () => {
    const r = run(
      1,
      [req(10, "New", 1), req(11, "Doing", 1), req(12, "New", undefined), req(13, "New", 1, "B")],
      [job(100, 10), job(101, 10, "Active")],
    );
    expect(r.refused).toBeUndefined();
    expect(r.moves.map((m) => [m.id, m.to.name, m.task ?? false])).toEqual([
      [10, "A 2", false],
      [100, "A 2", true],
    ]);
    expect(r.staying).toEqual([
      { id: 101, why: "Active" },
      { id: 11, why: "Doing" },
      { id: 12, why: "no sprint" },
    ]);
  });

  it("shifts earlier", () => {
    expect(run(-1, [req(10, "New", 3)]).moves.map((m) => m.to.name)).toEqual(["A 2"]);
  });

  it("refuses a projected sprint, a place past the last or before the first, and no movement", () => {
    expect(run(1, [req(10, "New", 3)]).refused).toMatch(/not created yet/);
    expect(run(2, [req(10, "New", 3)]).refused).toMatch(/past the last sprint/);
    expect(run(-1, [req(10, "New", 1)]).refused).toMatch(/before the first/);
    expect(run(0, [req(10, "New", 1)]).refused).toBe("Drop the card on another sprint.");
  });

  it("asks for the projected sprints it lands in only, after every other check", () => {
    const creatable = [1, 2, 3, 4, 5, 6].map((n) => {
      const s = sp("A", n, n > 2);
      return s.projected ? { ...s, path: "", cadence: { key: "c", start: s.start } } : s;
    });
    const shift = (items: ShiftItem[]) =>
      shiftFeature({
        process,
        featureId: 1,
        lane: "A",
        by: 3,
        sprints: creatable,
        items,
        tasks: [job(100, 10)],
      });
    const r = shift([req(10, "New", 2), req(11, "New", 2), req(12, "New", 1)]);
    expect(r.refused).toBeUndefined();
    // A 3 is skipped over: not asked for.
    expect(r.needs).toEqual({ cadence: "c", starts: [D + 42, D + 56] });
    expect(r.moves).toHaveLength(4);
    const past = shift([req(10, "New", 1), { ...req(11, "New", 2), iterationPath: "" }]);
    expect(past.needs?.starts).toEqual([D + 42]);
    const refused = shift([req(10, "Doing", 1)]);
    expect(refused.refused).toMatch(/nothing to shift/);
    expect(refused.needs).toBeUndefined();
  });

  it("refuses when nothing would move", () => {
    expect(run(1, [req(10, "Doing", 1), req(11, "New", undefined)]).refused).toMatch(
      /nothing to shift/,
    );
  });
});

describe("shiftBy", () => {
  it("counts the lane team's sprints between the grab and the pointer day", () => {
    expect(shiftBy(sprints, "A", D + 3, D + 20)).toBe(1);
    expect(shiftBy(sprints, "A", D + 20, D + 3)).toBe(-1);
    expect(shiftBy(sprints, "A", D + 3, D + 40)).toBe(2);
  });
  it("a day past the last sprint counts as the last, before the first has no target", () => {
    expect(shiftBy(sprints, "B", D + 3, D + 200)).toBe(1);
    expect(shiftBy(sprints, "A", D + 3, D - 5)).toBeUndefined();
  });
});
