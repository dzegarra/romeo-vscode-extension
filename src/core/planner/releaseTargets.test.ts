import { describe, expect, it } from "vitest";
import { parseDay } from "./dates";
import type { IterationNode, Release, TeamSprint } from "./release";
import { inReleaseShown, releaseTargets, type TargetRow } from "./releaseTargets";

const day = (iso: string) => parseDay(iso)!;

const node = (
  path: string,
  dates?: [string, string],
  children: IterationNode[] = [],
): IterationNode => ({
  path,
  name: path.slice(path.lastIndexOf("\\") + 1),
  ...(dates ? { start: day(dates[0]), end: day(dates[1]) } : {}),
  children,
});

const sprint = (path: string, start: string, end: string): TeamSprint => ({
  team: "One",
  path,
  name: path.slice(path.lastIndexOf("\\") + 1),
  start: day(start),
  end: day(end),
});

const today = day("2026-03-10");

const nested = [
  node("P", undefined, [
    node("P\\Blue", undefined, [
      node("P\\Blue\\a", ["2026-01-01", "2026-01-14"]),
      node("P\\Blue\\b", ["2026-03-01", "2026-03-10"]),
    ]),
    node("P\\Green", undefined, [node("P\\Green\\c", ["2026-04-01", "2026-04-14"])]),
    node("P\\Later"),
  ]),
];

const flat = [
  node("P", undefined, [
    node("P\\a", ["2026-01-01", "2026-01-14"]),
    node("P\\b", ["2026-03-01", "2026-03-14"], [node("P\\b\\part")]),
    node("P\\c", ["2026-04-01", "2026-04-14"]),
  ]),
];
const flatSprints = [
  sprint("P\\a", "2026-01-01", "2026-01-14"),
  sprint("P\\b", "2026-03-01", "2026-03-14"),
  sprint("P\\c", "2026-04-01", "2026-04-14"),
];
const range = (start: string, end: string): Release => ({
  kind: "range",
  start: day(start),
  end: day(end),
});

const brief = (rows: TargetRow[]) =>
  rows.map(
    (r) => `${"  ".repeat(r.depth)}${r.name}${r.pickable ? "" : " (no)"}${r.past ? " (past)" : ""}`,
  );

describe("releaseTargets", () => {
  it("leaves out a release and its sprints, and draws what is above it", () => {
    const release: Release = { kind: "node", path: "p\\blue" };
    expect(brief(releaseTargets({ tree: nested, release, sprints: [], today }))).toEqual([
      "P (no)",
      "  Green",
      "    c",
      "  Later",
    ]);
  });

  it("marks past iterations, which can be picked, and not one ending today", () => {
    const release: Release = { kind: "node", path: "P\\Green" };
    expect(brief(releaseTargets({ tree: nested, release, sprints: [], today }))).toEqual([
      "P (no)",
      "  Blue",
      "    a (past)",
      "    b",
      "  Later",
    ]);
  });

  it("does not offer what is above a release that is a sprint", () => {
    const release: Release = { kind: "node", path: "P\\Blue\\b" };
    const rows = releaseTargets({ tree: nested, release, sprints: [], today });
    expect(rows.filter((r) => !r.pickable).map((r) => r.path)).toEqual(["P", "P\\Blue"]);
    expect(rows.some((r) => r.path === "P\\Blue\\b")).toBe(false);
  });

  it("leaves out the sprints a range shows, keeping one with iterations below as structure", () => {
    const release = range("2026-03-05", "2026-04-02");
    expect(brief(releaseTargets({ tree: flat, release, sprints: flatSprints, today }))).toEqual([
      "P (no)",
      "  a (past)",
      "  b (no)",
      "    part",
    ]);
  });

  it("has nothing to pick when the release holds every iteration", () => {
    for (const [tree, release, sprints] of [
      [nested, { kind: "node", path: "P" }, []],
      [
        [node("P", undefined, [flat[0]!.children[0]!])],
        range("2026-01-01", "2026-02-01"),
        flatSprints,
      ],
    ] as const) {
      const rows = releaseTargets({ tree, release, sprints, today });
      expect(rows.filter((r) => r.pickable)).toEqual([]);
    }
  });

  it("gives the dates of dated iterations only", () => {
    const release: Release = { kind: "node", path: "P\\Blue" };
    const rows = releaseTargets({ tree: nested, release, sprints: [], today });
    expect(rows.find((r) => r.name === "c")).toMatchObject({
      start: day("2026-04-01"),
      end: day("2026-04-14"),
    });
    expect(rows.find((r) => r.name === "Later")).not.toHaveProperty("start");
  });
});

describe("inReleaseShown", () => {
  it("takes a release node and everything below it", () => {
    const test = inReleaseShown({ kind: "node", path: "P\\Blue" }, []);
    expect(["p\\blue", "P\\Blue\\a"].map(test)).toEqual([true, true]);
    expect(["P", "P\\Blueish", "P\\Green"].map(test)).toEqual([false, false, false]);
  });

  it("takes only the sprints of a range", () => {
    const test = inReleaseShown(range("2026-03-05", "2026-03-06"), flatSprints);
    expect(test("p\\B")).toBe(true);
    expect(["P", "P\\b\\part", "P\\a"].map(test)).toEqual([false, false, false]);
  });
});
