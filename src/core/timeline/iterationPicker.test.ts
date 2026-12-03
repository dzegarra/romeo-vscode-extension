import { describe, expect, it } from "vitest";
import { buttonText, filterIterations, tickedFirst } from "./iterationPicker";
import type { IterationChoice } from "./types";

const it_ = (id: string, name: string, team: string, chosen = false): IterationChoice => ({
  id,
  name,
  team,
  current: false,
  chosen,
});

const list = [
  it_("1", "Sprint 1", "Web team"),
  it_("2", "Sprint 2", "API team", true),
  it_("3", "Sprint 17", "API team"),
  it_("4", "Release", "Web team", true),
];

describe("filterIterations", () => {
  it("keeps everything for an empty or blank query", () => {
    expect(filterIterations(list, "")).toEqual(list);
    expect(filterIterations(list, "   ")).toEqual(list);
  });
  it("needs every word in the name or the team, any case", () => {
    expect(filterIterations(list, "SPRINT api").map((i) => i.id)).toEqual(["2", "3"]);
    expect(filterIterations(list, "17").map((i) => i.id)).toEqual(["3"]);
    expect(filterIterations(list, "web 1").map((i) => i.id)).toEqual(["1"]);
    expect(filterIterations(list, "sprint 400")).toEqual([]);
  });
});

describe("tickedFirst", () => {
  it("puts ticked ones first and keeps the order otherwise", () => {
    expect(tickedFirst(list).map((i) => i.id)).toEqual(["2", "4", "1", "3"]);
  });
  it("does not change the input", () => {
    const copy = [...list];
    tickedFirst(list);
    expect(list).toEqual(copy);
  });
});

describe("buttonText", () => {
  it("counts the ticked ones", () => {
    expect(buttonText(list)).toBe("Iterations 2");
    expect(buttonText([])).toBe("Iterations 0");
  });
  it("names the iteration when exactly one is ticked", () => {
    expect(
      buttonText([it_("1", "Sprint 1", "Web team", true), it_("2", "Sprint 2", "Web team")]),
    ).toBe("Sprint 1");
  });
});
