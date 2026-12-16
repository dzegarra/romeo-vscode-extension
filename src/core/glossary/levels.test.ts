import { describe, expect, it } from "vitest";
import { glossaryTypes } from "./types";
import { groupByLevel } from "./levels";
import { processModelOf, teamBacklogOf } from "../../../test/support/processFixtures";

const groups = (slug: "agile-custom" | "scrum" | "agile") =>
  groupByLevel(glossaryTypes(processModelOf(slug)), teamBacklogOf(slug)).map((g) => [
    g.name,
    g.types,
  ]);

describe("groupByLevel (053/FR-003)", () => {
  it("Agile Custom: the renamed requirement level; Bug stays out of Tasks", () => {
    const g = groups("agile-custom");
    expect(g[0]).toEqual(["Initiatives", ["Initiative"]]);
    expect(g.slice(1, 5)).toEqual([
      ["Epics", ["Epic"]],
      ["Features", ["Feature"]],
      ["Work items", expect.arrayContaining(["User Story", "Spike"])],
      ["Tasks", ["Task"]],
    ]);
    const other = groupByLevel(
      glossaryTypes(processModelOf("agile-custom")),
      teamBacklogOf("agile-custom"),
    ).at(-1)!;
    expect(other.name).toBe("Other work item types");
    expect(other.types).toEqual(expect.arrayContaining(["Bug", "Issue", "Test Case"]));
    expect(other.bugs).toEqual(["Bug"]);
  });

  it("Scrum: levels in order, Bug and Impediment in Other", () => {
    const g = groups("scrum");
    expect(g.map((x) => x[0])).toEqual([
      "Epics",
      "Features",
      "Backlog items",
      "Tasks",
      "Other work item types",
    ]);
    expect(g.find((x) => x[0] === "Tasks")?.[1]).toEqual(["Task"]);
    expect(g.at(-1)?.[1]).toEqual(expect.arrayContaining(["Bug", "Impediment"]));
  });

  it("without a backlog: one group with no heading", () => {
    const types = glossaryTypes(processModelOf("agile"));
    const g = groupByLevel(types, undefined);
    expect(g).toHaveLength(1);
    expect(g[0]?.name).toBeUndefined();
    expect(g[0]?.types).toHaveLength(types.length);
  });
});
