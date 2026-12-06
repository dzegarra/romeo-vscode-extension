// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (plan Data)
import { describe, expect, it } from "vitest";
import type { ChangeGroup, ChangeLine } from "../../webview/plannerProtocol";
import { afterUndo, conflictLine, linkUndoOps, planUndo, relationOps } from "./undo";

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

describe("parent swap undo (FR-007)", () => {
  const REV = "System.LinkTypes.Hierarchy-Reverse";
  const swap: ChangeLine = {
    id: 1,
    field: "System.Parent",
    old: "20",
    new: "30",
    rev: 5,
    relation: { rel: REV, oldParent: 20, newParent: 30 },
  };
  const write = planUndo(group([swap, line(1, "System.AreaPath", "P\\A", 6)]))[0]!;

  it("keeps the relation out of the field operations and takes the rev of the answer", () => {
    expect(write.relation).toEqual({ rel: REV, oldParent: 20, newParent: 30 });
    expect(write.ops).toEqual([
      { op: "test", path: "/rev", value: 6 },
      { op: "replace", path: "/fields/System.AreaPath", value: "P\\A" },
    ]);
  });

  it("resolves the index of the parent we set in a fresh read", () => {
    const relations = [
      { rel: "System.LinkTypes.Hierarchy-Forward", url: "https://x/_apis/wit/workItems/7" },
      { rel: REV, url: "https://x/_apis/wit/workItems/30" },
    ];
    expect(relationOps(write, relations)).toEqual([
      { op: "test", path: "/rev", value: 6 },
      { op: "remove", path: "/relations/1" },
      {
        op: "add",
        path: "/relations/-",
        value: { rel: REV, url: "https://x/_apis/wit/workItems/20" },
      },
      { op: "replace", path: "/fields/System.AreaPath", value: "P\\A" },
    ]);
  });

  it("an item that has no old parent only loses the new one; another parent now is a conflict", () => {
    const orphan = planUndo(
      group([{ ...swap, old: "", relation: { rel: REV, newParent: 30 } }]),
    )[0]!;
    const ops = relationOps(orphan, [{ rel: REV, url: "https://x/_apis/wit/workItems/30" }]);
    expect(ops).toEqual([
      { op: "test", path: "/rev", value: 5 },
      { op: "remove", path: "/relations/0" },
    ]);
    expect(
      relationOps(write, [{ rel: REV, url: "https://x/_apis/wit/workItems/99" }]),
    ).toBeUndefined();
  });
});

describe("planUndo of several items (033/FR-010)", () => {
  it("one PATCH per item, each with its own revision; a parent swap keeps its relation", () => {
    const swap = (id: number): ChangeLine => ({
      id,
      field: "System.Parent",
      old: "20",
      new: "30",
      rev: 4 + id,
      relation: { rel: "R", oldParent: 20, newParent: 30 },
    });
    const plan = planUndo(
      group([
        swap(1),
        line(1, "System.IterationPath", "P\\S1", 5),
        swap(2),
        line(2, "System.IterationPath", "P\\S1", 6),
      ]),
    );
    expect(plan.map((w) => w.id)).toEqual([2, 1]);
    expect(plan.map((w) => w.rev)).toEqual([6, 5]);
    expect(plan.every((w) => w.relation?.newParent === 30)).toBe(true);
  });
});

describe("undo of a link edit (034)", () => {
  const url = (id: number): string => `https://dev.azure.com/o/_apis/wit/workItems/${String(id)}`;
  const itemUrl = url;
  const dep = { kind: "dependency", first: 10, then: 11 } as const;
  const rel = { kind: "related", a: 10, b: 11 } as const;
  const linkLine = (link: NonNullable<ChangeLine["link"]>): ChangeLine => ({
    id: 11,
    field: "Link",
    old: "",
    new: "",
    rev: 7,
    link,
  });

  it("plans the opposite edit on the patched item, with the rev of our write and no field restores", () => {
    const [write] = planUndo(group([linkLine({ removed: rel, added: dep })]));
    expect(write).toMatchObject({
      id: 11,
      rev: 7,
      ops: [{ op: "test", path: "/rev", value: 7 }],
      link: { patched: 11, remove: dep, add: rel },
    });
  });

  it("an added link is removed by its fresh index; a removed one is added back", () => {
    const [added] = planUndo(group([linkLine({ added: dep })]));
    const rels = [
      { rel: "System.LinkTypes.Hierarchy-Reverse", url: url(900) },
      { rel: "System.LinkTypes.Dependency-Reverse", url: url(10) },
    ];
    expect(linkUndoOps(added!, rels, itemUrl)).toEqual([
      { op: "test", path: "/rev", value: 7 },
      { op: "remove", path: "/relations/1" },
    ]);
    const [removed] = planUndo(group([linkLine({ removed: dep })]));
    expect(linkUndoOps(removed!, rels.slice(0, 1), itemUrl)).toEqual([
      { op: "test", path: "/rev", value: 7 },
      {
        op: "add",
        path: "/relations/-",
        value: { rel: "System.LinkTypes.Dependency-Reverse", url: url(10) },
      },
    ]);
  });

  it("a link that is gone or replaced, or one that is back, is a conflict (undefined)", () => {
    const [added] = planUndo(group([linkLine({ removed: rel, added: dep })]));
    expect(linkUndoOps(added!, [{ rel: "System.LinkTypes.Related", url: url(10) }], itemUrl)).toBe(
      undefined,
    );
    const [removed] = planUndo(group([linkLine({ removed: dep })]));
    expect(
      linkUndoOps(
        removed!,
        [{ rel: "System.LinkTypes.Dependency-Reverse", url: url(10) }],
        itemUrl,
      ),
    ).toBe(undefined);
  });
});
