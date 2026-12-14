import { describe, expect, it } from "vitest";
import { checkGroupDrop, type GroupItem } from "./multiMove";
import { nestedReason, type TeamSprint } from "./release";

const D = 20759; // 2026-11-02, a Monday
const sp = (team: string, name: string, start: number, end: number, extra = {}): TeamSprint => ({
  team,
  path: `P\\${name}`,
  name,
  start,
  end,
  ...extra,
});
const sprints = [
  sp("Apps", "A1", D, D + 13),
  sp("Apps", "A2", D + 14, D + 27),
  sp("Web", "W1", D, D + 20),
  sp("Web", "W2", D + 21, D + 41),
];
const item = (id: number, lane: string, iterationPath: string): [number, GroupItem] => [
  id,
  { id, lane, iterationPath },
];
const items = new Map([
  item(1, "Apps", "P\\A1"),
  item(2, "Web", "P\\W1"),
  item(3, "Apps", "P\\A2"),
  item(4, "Web", "P\\W2"),
]);
const drop = (ids: number[], day: number, s = sprints) => checkGroupDrop(ids, items, s, day);

describe("checkGroupDrop on a nested team (050/FR-007)", () => {
  it("refuses with the reason of the team", () => {
    const nested = [{ team: "Apps", outer: "P\\R", inner: "P\\R\\S" }];
    const r = checkGroupDrop([1], items, [], D, nested);
    expect(r.refusal).toBe(`#1: ${nestedReason(nested[0]!)}`);
    expect(checkGroupDrop([1], items, [], D).refusal).toBe("#1: There is no sprint of Apps there.");
  });
});

describe("checkGroupDrop", () => {
  it("sends each item to its own team's sprint of the day", () => {
    const r = drop([1, 2], D + 14);
    expect(r.refusal).toBeUndefined();
    expect(r.moves.map((m) => [m.item.id, m.sprint.name])).toEqual([[1, "A2"]]);
    expect(r.stays.map((s) => s.id)).toEqual([2]);
  });
  it("sends two teams to different sprints on a day they hold both", () => {
    const r = drop([1, 2], D + 21);
    expect(r.moves.map((m) => [m.item.id, m.sprint.name])).toEqual([
      [1, "A2"],
      [2, "W2"],
    ]);
  });
  it("lists the ones already there as staying", () => {
    const r = drop([1, 2], D + 5);
    expect(r.refusal).toMatch(/already/);
    const r2 = drop([3, 1], D + 14);
    expect(r2.stays.map((s) => s.id)).toEqual([3]);
    expect(r2.moves.map((m) => m.item.id)).toEqual([1]);
  });
  it("refuses everything when one team has a gap there", () => {
    const gap = sprints.filter((s) => s.name !== "W2");
    const r = drop([1, 4], D + 30, gap);
    expect(r.moves).toEqual([]);
    expect(r.refusal).toMatch(/#1|#4/);
    const r2 = drop([3, 4], D + 25, gap);
    expect(r2.moves).toEqual([]);
    expect(r2.refusal).toMatch(/^#4: There is no sprint of Web/);
  });
  it("refuses everything for a projected sprint or an unknown id", () => {
    const projected = sprints.map((s) =>
      s.name === "W2" ? { ...s, projected: true as const } : s,
    );
    expect(drop([1, 2], D + 25, projected).refusal).toBe("#2: W2 is not created yet.");
    expect(drop([1, 99], D + 14).refusal).toMatch(/^#99/);
  });
  it("counts an id once", () => {
    expect(drop([1, 1], D + 14).moves).toHaveLength(1);
  });
});
