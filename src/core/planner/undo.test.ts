import { describe, expect, it } from "vitest";
import type { ChangeGroup, ChangeLine } from "../../webview/plannerProtocol";
import { afterUndo, conflictLine, planUndo } from "./undo";

const line = (id: number, field: string, old: string, rev: number): ChangeLine => ({
  id,
  field,
  old,
  new: "x",
  rev,
});
const group = (lines: ChangeLine[], state: ChangeGroup["state"] = "applied"): ChangeGroup => ({
  id: "g",
  at: 0,
  title: "Move",
  lines,
  state,
});

describe("planUndo", () => {
  it("tests the revision first and restores the old values, newest item first", () => {
    const plan = planUndo(
      group([
        line(1, "System.IterationPath", "P\\S1", 5),
        line(1, "System.AreaPath", "P\\A", 5),
        line(2, "System.IterationPath", "P\\S1", 7),
      ]),
    );
    expect(plan.map((w) => w.id)).toEqual([2, 1]);
    expect(plan[1]!.ops).toEqual([
      { op: "test", path: "/rev", value: 5 },
      { op: "replace", path: "/fields/System.IterationPath", value: "P\\S1" },
      { op: "replace", path: "/fields/System.AreaPath", value: "P\\A" },
    ]);
  });

  it("uses the oldest old value per field and the latest rev; empty old removes", () => {
    const plan = planUndo(
      group([line(1, "F", "first", 3), line(1, "F", "second", 6), line(1, "G", "", 6)]),
    );
    expect(plan[0]!.ops).toEqual([
      { op: "test", path: "/rev", value: 6 },
      { op: "replace", path: "/fields/F", value: "first" },
      { op: "remove", path: "/fields/G" },
    ]);
  });

  it("plans nothing for an undone group; a partly one undoes what was written", () => {
    expect(planUndo(group([line(1, "F", "a", 2)], "undone"))).toEqual([]);
    expect(planUndo(group([line(1, "F", "a", 2)], "partly"))).toHaveLength(1);
  });
});

describe("afterUndo", () => {
  const g = group([line(1, "F", "a", 2), line(2, "F", "b", 3)]);

  it("all restored: undone, no error", () => {
    const next = afterUndo({ ...g, error: "old" }, [
      { id: 2, result: "ok" },
      { id: 1, result: "ok" },
    ]);
    expect(next.state).toBe("undone");
    expect(next.error).toBeUndefined();
    expect(next.lines).toHaveLength(2);
  });

  it("a conflict leaves that item, partly, with the conflict line", () => {
    const next = afterUndo(g, [
      { id: 2, result: "conflict" },
      { id: 1, result: "ok" },
    ]);
    expect(next).toMatchObject({ state: "partly", error: conflictLine(2) });
    expect(next.lines.map((l) => l.id)).toEqual([2]);
  });

  it("nothing restored: state kept, error set; refusal carries the message", () => {
    const next = afterUndo(g, [{ id: 2, result: "refused", message: "no right" }]);
    expect(next.state).toBe("applied");
    expect(next.error).toBe("#2: no right");
  });
});
