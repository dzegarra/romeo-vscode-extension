import { describe, expect, it } from "vitest";
import { foldStep, peopleSteps, unfoldStep, type FoldGroup, type FoldState } from "./foldLevels.ts";

const lane = (key: string, hides = false) => ({ key, hides });
const TEAMS: FoldGroup[] = [
  { section: true, fold: "team|A", lanes: [] },
  { fold: "A|dev", lanes: [lane("a1", true), lane("a2")] },
  { fold: null, lanes: [] },
  { fold: "A|test", lanes: [lane("a3", true)] },
  { section: true, fold: "team|B", lanes: [] },
  { fold: "B|dev", lanes: [lane("b1")] },
];
const state = (over: Partial<Record<keyof FoldState, string[]>> = {}): FoldState => {
  const rec = (keys: string[] = []) => Object.fromEntries(keys.map((k) => [k, true]));
  return { folds: rec(over.folds), openRows: rec(over.openRows), revealed: rec(over.revealed) };
};

describe("fold one level", () => {
  it("closes the open rows, then the groups, then the sections", () => {
    expect(foldStep(TEAMS, state({ openRows: ["a1", "b1"] }))).toEqual({
      kind: "rows",
      keys: ["a1", "b1"],
    });
    expect(foldStep(TEAMS, state())).toEqual({
      kind: "folds",
      keys: ["A|dev", "A|test", "B|dev"],
    });
    expect(foldStep(TEAMS, state({ folds: ["A|dev", "A|test", "B|dev"] }))).toEqual({
      kind: "folds",
      keys: ["team|A", "team|B"],
    });
    expect(foldStep(TEAMS, state({ folds: ["team|A", "team|B"] }))).toBeUndefined();
  });

  it("does not count a row inside a folded group or section", () => {
    expect(foldStep(TEAMS, state({ folds: ["A|dev", "team|B"], openRows: ["a1", "b1"] }))).toEqual({
      kind: "folds",
      keys: ["A|test"],
    });
  });
});

describe("unfold one level", () => {
  it("opens the folded sections, then the groups, then the rows that hide cards", () => {
    const folds = ["team|A", "A|dev"];
    expect(unfoldStep(TEAMS, state({ folds }))).toEqual({ kind: "folds", keys: ["team|A"] });
    expect(unfoldStep(TEAMS, state({ folds: ["A|dev"] }))).toEqual({
      kind: "folds",
      keys: ["A|dev"],
    });
    expect(unfoldStep(TEAMS, state())).toEqual({ kind: "rows", keys: ["a1", "a3"] });
    expect(unfoldStep(TEAMS, state({ openRows: ["a1", "a3"] }))).toBeUndefined();
  });

  it("counts the rows of a hidden list only while it is revealed", () => {
    const list: FoldGroup[] = [{ section: true, reveal: "u", lanes: [lane("u1", true)] }];
    expect(unfoldStep(list, state())).toBeUndefined();
    expect(unfoldStep(list, state({ revealed: ["u"] }))).toEqual({ kind: "rows", keys: ["u1"] });
  });
});

describe("people, one level", () => {
  it("folds all the open ones and unfolds all", () => {
    expect(peopleSteps(["a", "b"], {})).toEqual({ fold: undefined, unfold: ["a", "b"] });
    expect(peopleSteps(["a", "b"], { a: true })).toEqual({ fold: [], unfold: ["a", "b"] });
    expect(peopleSteps(["a"], { a: true })).toEqual({ fold: [], unfold: undefined });
    expect(peopleSteps([], { gone: true })).toEqual({ fold: undefined, unfold: undefined });
  });
});
