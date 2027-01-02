import { describe, expect, it } from "vitest";
import { largeCapacityFixture } from "../../../webview/planner/largeFixture";
import type { PlannerItem } from "../items";
import { plannerFixture } from "../plannerFixture";
import type { TeamSprint } from "../release";
import { findSuggestions, impactLines, signatureOf, type FindInput } from "./find";
import { LoadBook } from "./loadBook";

const sprints: TeamSprint[] = [1, 2, 3].map((n) => ({
  team: "Team",
  path: `P\\R\\S${String(n)}`,
  name: `S${String(n)}`,
  start: n * 10,
  end: n * 10 + 9,
}));
const item = (id: number, n: number, more: Partial<PlannerItem> = {}): PlannerItem => ({
  id,
  rev: 1,
  type: "t",
  title: `Item ${String(id)}`,
  state: "Open",
  level: "requirement",
  tone: "new",
  open: true,
  team: "Team",
  iterationPath: `P\\R\\S${String(n)}`,
  from: n * 10,
  to: n * 10 + 10,
  outside: false,
  predecessorIds: [],
  successorIds: [],
  ...more,
});
// Two late pairs: #5 waits for #6 (in S1) and #3 waits for #4 (in S2).
const items = [
  item(3, 2),
  item(4, 3, { successorIds: [3] }),
  item(5, 1),
  item(6, 2, { successorIds: [5] }),
];
const find = (more: Partial<FindInput> = {}, list = items) =>
  findSuggestions({ items: list, sprints, today: 10, ...more });

describe("findSuggestions", () => {
  it("orders by the sprint of the problem, then the id, and numbers from 1", () => {
    expect(find().map((s) => [s.n, s.key])).toEqual([
      [1, "dependency:6>5"],
      [2, "dependency:4>3"],
    ]);
  });

  it("leaves the hidden ones out before numbering", () => {
    const [first] = find();
    const shown = find({ hidden: (s) => s.signature === first?.signature });
    expect(shown.map((s) => [s.n, s.key])).toEqual([[1, "dependency:4>3"]]);
  });

  it("keeps the signature through a new title, and changes it with the sprint, assignee or estimate", () => {
    const signature = (more: Partial<PlannerItem>) =>
      find(
        {},
        items.map((i) => (i.id === 6 ? { ...i, ...more } : i)),
      ).find((s) => s.key === "dependency:6>5")?.signature;
    const base = signature({});
    expect(signature({ title: "Renamed", rev: 2 })).toBe(base);
    expect(signature({ effort: 5 })).not.toBe(base);
    expect(signature({ assignee: { key: "z", name: "Z" } })).not.toBe(base);
    expect(signature({ iterationPath: "P\\R\\S3", from: 30, to: 40 })).not.toBe(base);
    expect(signatureOf(["a"])).toBe(signatureOf(["a"]));
  });

  it("says only the counts that change", () => {
    expect(impactLines({ late: [2, 1], over: [1, 1], mismatched: [3, 0] })).toEqual([
      "Late pairs 2 → 1",
      "Parent mismatches 3 → 0",
    ]);
    expect(impactLines({})).toEqual([]);
  });

  it("finds nothing in a plan with no late pair", () => {
    expect(find({}, [item(1, 1)])).toEqual([]);
  });
});

const family0 = plannerFixture("agile", { kind: "range", start: 0, end: 100_000 });

describe("on a large release (SC-006)", () => {
  it("lists the suggestions in under 100 ms", () => {
    const { plan, capacity } = largeCapacityFixture();
    const all: TeamSprint[] = plan.model.plan.cadences.flatMap((c) =>
      c.sprints.flatMap((s) =>
        Object.entries(s.teamPaths ?? {}).map(([team, path]) => ({
          team,
          path,
          name: s.name,
          start: s.start,
          end: s.end,
        })),
      ),
    );
    const byPath = new Map(all.map((s) => [s.path, s]));
    const large: PlannerItem[] = plan.model.plan.items.map((i) => {
      const at = byPath.get(i.iterationPath)!;
      return {
        ...i,
        team: i.lane,
        level: i.level as PlannerItem["level"],
        state: i.category,
        open: i.category !== "Completed",
        from: at.start,
        to: at.end + 1,
        outside: false,
        assignee: i.assignee,
        predecessorIds: [],
        successorIds: [],
      };
    });
    // The fixture has no links: make some dozens of late pairs among the open requirements of each team.
    const open = large.filter((i) => i.level === "requirement" && i.open);
    let linked = 0;
    for (let n = 0; linked < 60 && n < open.length - 1; n++) {
      const a = open[n]!;
      const b = open.find((o) => o.team === a.team && o.from! < a.from!);
      if (b && n % 7 === 0) {
        a.successorIds = [b.id];
        linked++;
      }
    }
    // Work items for the Parent kind: one team owns everything but a few of the requirements' areas.
    const requirement = family0.levels.requirement!.types[0]!;
    const card = family0.levels.card!.types[0]!;
    const proposed = (type: string): string =>
      family0.process.types.find((t) => t.name === type)!.states[0]!.name;
    const wi = (id: number, type: string, area: string, path: string, parent?: number) => ({
      id,
      fields: {
        "System.WorkItemType": type,
        "System.State": proposed(type),
        "System.Title": `Item ${String(id)}`,
        "System.AreaPath": area,
        "System.IterationPath": path,
        ...(parent === undefined ? {} : { "System.Parent": parent }),
      },
    });
    const family = {
      ...family0,
      release: { kind: "range" as const, start: all[0]!.start, end: all.at(-1)!.end },
      teams: [
        {
          name: "All",
          field: "System.AreaPath",
          areas: [{ value: "P\\A", includeChildren: true }],
          sprints: all,
        },
      ],
      items: large.map((i, n) =>
        i.level === "requirement"
          ? wi(i.id, requirement, n % 97 === 0 ? "P\\X" : "P\\A", i.iterationPath, i.parentId)
          : wi(i.id, card, "P\\A", i.iterationPath),
      ),
    };
    const today = all[0]!.start;
    const started = performance.now();
    const load = LoadBook.of({ ...capacity, mode: "pbiEstimates" }, all, today);
    const list = findSuggestions({ items: large, sprints: all, today, load, family });
    const took = performance.now() - started;
    expect(list.length).toBeGreaterThan(20);
    expect(list.some((s) => s.kind === "parent")).toBe(true);
    expect(took).toBeLessThan(100);
  });
});
