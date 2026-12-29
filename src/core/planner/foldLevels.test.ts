import { describe, expect, it } from "vitest";
import { levelToFold, levelToUnfold, type FoldBoard } from "./foldLevels";

const lane = (name: string, folded = false) => ({ name, folded });
const group = (id: number, open: boolean) => ({ group: { id }, open });
const card = (id: number, open: boolean) => ({ card: { id }, open });

const board = (over: Partial<FoldBoard> = {}): FoldBoard => ({
  lanes: [lane("A"), lane("B")],
  groups: [group(1, true), group(2, false)],
  cards: [card(10, true), card(11, false)],
  ...over,
});

describe("levelToFold", () => {
  it("closes the open cards first", () => {
    expect(levelToFold(board())).toEqual({ level: "cards", ids: [10] });
  });

  it("then the open groups, each id once", () => {
    const b = board({ cards: [], groups: [group(1, true), group(1, true), group(2, false)] });
    expect(levelToFold(b)).toEqual({ level: "groups", ids: [1] });
  });

  it("then the lanes that have a fold", () => {
    const b = board({ cards: [], groups: [group(1, false)] });
    expect(levelToFold(b, (name) => name === "B")).toEqual({ level: "lanes", ids: ["B"] });
  });

  it("has nothing to close once every lane is folded", () => {
    const b = board({ lanes: [lane("A", true)], groups: [], cards: [] });
    expect(levelToFold(b)).toBeUndefined();
  });
});

describe("levelToUnfold", () => {
  it("opens the folded lanes first", () => {
    const b = board({ lanes: [lane("A", true), lane("B")] });
    expect(levelToUnfold(b)).toEqual({ level: "lanes", ids: ["A"] });
  });

  it("then the groups, then the cards", () => {
    expect(levelToUnfold(board())).toEqual({ level: "groups", ids: [2] });
    expect(levelToUnfold(board({ groups: [group(1, true)] }))).toEqual({
      level: "cards",
      ids: [11],
    });
  });

  it("skips the group level when there are no groups", () => {
    expect(levelToUnfold(board({ groups: [] }))).toEqual({ level: "cards", ids: [11] });
  });

  it("has nothing to open when all is open", () => {
    expect(levelToUnfold(board({ groups: [group(1, true)], cards: [card(10, true)] }))).toBe(
      undefined,
    );
  });
});
