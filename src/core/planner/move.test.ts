import { describe, expect, it } from "vitest";
import type { ProcessModel } from "../process/model";
import { dayStamp, parseDay } from "./dates";
import type { DerivedItem } from "./derivedDates";
import type { FeatureShift } from "./featureShift";
import {
  ITERATION_FIELD,
  planFeatureShift,
  planMove,
  planParentDrop,
  planParentDropSeveral,
  planSeveral,
  type MoveDates,
  type MoveItem,
  type MoveTask,
} from "./move";
import type { ParentDrop } from "./parentDrop";
import { planUndo } from "./undo";

const process: ProcessModel = {
  types: [
    {
      name: "Req",
      disabled: false,
      states: [
        { name: "New", category: "Proposed" },
        { name: "Doing", category: "InProgress" },
      ],
    },
    {
      name: "Job",
      disabled: false,
      states: [
        { name: "Open", category: "Proposed" },
        { name: "Active", category: "InProgress" },
        { name: "Finished", category: "Completed" },
      ],
    },
  ],
  bugTypes: [],
  hiddenTypes: [],
};
const from = "P\\R\\Sprint 1";
const target = { path: "P\\R\\Sprint 2", name: "Sprint 2" };
const item: MoveItem = { id: 1, rev: 7, type: "Req", state: "New", iterationPath: from };
const task = (id: number, state: string, path = from): MoveTask => ({
  id,
  rev: id * 10,
  type: "Job",
  state,
  title: `t${String(id)}`,
  iterationPath: path,
});

describe("planMove", () => {
  it("moves the item and the Proposed Tasks, each PATCH with test /rev", () => {
    const plan = planMove({ process, item, tasks: [task(2, "Open"), task(3, "Active")], target });
    expect(plan.ids).toEqual([1, 2]);
    expect(plan.steps[0]?.request.ops).toEqual([
      { op: "test", path: "/rev", value: 7 },
      { op: "add", path: `/fields/${ITERATION_FIELD}`, value: target.path },
    ]);
    expect(plan.steps[1]?.request.ops[0]).toEqual({ op: "test", path: "/rev", value: 20 });
    expect(plan.steps[0]?.revert).toEqual([
      { op: "add", path: `/fields/${ITERATION_FIELD}`, value: from },
    ]);
  });

  it("names the children from the task level, or neutrally", () => {
    const base = { process, item, tasks: [task(2, "Open")], target };
    expect(planMove({ ...base, childName: "Jobs" }).dialog?.lines[1]?.label).toBe("1 Job");
    expect(planMove(base).dialog?.lines[1]?.label).toBe("1 child item");
    expect(planMove(base).steps[1]?.request.describe).toBe("Move child item #2 to Sprint 2");
  });

  it("lists the Tasks in another category as staying and asks for the dialog", () => {
    const plan = planMove({
      process,
      item,
      tasks: [task(3, "Active"), task(4, "Finished")],
      target,
    });
    expect(plan.ids).toEqual([1]);
    expect(plan.needsDialog).toBe(true);
    expect(plan.dialog?.staying.map((t) => t.id)).toEqual([3, 4]);
    expect(plan.dialog?.lines[1]?.tone).toBe("warn");
  });

  it("an unknown state stays (never guessed by name)", () => {
    const plan = planMove({ process, item, tasks: [task(5, "Weird")], target });
    expect(plan.ids).toEqual([1]);
    expect(plan.dialog?.staying[0]?.category).toBe("Unknown");
  });

  it("no Tasks and a Proposed item: no dialog", () => {
    const plan = planMove({ process, item, tasks: [], target });
    expect(plan.needsDialog).toBe(false);
    expect(plan.dialog).toBeUndefined();
    expect(plan.ids).toEqual([1]);
  });

  it("a started item asks for the dialog", () => {
    const plan = planMove({ process, item: { ...item, state: "Doing" }, tasks: [], target });
    expect(plan.dialog?.started).toBe(true);
  });

  it("a Proposed Task already in the target is not written", () => {
    const plan = planMove({ process, item, tasks: [task(2, "Open", target.path)], target });
    expect(plan.ids).toEqual([1]);
  });

  it("refuses a move to the sprint it is in, case aside", () => {
    const plan = planMove({
      process,
      item: { ...item, iterationPath: target.path.toUpperCase() },
      tasks: [],
      target,
    });
    expect(plan.steps).toEqual([]);
    expect(plan.refusal).toMatch(/already/);
  });

  it("writes no Feature or Epic dates", () => {
    const plan = planMove({ process, item, tasks: [task(2, "Open")], target });
    const fields = plan.steps.flatMap((s) => s.request.ops.map((o) => o.path));
    expect(fields.filter((p) => p !== "/rev")).toEqual([
      `/fields/${ITERATION_FIELD}`,
      `/fields/${ITERATION_FIELD}`,
    ]);
  });

  describe("date lines (033/FR-003)", () => {
    const d = (iso: string): number => parseDay(iso) as number;
    const S = "Custom.Start";
    const T = "Custom.Target";
    const withDates = (
      over: { feature?: Partial<DerivedItem>; setting?: MoveDates["setting"] } = {},
    ): MoveDates => ({
      setting: over.setting ?? { start: S, target: T },
      typeFields: new Map(
        ["Feat", "Epic"].map((t) => [
          t,
          new Map([
            [S, "dateTime"],
            [T, "dateTime"],
          ]),
        ]),
      ),
      range: { start: d("2026-01-01"), end: d("2026-12-31") },
      items: new Map<number, DerivedItem>([
        [
          1,
          {
            id: 1,
            type: "Req",
            level: "requirement",
            parentId: 10,
            from: d("2026-03-02"),
            to: d("2026-03-16"),
          },
        ],
        [
          10,
          {
            id: 10,
            type: "Feat",
            level: "card",
            parentId: 20,
            childIds: [1],
            start: dayStamp(d("2026-03-02")),
            target: dayStamp(d("2026-03-15")),
            ...over.feature,
          },
        ],
        [
          20,
          {
            id: 20,
            type: "Epic",
            level: "group",
            childIds: [10],
            start: dayStamp(d("2026-03-02")),
            target: dayStamp(d("2026-03-15")),
          },
        ],
      ]),
      parents: [
        { id: 10, rev: 3, type: "Feat", title: "Feature A" },
        { id: 20, rev: 4, type: "Epic", title: "Epic A" },
      ],
    });
    const days = { from: d("2026-03-16"), to: d("2026-03-30") };
    const run = (dates: MoveDates) =>
      planMove({ process, item, tasks: [], target: { ...target, days }, dates });

    it("writes the changed dates of the Feature and the Epic, one PATCH each, in the same group", () => {
      const plan = run(withDates());
      expect(plan.ids).toEqual([1, 10, 20]);
      expect(plan.steps[1]?.request.ops).toEqual([
        { op: "test", path: "/rev", value: 3 },
        { op: "add", path: `/fields/${S}`, value: "2026-03-16T00:00:00Z" },
        { op: "add", path: `/fields/${T}`, value: "2026-03-29T00:00:00Z" },
      ]);
      expect(plan.steps[1]?.lines?.map((l) => l.field)).toEqual([S, T]);
      expect(plan.needsDialog).toBe(true);
      expect(plan.dialog?.lines.slice(1).map((l) => [l.label, l.text])).toEqual([
        ["Feat", "Feature A · Start date Mar 2 → Mar 16 · Target date Mar 15 → Mar 29"],
        ["Epic", "Epic A · Start date Mar 2 → Mar 16 · Target date Mar 15 → Mar 29"],
      ]);
    });

    it("undo puts back every date field of an item", () => {
      const plan = run(withDates());
      const group = {
        id: "g",
        at: 0,
        title: plan.title,
        state: "applied" as const,
        lines: plan.steps.flatMap((s) => (s.lines ?? [s.line]).map((l) => ({ ...l, rev: 9 }))),
      };
      const feature = planUndo(group).find((w) => w.id === 10);
      expect(feature?.ops).toEqual([
        { op: "test", path: "/rev", value: 9 },
        { op: "replace", path: `/fields/${S}`, value: dayStamp(d("2026-03-02")) },
        { op: "replace", path: `/fields/${T}`, value: dayStamp(d("2026-03-15")) },
      ]);
    });

    it("says unchanged when the dates already match, and writes nothing for them", () => {
      const dates = withDates({
        feature: { start: dayStamp(days.from), target: dayStamp(days.to - 1) },
      });
      const items = new Map(dates.items);
      items.set(20, {
        ...items.get(20)!,
        start: dayStamp(days.from),
        target: dayStamp(days.to - 1),
      });
      const plan = run({ ...dates, items });
      expect(plan.ids).toEqual([1]);
      expect(plan.needsDialog).toBe(false);
      expect(plan.dialog).toBeUndefined();
    });

    it("lists a Feature left alone with the reason and writes nothing for it", () => {
      const dates = withDates({ feature: { childIds: [1, 99] } });
      const plan = run(dates);
      expect(plan.ids).toEqual([1]);
      expect(plan.steps).toHaveLength(1);
    });

    it("shows the unchanged and left alone lines when the move has other side effects", () => {
      const dates = withDates({ feature: { childIds: [1, 99] } });
      const plan = planMove({
        process,
        item,
        tasks: [task(2, "Open")],
        target: { ...target, days },
        dates,
      });
      expect(plan.dialog?.lines.map((l) => l.text)).toContain(
        "Feature A · dates left alone: a child could not be read",
      );
    });

    it("with the setting empty, nothing changes (SC-002)", () => {
      const plan = run(withDates({ setting: {} }));
      const without = planMove({ process, item, tasks: [], target });
      expect(plan.steps).toEqual(without.steps);
      expect(plan.needsDialog).toBe(false);
    });
  });
});

describe("planFeatureShift", () => {
  const sprint = (name: string, start: number) => ({
    team: "A",
    path: `P\\R\\${name}`,
    name,
    start,
    end: start + 9,
  });
  const shift: FeatureShift = {
    featureId: 20,
    lane: "A",
    by: 1,
    moves: [
      { id: 1, to: sprint("Sprint 2", 10) },
      { id: 2, to: sprint("Sprint 2", 10), task: true },
    ],
    staying: [{ id: 5, why: "Doing" }],
  };
  const read = new Map<number, MoveItem>([
    [1, item],
    [2, { id: 2, rev: 20, type: "Job", state: "Open", iterationPath: from }],
  ]);

  it("one PATCH and one dialog line per moved item and Task, with the staying list", () => {
    const plan = planFeatureShift({ shift, read, featureTitle: "Feat" });
    expect(plan.ids).toEqual([1, 2]);
    expect(plan.title).toBe("Moved Feat +1 sprint");
    expect(plan.steps[1]?.request.ops).toEqual([
      { op: "test", path: "/rev", value: 20 },
      { op: "add", path: `/fields/${ITERATION_FIELD}`, value: "P\\R\\Sprint 2" },
    ]);
    expect(plan.dialog?.lines.map((l) => l.label)).toEqual(["#1", "child #2", "stay"]);
    expect(plan.dialog?.staying).toEqual([{ id: 5, why: "Doing" }]);
    const undo = planUndo({
      id: "g",
      at: 1,
      title: plan.title,
      state: "applied",
      lines: plan.steps.map((s) => ({ ...s.line, rev: 1 })),
    });
    expect(undo.map((u) => u.id).sort((a, b) => a - b)).toEqual([1, 2]);
  });

  it("passes a refusal through and refuses an item that was not read", () => {
    expect(
      planFeatureShift({ shift: { ...shift, moves: [], refused: "no" }, read, featureTitle: "F" })
        .refusal,
    ).toBe("no");
    expect(planFeatureShift({ shift, read: new Map(), featureTitle: "F" }).refusal).toContain("#1");
  });
});

describe("planParentDrop (FR-007)", () => {
  const REV = "System.LinkTypes.Hierarchy-Reverse";
  const to = { team: "B", path: "P\\B\\S1", name: "S1", start: 100, end: 113 };
  const read = {
    item: {
      id: 1,
      rev: 5,
      type: "Req",
      state: "New",
      iterationPath: "P\\A\\S1",
      title: "Story",
      teamValue: "P\\A",
      relationIndex: 2,
    },
    tasks: new Map([
      [
        7,
        { id: 7, rev: 3, type: "Job", state: "Open", iterationPath: "P\\A\\S1", teamValue: "P\\A" },
      ],
    ]),
    teamField: "System.AreaPath",
    parentUrl: "https://x/_apis/wit/workItems/30",
    oldParentTitle: "Old",
    newParentTitle: "New",
  };
  const swap: ParentDrop = { id: 1, oldParent: 20, newParent: 30, reparent: true, tasks: [] };

  it("a swap in the own lane: test rev, remove the index, add the relation; one relation line", () => {
    const plan = planParentDrop(swap, read);
    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]?.request.ops).toEqual([
      { op: "test", path: "/rev", value: 5 },
      { op: "remove", path: "/relations/2" },
      {
        op: "add",
        path: "/relations/-",
        value: { rel: REV, url: "https://x/_apis/wit/workItems/30" },
      },
    ]);
    expect(plan.steps[0]?.line.relation).toEqual({ rel: REV, oldParent: 20, newParent: 30 });
    expect(plan.dialog?.lines[0]).toMatchObject({
      label: "Parent",
      text: "#20 Old \u2192 #30 New",
    });
  });

  it("another lane writes the team field and the iteration; Tasks follow", () => {
    const plan = planParentDrop(
      {
        ...swap,
        teamValue: { old: "P\\A", new: "P\\B" },
        to,
        tasks: [{ id: 7, teamValue: { old: "P\\A", new: "P\\B" }, to }],
      },
      read,
    );
    expect(plan.steps.map((s) => s.request.id)).toEqual([1, 7]);
    expect(plan.steps[0]?.request.ops.slice(3)).toEqual([
      { op: "add", path: "/fields/System.AreaPath", value: "P\\B" },
      { op: "add", path: `/fields/${ITERATION_FIELD}`, value: to.path },
    ]);
    expect(plan.dialog?.lines.map((l) => l.label)).toEqual([
      "Parent",
      "Team",
      "Sprint",
      "child #7",
    ]);
    // Undo: the relation line apart, fields restored, the answer's rev.
    const logged = plan.steps.flatMap((s) => (s.lines ?? [s.line]).map((l) => ({ ...l, rev: 9 })));
    const [first] = planUndo({ id: "g", at: 0, title: "t", state: "applied", lines: logged }).slice(
      -1,
    );
    expect(first?.relation).toEqual({ rel: REV, oldParent: 20, newParent: 30 });
    expect(first?.ops[0]).toEqual({ op: "test", path: "/rev", value: 9 });
  });

  it("an item with no parent adds only; a missing index or a refusal writes nothing", () => {
    const orphan = planParentDrop({ ...swap, oldParent: undefined } as ParentDrop, {
      ...read,
      item: { ...read.item, relationIndex: undefined },
    });
    expect(orphan.steps[0]?.request.ops.map((o) => o.op)).toEqual(["test", "add"]);
    expect(
      planParentDrop(swap, { ...read, item: { ...read.item, relationIndex: undefined } }).refusal,
    ).toMatch(/parent link/);
    expect(planParentDrop({ ...swap, refused: "no" }, read)).toMatchObject({
      refusal: "no",
      steps: [],
    });
  });
});

describe("planSeveral (FR-010)", () => {
  const second = { id: 2, rev: 8, type: "Req", state: "Doing", iterationPath: "P\\R\\Other 1" };
  const t2 = { path: "P\\R\\Other 2", name: "Other 2" };
  it("one PATCH per item and Task, lines grouped per item, always the dialog", () => {
    const plan = planSeveral({
      moves: [
        { process, item, tasks: [task(3, "Open")], target },
        { process, item: second, tasks: [], target: t2 },
      ],
      stays: [{ id: 9, why: "already in Sprint 2" }],
    });
    expect(plan.ids).toEqual([1, 3, 2]);
    expect(plan.title).toBe("Moved 2 items");
    expect(plan.dialog?.lines.map((l) => l.label)).toEqual([
      "#1",
      "#1 \u00b7 1 child item",
      "#2",
      "#2 \u00b7 started",
      "stay",
    ]);
    expect(plan.dialog?.staying).toEqual([{ id: 9, why: "already in Sprint 2" }]);
    expect(plan.steps[2]?.request.ops[0]).toEqual({ op: "test", path: "/rev", value: 8 });
  });

  it("an item already in its sprint (fresh read) stays; none left refuses", () => {
    const there = { ...item, iterationPath: target.path };
    const plan = planSeveral({
      moves: [
        { process, item: there, tasks: [], target },
        { process, item: second, tasks: [], target: t2 },
      ],
      stays: [],
    });
    expect(plan.ids).toEqual([2]);
    expect(plan.dialog?.staying[0]?.id).toBe(1);
    expect(
      planSeveral({ moves: [{ process, item: there, tasks: [], target }], stays: [] }).refusal,
    ).toMatch(/already/);
  });

  it("derives the dates once for the Features the items leave", () => {
    const d = (iso: string): number => parseDay(iso) as number;
    const S = "Custom.Start";
    const dates: MoveDates = {
      setting: { start: S, target: "Custom.Target" },
      typeFields: new Map([
        [
          "Feat",
          new Map([
            [S, "dateTime"],
            ["Custom.Target", "dateTime"],
          ]),
        ],
      ]),
      range: { start: d("2026-01-01"), end: d("2026-12-31") },
      items: new Map<number, DerivedItem>([
        [
          1,
          {
            id: 1,
            type: "Req",
            level: "requirement",
            parentId: 10,
            from: d("2026-03-02"),
            to: d("2026-03-16"),
          },
        ],
        [
          2,
          {
            id: 2,
            type: "Req",
            level: "requirement",
            parentId: 10,
            from: d("2026-03-02"),
            to: d("2026-03-16"),
          },
        ],
        [
          10,
          {
            id: 10,
            type: "Feat",
            level: "card",
            childIds: [1, 2],
            start: dayStamp(d("2026-03-02")),
          },
        ],
      ]),
      parents: [{ id: 10, rev: 3, type: "Feat", title: "Feature A" }],
    };
    const days = { from: d("2026-03-16"), to: d("2026-03-30") };
    const plan = planSeveral({
      moves: [
        { process, item, tasks: [], target: { ...target, days } },
        { process, item: { ...second, state: "New" }, tasks: [], target: { ...t2, days } },
      ],
      stays: [],
      dates,
    });
    expect(plan.ids).toEqual([1, 2, 10]);
    expect(plan.dialog?.lines.at(-1)?.label).toBe("Feat");
  });
});

describe("planParentDropSeveral (FR-010)", () => {
  const read = (id: number, index: number) => ({
    item: {
      id,
      rev: id * 5,
      type: "Req",
      state: "New",
      iterationPath: "P\\A\\S1",
      title: `Story ${String(id)}`,
      relationIndex: index,
    },
    tasks: new Map(),
    teamField: "System.AreaPath",
    parentUrl: "https://x/_apis/wit/workItems/30",
    newParentTitle: "New",
  });
  const swap = (id: number): ParentDrop => ({
    id,
    oldParent: 20,
    newParent: 30,
    reparent: true,
    tasks: [],
  });
  it("one PATCH per item, lines prefixed per item", () => {
    const plan = planParentDropSeveral([
      { drop: swap(1), read: read(1, 2) },
      { drop: swap(2), read: read(2, 0) },
    ]);
    expect(plan.ids).toEqual([1, 2]);
    expect(plan.title).toBe("Moved 2 items under #30");
    expect(plan.dialog?.lines.map((l) => l.label)).toEqual([
      "#1 \u00b7 Parent",
      "#2 \u00b7 Parent",
    ]);
    expect(plan.steps[1]?.request.ops[1]).toEqual({ op: "remove", path: "/relations/0" });
  });
  it("one refusal refuses all, naming the item", () => {
    const plan = planParentDropSeveral([
      { drop: swap(1), read: read(1, 2) },
      { drop: { ...swap(2), refused: "It is under #30 already." }, read: read(2, 0) },
    ]);
    expect(plan).toMatchObject({ steps: [], refusal: "#2: It is under #30 already." });
  });
});

describe("a drop on the release iteration (060 FR-013)", () => {
  const d = (iso: string): number => parseDay(iso) as number;
  const dates: MoveDates = {
    setting: { start: "Custom.Start", target: "Custom.Target" },
    typeFields: new Map([
      [
        "Feat",
        new Map([
          ["Custom.Start", "dateTime"],
          ["Custom.Target", "dateTime"],
        ]),
      ],
    ]),
    range: { start: d("2026-01-01"), end: d("2026-03-31") },
    items: new Map<number, DerivedItem>([
      [1, { id: 1, type: "Req", level: "requirement", parentId: 10, from: 0, to: 1 }],
      [
        2,
        {
          id: 2,
          type: "Req",
          level: "requirement",
          parentId: 10,
          from: d("2026-02-02"),
          to: d("2026-02-14"),
        },
      ],
      [10, { id: 10, type: "Feat", level: "card", childIds: [1, 2] }],
    ]),
    parents: [{ id: 10, rev: 3, type: "Feat", title: "Feature A" }],
  };

  it("leaves the item out of the derived dates", () => {
    const plan = planMove({
      process,
      item,
      tasks: [],
      target: { path: "P\\R", name: "R", days: null },
      dates,
    });
    expect(plan.steps[1]?.lines?.map((l) => l.new)).toEqual([
      "2026-02-02T00:00:00Z",
      "2026-02-13T00:00:00Z",
    ]);
  });
});
