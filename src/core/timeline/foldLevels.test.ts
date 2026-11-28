import { describe, expect, it } from "vitest";
import {
  levelToFold,
  levelToUnfold,
  rowsToFold,
  rowsToUnfold,
} from "./foldLevels";

interface N {
  id: string;
  expandable: boolean;
  expanded?: boolean;
  children?: N[];
}
const row = (id: string, expandable: boolean, expanded?: boolean, children?: N[]): N => ({
  id,
  expandable,
  ...(expanded === undefined ? {} : { expanded }),
  ...(children ? { children } : {}),
});

describe("fold and unfold one level", () => {
  const rows = [
    row("a", true, true, [row("a1", true, true, [row("a1x", false)]), row("a2", true, false)]),
    row("b", true, false),
    row("c", false),
  ];
  it("folds the deepest open level", () => {
    expect(rowsToFold(rows)).toEqual(["a1"]);
    expect(
      rowsToFold([row("a", true, true, [row("a1", false)]), row("b", true, true, [])]),
    ).toEqual(["a", "b"]);
  });
  it("unfolds the shallowest closed level", () => {
    expect(rowsToUnfold(rows)).toEqual(["b"]);
    expect(rowsToUnfold([row("a", true, true, [row("a2", true, false)]), row("c", false)])).toEqual(
      ["a2"],
    );
  });
  it("does nothing when nothing would change", () => {
    expect(rowsToFold([row("b", true, false), row("c", false)])).toEqual([]);
    expect(rowsToUnfold([row("a", true, true, [row("a1", false)])])).toEqual([]);
    expect(rowsToFold([])).toEqual([]);
  });
});

describe("fold and unfold one level with the sections outermost", () => {
  const sec = (id: string, folded: boolean, rows: N[]) => ({ id, folded, rows });
  it("folds the rows of the open sections first, then the open sections", () => {
    const open = [row("a", true, true, [row("a1", false)])];
    const hidden = [row("x", true, true, [])];
    expect(
      levelToFold([sec("p", false, open), sec("d", true, hidden)]),
    ).toEqual({ rows: ["a"] });
    expect(
      levelToFold([
        sec("p", false, [row("a", true, false)]),
        sec("w", false, []),
        sec("d", true, [row("x", false)]),
      ]),
    ).toEqual({ sections: ["p"] });
    expect(levelToFold([sec("p", true, [row("a", false)])])).toBeUndefined();
  });
  it("unfolds the folded sections first, then the rows", () => {
    expect(
      levelToUnfold([
        sec("p", false, [row("a", true, false)]),
        sec("d", true, [row("x", false)]),
      ]),
    ).toEqual({ sections: ["d"] });
    expect(
      levelToUnfold([
        sec("p", false, [row("a", true, false)]),
        sec("w", true, []),
      ]),
    ).toEqual({ rows: ["a"] });
    expect(levelToUnfold([sec("p", false, [row("a", false)])])).toBeUndefined();
  });
});
