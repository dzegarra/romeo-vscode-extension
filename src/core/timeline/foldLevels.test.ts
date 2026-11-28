import { describe, expect, it } from "vitest";
import { rowsToFold, rowsToUnfold } from "./foldLevels";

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
