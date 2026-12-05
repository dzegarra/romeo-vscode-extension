import { describe, expect, it } from "vitest";
import { processModelOf } from "../../../test/support/processFixtures";
import { parseDay } from "./dates";
import { buildChangedSinceQuery, buildPlannerQuery, narrowToIds, removedStates } from "./query";
import type { TeamSprint } from "./release";

const d = (iso: string): number => parseDay(iso) as number;
const sprint = (path: string, start: string, end: string): TeamSprint => ({
  team: "A",
  path,
  name: path,
  start: d(start),
  end: d(end),
});
const base = {
  types: ["Story", "O'Neil"],
  areas: [
    { field: "System.AreaPath", value: "P\\A", includeChildren: true },
    { field: "System.AreaPath", value: "P\\a", includeChildren: true },
    { field: "System.AreaPath", value: "P", includeChildren: false },
  ],
  sprints: [
    sprint("P\\R\\S1", "2026-01-05", "2026-01-16"),
    sprint("P\\R\\S2", "2026-02-02", "2026-02-13"),
  ],
};

describe("buildPlannerQuery (FR-015)", () => {
  it("a node: UNDER the node, UNDER or = by includeChildren, deduplicated, not Removed, in order", () => {
    const q = buildPlannerQuery({
      ...base,
      release: { kind: "node", path: "P\\R" },
      removedStates: ["Gone"],
      orderField: "X.Order",
    });
    expect(q).toBe(
      "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project" +
        " AND [System.WorkItemType] IN ('Story', 'O''Neil')" +
        " AND [System.State] NOT IN ('Gone')" +
        " AND [System.IterationPath] UNDER 'P\\R'" +
        " AND ([System.AreaPath] UNDER 'P\\A' OR [System.AreaPath] = 'P')" +
        " ORDER BY [X.Order], [System.Id]",
    );
  });
  it("a range: the sprints that overlap it", () => {
    const q = buildPlannerQuery({
      ...base,
      release: { kind: "range", start: d("2026-01-01"), end: d("2026-01-31") },
    });
    expect(q).toContain("[System.IterationPath] IN ('P\\R\\S1')");
    expect(q).toContain("ORDER BY [System.Id]");
    expect(q).not.toContain("NOT IN");
  });
  it("uses the team's own field", () => {
    const q = buildPlannerQuery({
      ...base,
      areas: [{ field: "Custom.Squad", value: "x", includeChildren: false }],
      release: { kind: "node", path: "P\\R" },
    });
    expect(q).toContain("([Custom.Squad] = 'x')");
  });
  it("has no query without areas, types or sprints", () => {
    const node = { kind: "node", path: "P\\R" } as const;
    expect(buildPlannerQuery({ ...base, areas: [], release: node })).toBeUndefined();
    expect(buildPlannerQuery({ ...base, types: [], release: node })).toBeUndefined();
    expect(
      buildPlannerQuery({
        ...base,
        release: { kind: "range", start: d("2030-01-01"), end: d("2030-02-01") },
      }),
    ).toBeUndefined();
  });
  it("narrows to ids and asks what changed", () => {
    const q = buildPlannerQuery({ ...base, release: { kind: "node", path: "P\\R" } }) ?? "";
    expect(narrowToIds(q, [1, 2])).toMatch(/\) AND \[System.Id\] IN \(1, 2\)$/);
    expect(buildChangedSinceQuery(["T"], "2026-01-01T00:00:00Z")).toContain(
      "[System.ChangedDate] >= '2026-01-01T00:00:00Z'",
    );
  });
});

describe("removedStates on the four processes", () => {
  it.each(["basic", "agile", "scrum", "cmmi"] as const)(
    "%s has a Removed state or none",
    (slug) => {
      const model = processModelOf(slug);
      const names = removedStates(model);
      for (const name of names) {
        expect(
          model.types.some((t) =>
            t.states.some((s) => s.name === name && s.category === "Removed"),
          ),
        ).toBe(true);
      }
    },
  );
  it("scrum has one", () => {
    expect(removedStates(processModelOf("scrum")).length).toBeGreaterThan(0);
  });
});
