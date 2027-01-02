import { describe, expect, it } from "vitest";
import type { PlannerItem } from "../items";
import { buildPlannerModel } from "../model";
import { plannerFixture } from "../plannerFixture";
import type { TeamSprint } from "../release";
import {
  isLatePair,
  linkPairs,
  placesOf,
  sprintsFromCurrent,
  whyNotMovable,
  type PlacesContext,
} from "./places";

const sprint = (n: number, team = "Team", more: Partial<TeamSprint> = {}): TeamSprint => ({
  team,
  path: `P\\R\\S${String(n)}`,
  name: `S${String(n)}`,
  start: n * 10,
  end: n * 10 + 9,
  ...more,
});
const sprints = [sprint(1), sprint(2), sprint(3), sprint(4, "Team", { projected: true })];
const item = (id: number, n: number, more: Partial<PlannerItem> = {}): PlannerItem => ({
  id,
  rev: 1,
  type: "t",
  title: `Item ${String(id)}`,
  state: "s",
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
const context = (items: PlannerItem[], today = 12): PlacesContext => ({
  sprints,
  today,
  byId: new Map(items.map((i) => [i.id, i])),
  pairs: linkPairs(items),
});

describe("whyNotMovable (FR-002)", () => {
  it("lets a requirement or a Bug that is not started move", () => {
    expect(whyNotMovable(item(1, 1))).toBeUndefined();
    expect(whyNotMovable(item(1, 1, { level: "bug" }))).toBeUndefined();
  });

  it.each([
    ["another level", { level: "card" }],
    ["outside the plan", { outside: true }],
    ["no team", { team: undefined }],
    ["started", { tone: "committed" }],
    ["done", { tone: "done", open: false }],
    ["an unknown state", { open: false }],
    ["no sprint", { from: undefined, to: undefined }],
    ["the release iteration", { wholeRelease: true }],
  ] as [string, Partial<PlannerItem>][])("keeps an item with %s", (_, more) => {
    expect(whyNotMovable(item(1, 1, more))).toBeDefined();
  });
});

describe("sprintsFromCurrent", () => {
  it("has the created sprints of the team from the current one", () => {
    const all = [...sprints, sprint(2, "Other")];
    expect(sprintsFromCurrent(all, "Team", 22).map((s) => s.name)).toEqual(["S2", "S3"]);
  });
});

describe("placesOf (FR-003)", () => {
  it("offers the team's other created sprints, none before the current one", () => {
    const places = placesOf(item(1, 2), context([item(1, 2)], 22));
    expect(places).toEqual([{ sprint: sprint(3) }]);
  });

  it("refuses a sprint that makes a new late pair, as predecessor and as successor", () => {
    const first = item(1, 1, { successorIds: [2] });
    const second = item(2, 2);
    const third = item(3, 3, { predecessorIds: [2] });
    const places = placesOf(second, context([first, second, third]));
    expect(places.map((p) => [p.sprint.name, p.refused])).toEqual([
      ["S1", undefined],
      ["S3", undefined],
    ]);
    const later = placesOf(first, context([first, second, third]));
    expect(later.find((p) => p.sprint.name === "S3")?.refused).toBe("#1 would be planned after #2");
  });

  it("lets a pair that is already late stay as it is", () => {
    const predecessor = item(1, 3);
    const successor = item(2, 2, { predecessorIds: [1] });
    const places = placesOf(successor, context([predecessor, successor]));
    expect(places.map((p) => p.refused)).toEqual([undefined, undefined]);
  });

  it("never makes a pair of a done or missing item late", () => {
    const done = item(1, 1, { open: false, tone: "done" });
    const successor = item(2, 2, { predecessorIds: [1, 99] });
    const places = placesOf(successor, context([done, successor]));
    expect(places.every((p) => p.refused === undefined)).toBe(true);
  });
});

describe.each(["basic", "agile", "scrum", "cmmi"] as const)("the %s fixtures", (slug) => {
  it("give only open, unstarted items as movable, and late pairs as the badges say", () => {
    const input = plannerFixture(slug, { kind: "range", start: 0, end: 100_000 });
    const { items } = buildPlannerModel(input);
    const byId = new Map(items.map((i) => [i.id, i]));
    const pairs = linkPairs(items);
    for (const i of items) {
      if (whyNotMovable(i) === undefined) expect([i.open, i.tone]).toEqual([true, "new"]);
      if (i.badges.includes("late")) {
        expect((pairs.get(i.id) ?? []).some(([p, s]) => isLatePair(byId.get(p), byId.get(s)))).toBe(
          true,
        );
      }
    }
    expect(items.length).toBeGreaterThan(0);
  });
});
