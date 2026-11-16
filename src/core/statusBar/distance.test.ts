import { describe, expect, it } from "vitest";
import { teamOf } from "../../../test/support/teamFixtures";
import type { Sprint } from "../sprints/model";
import { distanceOf, distanceText } from "./distance";

const sprint = (path: string, start?: string, finish?: string): Sprint => ({
  id: path,
  name: path,
  path,
  ...(start ? { start } : {}),
  ...(finish ? { finish } : {}),
});
const S = [
  sprint("P\\Now", "2026-11-09", "2026-11-20"),
  sprint("P\\Next", "2026-11-23", "2026-12-04"),
  sprint("P\\Old", "2026-10-26", "2026-11-06"),
  sprint("P\\NoDates"),
];

describe("distanceOf (011 T010)", () => {
  const at = (path: string, today = "2026-11-10") => distanceOf(path, S, today);

  it("inside start..finish is current, both ends included", () => {
    expect(at("P\\Now")).toEqual({ kind: "current" });
    expect(at("P\\Now", "2026-11-09")).toEqual({ kind: "current" });
    expect(at("P\\Now", "2026-11-20")).toEqual({ kind: "current" });
  });

  it("a future sprint gives the days to its start", () => {
    expect(at("P\\Next")).toEqual({ kind: "future", days: 13 });
  });

  it("a past sprint gives the days since its finish", () => {
    expect(at("P\\Old")).toEqual({ kind: "past", days: 4 });
  });

  it("an unknown iteration or a sprint without dates is none", () => {
    expect(at("P\\Elsewhere")).toEqual({ kind: "none" });
    expect(at("P\\NoDates")).toEqual({ kind: "none" });
  });

  it("the path compares case-insensitively; duplicated sprints do not matter", () => {
    expect(distanceOf("p\\now", [...S, ...S], "2026-11-10")).toEqual({
      kind: "current",
    });
  });

  it("counts whole days across a month and a daylight saving change", () => {
    expect(distanceOf("A", [sprint("A", "2026-11-02", "2026-11-03")], "2026-10-25")).toEqual({
      kind: "future",
      days: 8,
    });
  });
});

describe("distanceText", () => {
  it("texts, singular for one day", () => {
    expect(distanceText({ kind: "current" })).toBe("current sprint");
    expect(distanceText({ kind: "future", days: 4 })).toBe("starts in 4 days");
    expect(distanceText({ kind: "future", days: 1 })).toBe("starts in 1 day");
    expect(distanceText({ kind: "past", days: 13 })).toBe("ended 13 days ago");
    expect(distanceText({ kind: "past", days: 1 })).toBe("ended 1 day ago");
    expect(distanceText({ kind: "none" })).toBe("no sprint");
  });
});

describe("on the sprints of the four fixtures", () => {
  const shift = (ymd: string, n: number) =>
    new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

  it.each(["basic", "agile", "scrum", "cmmi"] as const)("%s", (slug) => {
    const sprints = teamOf(slug).sprints;
    const dated = sprints.filter((s) => s.start && s.finish);
    expect(dated.length).toBeGreaterThan(0);
    for (const s of dated) {
      expect(distanceOf(s.path, sprints, s.start!)).toEqual({
        kind: "current",
      });
      expect(distanceOf(s.path, sprints, shift(s.start!, -1))).toEqual({
        kind: "future",
        days: 1,
      });
      expect(distanceOf(s.path, sprints, shift(s.finish!, 3))).toEqual({
        kind: "past",
        days: 3,
      });
    }
  });
});
