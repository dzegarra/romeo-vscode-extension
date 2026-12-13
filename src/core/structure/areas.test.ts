import { describe, expect, it } from "vitest";
import { areaRows, type AreaTreeNode } from "./areas";
import { onlyHints } from "./rows";
import { structureFixture } from "./structureFixture";
import type { TeamInput } from "./teams";

const node = (name: string, children: AreaTreeNode[] = []): AreaTreeNode => ({
  name,
  hasChildren: children.length > 0,
  children,
});

const team = (
  id: string,
  values: [string, boolean][],
  defaultValue: string | null = null,
  field = "System.AreaPath",
): TeamInput => ({
  id,
  name: id,
  yours: false,
  reads: {
    ok: true,
    settings: { backlogIteration: { id: "x", name: "x" } } as never,
    fieldValues: {
      field: { referenceName: field },
      defaultValue,
      values: values.map(([value, includeChildren]) => ({ value, includeChildren })),
    },
    iterations: [],
  },
});
const failed = (id: string): TeamInput => ({
  id,
  name: id,
  yours: false,
  reads: { ok: false, reason: "boom" },
});

// P / Web / Admin, P / Web / Docs, P / Ops
const tree = node("P", [node("Web", [node("Admin"), node("Docs")]), node("Ops")]);
const rowOf = (rows: ReturnType<typeof areaRows>["rows"], name: string) =>
  rows.find((r) => r.name === name)!;

describe("areaRows on the recorded projects", () => {
  for (const slug of ["scrum", "agile", "basic", "cmmi"]) {
    it(`${slug}: tree order, keys from names, root owned by the teams that list it`, () => {
      const { areaTree, teams } = structureFixture(slug);
      const { rows, teamFieldIsArea } = areaRows(areaTree, teams);
      expect(teamFieldIsArea).toBe(true);
      expect(rows[0]!.depth).toBe(0);
      expect(rows[0]!.key).toBe(areaTree.name.toLowerCase());
      expect(
        rows.slice(1).every((r) => r.depth === 1 && r.key.startsWith(rows[0]!.key + "\\")),
      ).toBe(true);
    });
  }

  it("scrum: Quality is on no team's list", () => {
    const { areaTree, teams } = structureFixture("scrum");
    const { rows } = areaRows(areaTree, teams);
    expect(rowOf(rows, "Quality").hint).toEqual({ kind: "noTeam" });
    expect(rowOf(rows, "Quality").marks).toEqual({});
  });

  it("matches a team value written as the project name only (root), by names", () => {
    const { areaTree } = structureFixture("agile");
    const t = team("a", [[areaTree.name, true]], areaTree.name);
    const { rows } = areaRows(areaTree, [t]);
    expect(rows[0]!.marks["a"]).toEqual(["ownsWithChildren", "default"]);
    for (const r of rows.slice(1)) expect(r.marks["a"]).toEqual(["inherited"]);
  });
});

describe("areaRows marks", () => {
  it("parent with children owned by A, child owned by B: shared on the child only", () => {
    const { rows } = areaRows(tree, [
      team("a", [["P\\Web", true]]),
      team("b", [["P\\Web\\Admin", false]]),
    ]);
    expect(rowOf(rows, "Web").marks["a"]).toEqual(["ownsWithChildren"]);
    expect(rowOf(rows, "Admin").marks["a"]).toEqual(["inherited"]);
    expect(rowOf(rows, "Admin").marks["b"]).toEqual(["ownsOnly"]);
    expect(rowOf(rows, "Docs").marks["b"]).toBeUndefined();
    expect(rowOf(rows, "Admin").hint).toEqual({ kind: "shared", teams: 2 });
    expect(rowOf(rows, "Web").hint).toBeUndefined();
    expect(rowOf(rows, "Docs").hint).toBeUndefined();
    expect(rowOf(rows, "Ops").hint).toEqual({ kind: "noTeam" });
    expect(rows[0]!.hint).toEqual({ kind: "noTeam" });
  });

  it("a team listing parent (with children) and child: own mark, counted once", () => {
    const { rows } = areaRows(tree, [
      team("a", [
        ["P\\Web", true],
        ["P\\Web\\Admin", true],
      ]),
      team("b", [["P\\Ops", false]]),
    ]);
    expect(rowOf(rows, "Admin").marks["a"]).toEqual(["ownsWithChildren"]);
    expect(rowOf(rows, "Docs").marks["a"]).toEqual(["inherited"]);
    expect(rowOf(rows, "Admin").hint).toBeUndefined();
    expect(rowOf(rows, "Ops").marks["b"]).toEqual(["ownsOnly"]);
  });

  it("an area listed without children does not pass to its sub-areas; default is compared by key", () => {
    const { rows } = areaRows(tree, [team("a", [["P\\Web", false]], "\\P\\Area\\Web")]);
    expect(rowOf(rows, "Web").marks["a"]).toEqual(["ownsOnly", "default"]);
    expect(rowOf(rows, "Admin").marks["a"]).toBeUndefined();
  });

  it("a team field other than the area path gives no marks and no hints", () => {
    const { rows, teamFieldIsArea } = areaRows(tree, [
      team("a", [["P\\Web", true]]),
      team("b", [], null, "Custom.Field"),
    ]);
    expect(teamFieldIsArea).toBe(false);
    expect(rows.every((r) => !r.hint && Object.keys(r.marks).length === 0)).toBe(true);
  });
});

describe("areaRows hints", () => {
  it("a failed team removes noTeam and shared (FR-011) but keeps the marks", () => {
    const { rows } = areaRows(tree, [
      team("a", [["P\\Web", true]]),
      team("b", [["P\\Web\\Admin", false]]),
      failed("c"),
    ]);
    expect(rows.every((r) => r.hint === undefined)).toBe(true);
    expect(rowOf(rows, "Admin").marks["b"]).toEqual(["ownsOnly"]);
    expect(rows.every((r) => r.marks["c"] === undefined)).toBe(true);
  });

  it("a failed team does not break teamFieldIsArea", () => {
    expect(areaRows(tree, [failed("c")]).teamFieldIsArea).toBe(true);
  });

  it("counts three owners", () => {
    const { rows } = areaRows(tree, [
      team("a", [["P\\Web", true]]),
      team("b", [["P\\Web\\Admin", true]]),
      team("c", [["P\\Web", false]]),
    ]);
    expect(rowOf(rows, "Web").hint).toEqual({ kind: "shared", teams: 2 });
    expect(rowOf(rows, "Admin").hint).toEqual({ kind: "shared", teams: 2 });
    expect(rowOf(rows, "Docs").hint).toBeUndefined();
  });
});

describe("onlyHints", () => {
  it("keeps the rows with a hint and their ancestors, not siblings or descendants", () => {
    const { rows } = areaRows(tree, [
      team("a", [["P\\Web", true]]),
      team("b", [["P\\Web\\Admin", false]]),
      team("c", [["P", false]]),
    ]);
    // Ops: owned by none (c lists P without children); Admin shared; Web has no hint
    expect(onlyHints(rows).map((r) => r.name)).toEqual(["P", "Web", "Admin", "Ops"]);
  });

  it("returns nothing when no row has a hint", () => {
    const { rows } = areaRows(tree, [team("a", [["P", true]])]);
    expect(onlyHints(rows)).toEqual([]);
  });
});
