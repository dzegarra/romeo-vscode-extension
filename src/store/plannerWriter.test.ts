import { beforeEach, describe, expect, it, vi } from "vitest";
import { dataLayerFor, resetRegistry } from "./data/dataLayer";
import { makeGateway, sentBody } from "../../test/support/fakeGateway";
import type { ProcessModel } from "../core/process/model";
import type { ChangeGroup, PlannerHostMessage } from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import type { LoadedPlan } from "./plannerStore";
import {
  CHANGES_KEY,
  PlannerWriter,
  writeSignature,
  type PlannerWriterDeps,
} from "./plannerWriter";
import type { MadeSprint, WaitingMove } from "./sprintCreator";

// The data layers are shared by organization: each test starts with none.
beforeEach(() => resetRegistry());

const process: ProcessModel = {
  types: [
    {
      name: "Req",
      disabled: false,
      states: [
        { name: "New", category: "Proposed" },
        { name: "Doing", category: "InProgress" },
        { name: "Done", category: "Completed" },
      ],
    },
    {
      name: "Job",
      disabled: false,
      states: [
        { name: "Open", category: "Proposed" },
        { name: "Active", category: "InProgress" },
      ],
    },
  ],
  bugTypes: [],
  hiddenTypes: [],
};
const connection: Connection = {
  org: "o",
  project: "P",
  projectId: "pid",
  templateTypeId: "t",
  source: "settings",
  auth: "pat",
};
const FROM = "P\\R\\Sprint 1";
const TO = "P\\R\\Sprint 2";
// Team A's Sprint 1 is days 0..9, Sprint 2 days 10..19.
const sprint = (name: string, path: string, start: number, end: number) => ({
  team: "A",
  path,
  name,
  start,
  end,
});
const loaded = {
  release: { kind: "node", path: "P\\R" },
  levels: { requirement: { types: ["Req"] }, task: { types: ["Job"] } },
  snapshot: {
    items: [
      { id: 1, level: "requirement", lane: "A", iterationPath: FROM },
      { id: 2, level: "card", lane: "A", iterationPath: FROM },
      { id: 3, level: "requirement", lane: "B", iterationPath: FROM },
    ],
  },
  model: { items: [{ id: 1, outside: false }] },
  cadences: [
    {
      teams: ["A"],
      sprints: [
        { start: 0, end: 9, label: "Sprint 1", members: [sprint("Sprint 1", FROM, 0, 9)] },
        { start: 10, end: 19, label: "Sprint 2", members: [sprint("Sprint 2", TO, 10, 19)] },
        { start: 20, end: 29, label: "Sprint 3", members: [], projected: true },
      ],
    },
  ],
} as unknown as LoadedPlan;

// The Feature 20 holds requirement 1 (lane A); sprints 1..3 as above.
const withFeature = {
  ...loaded,
  snapshot: {
    items: [
      ...(loaded.snapshot.items as unknown[]),
      { id: 20, level: "card", lane: "A", title: "Feat", iterationPath: "" },
    ],
  },
  model: {
    items: [
      { id: 20, outside: false, level: "card" },
      {
        id: 1,
        outside: false,
        level: "requirement",
        parentId: 20,
        team: "A",
        type: "Req",
        state: "New",
        iterationPath: FROM,
      },
    ],
  },
} as unknown as LoadedPlan;

type Patch = { id: number; body: unknown };

function setup(
  opts: {
    children?: number[];
    /** Item 1 has this parent (a Hierarchy-Reverse relation after one Forward). */
    parent?: number;
    /** Item 1 has a Related link to this item (the first relation when there are no others). */
    related?: number;
    patch?: (id: number, n: number) => number;
    teamDays?: PlannerWriterDeps["teamDays"];
    plan?: LoadedPlan;
    dates?: (gateway: PlannerWriterDeps["gateway"]) => NonNullable<PlannerWriterDeps["dates"]>;
    fields?: (id: number) => Record<string, unknown>;
    capacity?: PlannerWriterDeps["capacity"];
    meters?: PlannerWriterDeps["meters"];
    estimateOf?: PlannerWriterDeps["estimateOf"];
    personOf?: PlannerWriterDeps["personOf"];
    sprints?: PlannerWriterDeps["sprints"];
    /** Items the reads do not answer. */
    unreadable?: number[];
  } = {},
) {
  const patches: Patch[] = [];
  const children = opts.children ?? [];
  let requests = 0;
  const { gateway } = makeGateway((url, init) => {
    requests++;
    if (init.method === "PATCH") {
      const id = Number(url.pathname.split("/").pop());
      patches.push({ id, body: sentBody(init) });
      const status = opts.patch?.(id, patches.length) ?? 200;
      return status === 200
        ? { body: { id, rev: id * 100 + 1, fields: {}, url: "" } }
        : { status, body: { message: "nope", typeKey: "X" } };
    }
    const ids = (sentBody<{ ids: number[] }>(init).ids ?? []) as number[];
    const rel = children.map((c) => ({
      rel: "System.LinkTypes.Hierarchy-Forward",
      url: `https://x/_apis/wit/workItems/${String(c)}`,
    }));
    return {
      body: {
        value: ids
          .filter((id) => !opts.unreadable?.includes(id))
          .map((id) => ({
            id,
            rev: id === 1 ? 5 : id * 10,
            fields: {
              "System.WorkItemType": id === 1 ? "Req" : "Job",
              "System.State": id === 1 ? "New" : "Open",
              "System.IterationPath": FROM,
              "System.Title": `t${String(id)}`,
              ...opts.fields?.(id),
            },
            ...(id === 1
              ? {
                  relations: [
                    ...rel,
                    ...(opts.related === undefined
                      ? []
                      : [
                          {
                            rel: "System.LinkTypes.Related",
                            url: `https://x/_apis/wit/workItems/${String(opts.related)}`,
                          },
                        ]),
                    ...(opts.parent === undefined
                      ? []
                      : [
                          {
                            rel: "System.LinkTypes.Hierarchy-Reverse",
                            url: `https://x/_apis/wit/workItems/${String(opts.parent)}`,
                          },
                        ]),
                  ],
                }
              : {}),
            url: "",
          })),
      },
    };
  });
  const store = new Map<string, unknown>();
  const posted: PlannerHostMessage[] = [];
  const reload = vi.fn(() => Promise.resolve());
  const writer = new PlannerWriter({
    gateway,
    connection: () => connection,
    plan: () => opts.plan ?? loaded,
    process: () => Promise.resolve(process),
    ...(opts.dates ? { dates: opts.dates(gateway) } : {}),
    ...(opts.teamDays ? { teamDays: opts.teamDays } : {}),
    ...(opts.capacity ? { capacity: opts.capacity } : {}),
    ...(opts.meters ? { meters: opts.meters } : {}),
    ...(opts.personOf ? { personOf: opts.personOf } : {}),
    ...(opts.estimateOf ? { estimateOf: opts.estimateOf } : {}),
    ...(opts.sprints ? { sprints: opts.sprints } : {}),
    storage: {
      get: <T>(k: string) => store.get(k) as T | undefined,
      update: (k, v) => void store.set(k, v),
    },
    reload,
    post: (m) => void posted.push(m),
    now: () => 1_000,
    newId: () => "g1",
  });
  return { writer, patches, posted, reload, store, requests: () => requests };
}
const types = (p: PlannerHostMessage[]) => p.map((m) => m.type);

describe("PlannerWriter dropFeature", () => {
  it("asks first with one line per item and Task, writes one group on confirm, undo puts all back", async () => {
    const { writer, patches, posted } = setup({ children: [7], plan: withFeature });
    await writer.dropFeature(20, "A", 3, 12); // Sprint 1 to Sprint 2
    expect(patches).toEqual([]);
    const dialog = posted.at(-1);
    expect(dialog).toMatchObject({ type: "moveDialog", dialog: { itemId: 20, staying: [] } });
    expect(
      (dialog as { dialog: { lines: { label: string }[] } }).dialog.lines.map((l) => l.label),
    ).toEqual(["#1", "child #7"]);
    await writer.confirm();
    expect(patches.map((p) => p.id)).toEqual([1, 7]);
    const groups = writer.changes();
    expect(groups).toHaveLength(1);
    expect(groups[0]?.lines.map((l) => l.id)).toEqual([1, 7]);
    await writer.undo("g1");
    expect(
      patches
        .slice(2)
        .map((p) => p.id)
        .sort((a, b) => a - b),
    ).toEqual([1, 7]);
    expect(writer.changes()[0]?.state).toBe("undone");
  });

  it("refuses what the page allowed wrongly, writing nothing", async () => {
    const { writer, patches, posted } = setup({ plan: withFeature });
    await writer.dropFeature(20, "A", 3, 5); // same sprint
    await writer.dropFeature(20, "A", 3, 25); // projected sprint
    await writer.dropFeature(20, "B", 3, 12); // lane with no item
    await writer.dropFeature(1, "A", 3, 12); // not a Feature
    await writer.dropFeature(99, "A", 3, 12); // not on the board
    expect(patches).toEqual([]);
    expect(posted.filter((m) => m.type === "error")).toHaveLength(5);
    expect(posted.some((m) => m.type === "moveDialog")).toBe(false);
  });

  it("reads the lane's items fresh and in batches", async () => {
    const { writer, requests } = setup({ plan: withFeature });
    await writer.dropFeature(20, "A", 3, 12);
    expect(requests()).toBe(1); // one batch for the items; no Tasks, no second request
  });
});

// Features 20 and 30 (Feat); requirement 1 of team A sits under 20; team B owns P\\B and has a sprint on day 0.
const sprintB = { team: "B", path: "P\\R\\B1", name: "B1", start: 0, end: 9 };
const parentPlan = {
  ...withFeature,
  levels: { card: { types: ["Feat"] }, requirement: { types: ["Req"] }, task: { types: ["Job"] } },
  owners: [
    { name: "A", field: "System.AreaPath", areas: [{ value: "P\\A", includeChildren: true }] },
    {
      name: "B",
      field: "System.AreaPath",
      areas: [{ value: "P\\B", includeChildren: true }],
      defaultValue: "P\\B",
    },
  ],
  cadences: [
    {
      teams: ["A", "B"],
      sprints: [
        {
          start: 0,
          end: 9,
          label: "Sprint 1",
          members: [sprint("Sprint 1", FROM, 0, 9), sprintB],
        },
      ],
    },
  ],
  snapshot: {
    items: [
      ...(withFeature.snapshot.items as unknown[]),
      { id: 30, level: "card", lane: "A", title: "Other", iterationPath: "" },
    ],
  },
  model: {
    items: [
      ...(withFeature.model.items as unknown[]),
      { id: 30, outside: false, level: "card", type: "Feat" },
    ],
  },
} as unknown as LoadedPlan;
const feats = (id: number) =>
  id === 20 || id === 30
    ? { "System.WorkItemType": "Feat", "System.AreaPath": "P\\A" }
    : { "System.AreaPath": "P\\A" };

describe("PlannerWriter dropOnFeature (033/FR-007)", () => {
  it("swaps the parent in one PATCH after the dialog; Undo resolves the index fresh", async () => {
    const { writer, patches, posted } = setup({ plan: parentPlan, parent: 20, fields: feats });
    await writer.dropOnFeature([1], 30, "A");
    expect(patches).toEqual([]);
    expect(posted.at(-1)).toMatchObject({
      type: "moveDialog",
      dialog: { itemId: 1, lines: [{ label: "Parent" }] },
    });
    await writer.confirm();
    expect(patches).toEqual([
      {
        id: 1,
        body: [
          { op: "test", path: "/rev", value: 5 },
          { op: "remove", path: "/relations/0" },
          {
            op: "add",
            path: "/relations/-",
            value: {
              rel: "System.LinkTypes.Hierarchy-Reverse",
              url: "https://dev.azure.com/o/_apis/wit/workItems/30",
            },
          },
        ],
      },
    ]);
    const [group] = writer.changes();
    expect(group?.lines).toEqual([
      {
        id: 1,
        field: "System.Parent",
        old: "20",
        new: "30",
        rev: 101,
        relation: {
          rel: "System.LinkTypes.Hierarchy-Reverse",
          oldParent: 20,
          newParent: 30,
        },
      },
    ]);
    await writer.undo("g1");
    // The fake still answers item 1 under parent 20 (never swapped there): nothing to resolve, a conflict.
    expect(writer.changes()[0]?.state).toBe("applied");
    expect(patches).toHaveLength(1);
    expect(posted.some((m) => m.type === "error")).toBe(true);
  });

  it("undoes a swap against the fresh index and the rev of the write's answer", async () => {
    const { writer, patches } = setup({ plan: parentPlan, parent: 30, fields: feats });
    await writer.dropOnFeature([1], 30, "A"); // under 30 already: refused
    expect(patches).toEqual([]);
    const {
      writer: w2,
      patches: p2,
      store,
    } = setup({ plan: parentPlan, parent: 20, fields: feats });
    await w2.dropOnFeature([1], 30, "A");
    await w2.confirm();
    // The log says the item moved under 30; a fresh read says it is under 20, so put the log on 20->... instead:
    const key = "P\\R";
    const log = store.get("romeo-azdo.planner.changes") as Record<
      string,
      { lines: { relation?: { newParent: number } }[] }[]
    >;
    for (const g of log[key] ?? [])
      for (const l of g.lines) if (l.relation) l.relation.newParent = 20;
    await w2.undo("g1");
    expect(p2.at(-1)?.body).toEqual([
      { op: "test", path: "/rev", value: 101 },
      { op: "remove", path: "/relations/0" },
      {
        op: "add",
        path: "/relations/-",
        value: {
          rel: "System.LinkTypes.Hierarchy-Reverse",
          url: "https://x/_apis/wit/workItems/20",
        },
      },
    ]);
  });

  it("another lane adds the team field and sprint, Tasks follow", async () => {
    const { writer, patches, posted } = setup({
      plan: parentPlan,
      parent: 20,
      children: [7],
      fields: feats,
    });
    await writer.dropOnFeature([1], 30, "B");
    expect(
      (posted.at(-1) as { dialog: { lines: { label: string }[] } }).dialog.lines.map(
        (l) => l.label,
      ),
    ).toEqual(["Parent", "Team", "Sprint", "child #7"]);
    await writer.confirm();
    expect(patches.map((p) => p.id)).toEqual([1, 7]);
    expect(patches[0]?.body).toContainEqual({
      op: "add",
      path: "/fields/System.IterationPath",
      value: "P\\R\\B1",
    });
    expect(patches[0]?.body).toContainEqual({
      op: "add",
      path: "/fields/System.AreaPath",
      value: "P\\B",
    });
  });

  it("refuses what is wrong, writing nothing", async () => {
    const { writer, patches, posted } = setup({ plan: parentPlan, parent: 20, fields: feats });
    await writer.dropOnFeature([1], 20, "A"); // under it already
    await writer.dropOnFeature([1], 1, "A"); // not a Feature
    await writer.dropOnFeature([1], 30, "Z"); // not a team
    await writer.dropOnFeature([1, 3], 30, "A"); // 3 is not on the board
    await writer.dropOnFeature([99], 30, "A"); // not on the board
    expect(patches).toEqual([]);
    expect(posted.filter((m) => m.type === "error")).toHaveLength(5);
    expect(posted.some((m) => m.type === "moveDialog")).toBe(false);
  });
});

describe("PlannerWriter", () => {
  it("writes a move with no side effects, logs it and reloads", async () => {
    const { writer, patches, posted, reload } = setup();
    await writer.drop(1, "A", 12);
    expect(patches).toEqual([
      {
        id: 1,
        body: [
          { op: "test", path: "/rev", value: 5 },
          { op: "add", path: "/fields/System.IterationPath", value: TO },
        ],
      },
    ]);
    expect(posted).toContainEqual({ type: "writeProgress", group: "g1", done: 1, total: 1 });
    expect(posted.slice(-2).map((m) => m.type)).toEqual(["pending", "moved"]);
    expect(posted.at(-2)).toEqual({ type: "pending", ids: [] });
    expect(reload).toHaveBeenCalledOnce();
    const [group] = writer.changes();
    expect(group?.lines).toEqual([
      { id: 1, field: "System.IterationPath", old: FROM, new: TO, rev: 101 },
    ]);
    expect(group?.state).toBe("applied");
  });

  it("uses the lane team's working days and days off in the drop check", async () => {
    const teamDays = vi.fn(() => Promise.resolve({ workingDays: ["Monday"], daysOff: [] }));
    const { writer, patches } = setup({ teamDays });
    await writer.drop(1, "A", 12);
    expect(teamDays).toHaveBeenCalledWith("A", TO);
    expect(patches).toHaveLength(1);
  });

  it("refuses a drop the host rechecks as wrong, writing nothing", async () => {
    const { writer, patches, posted } = setup();
    await writer.drop(3, "A", 12); // lane B card dropped on lane A
    await writer.drop(1, "A", 25); // projected sprint
    await writer.drop(1, "A", 3); // already there
    await writer.drop(2, "A", 12); // not a requirement or bug
    await writer.drop(9, "A", 12); // not on the board
    expect(patches).toEqual([]);
    expect(posted.filter((m) => m.type === "error")).toHaveLength(5);
  });

  it("asks first when Tasks are involved, then writes on confirm or nothing on cancel", async () => {
    const { writer, patches, posted } = setup({ children: [7] });
    await writer.drop(1, "A", 12);
    expect(patches).toEqual([]);
    expect(posted.at(-1)).toMatchObject({ type: "moveDialog", dialog: { itemId: 1 } });
    await writer.drop(1, "A", 12);
    expect(posted.at(-1)).toMatchObject({ type: "error" }); // busy while waiting
    writer.cancel();
    expect(posted.at(-1)).toEqual({ type: "moveDialog", dialog: null });
    expect(writer.busy).toBe(false);
    await writer.drop(1, "A", 12);
    await writer.confirm();
    expect(patches.map((p) => p.id)).toEqual([1, 7]);
    expect(types(posted)).toContain("changes");
    expect(writer.changes()[0]?.lines).toHaveLength(2);
  });

  it("cancel while a move is still being read opens no dialog; the next move works (059/FR-010)", async () => {
    const { writer, patches, posted } = setup({ children: [7] });
    const first = writer.drop(1, "A", 12);
    writer.cancel();
    await first;
    expect(types(posted)).not.toContain("moveDialog");
    expect(writer.busy).toBe(false);
    await writer.drop(1, "A", 12);
    await writer.confirm();
    expect(patches.map((p) => p.id)).toEqual([1, 7]);
  });

  it("cancel lets a running write finish (059/FR-010)", async () => {
    const ref: { writer?: PlannerWriter } = {};
    const { writer, patches } = setup({
      children: [7],
      patch: () => {
        ref.writer?.cancel();
        return 200;
      },
    });
    ref.writer = writer;
    await writer.drop(1, "A", 12);
    await writer.confirm();
    expect(patches.map((p) => p.id)).toEqual([1, 7]);
  });

  it("a conflict stops the write: partly applied, with the conflict line", async () => {
    const { writer, patches, posted, reload } = setup({
      children: [7],
      patch: (_id, n) => (n === 2 ? 412 : 200),
    });
    await writer.drop(1, "A", 12);
    await writer.confirm();
    expect(patches).toHaveLength(2);
    const [group] = writer.changes();
    expect(group?.state).toBe("partly");
    expect(group?.lines.map((l) => l.id)).toEqual([1]);
    expect(group?.error).toContain("#7");
    expect(posted).toContainEqual({ type: "error", message: group?.error });
    expect(reload).toHaveBeenCalledOnce();
  });

  it("undoes a group with test /rev of our write, and reports a conflict", async () => {
    const { writer, patches, store } = setup();
    const group: ChangeGroup = {
      id: "u1",
      at: 1_000,
      title: "Moved",
      state: "applied",
      lines: [{ id: 1, field: "System.IterationPath", old: FROM, new: TO, rev: 101 }],
    };
    store.set(CHANGES_KEY, { "P\\R": [group] });
    // Our own write's answer is what the layer holds (the writer tests that rev).
    dataLayerFor("o").collections.applyAnswers([
      { answer: { id: 1, rev: 101, fields: {}, readAt: 1, fieldsAsked: [] }, project: "P" },
    ]);
    await writer.undo("u1");
    expect(patches[0]).toEqual({
      id: 1,
      body: [
        { op: "test", path: "/rev", value: 101 },
        { op: "replace", path: "/fields/System.IterationPath", value: FROM },
      ],
    });
    expect(writer.changes()[0]?.state).toBe("undone");
  });

  it("undo with a changed item leaves it and says so", async () => {
    const { writer, store, posted } = setup({ patch: () => 412 });
    store.set(CHANGES_KEY, {
      "P\\R": [
        {
          id: "u1",
          at: 1_000,
          title: "Moved",
          state: "applied",
          lines: [{ id: 1, field: "System.IterationPath", old: FROM, new: TO, rev: 101 }],
        },
      ],
    });
    await writer.undo("u1");
    expect(writer.changes()[0]?.state).toBe("applied");
    expect(posted).toContainEqual({
      type: "error",
      message: "#1 was changed by someone else since; left as it is",
    });
  });

  // Our write left revision 3; item 1 is now at 5: someone edited another field since.
  const logged = (line: Omit<ChangeGroup["lines"][number], "id" | "rev">) => ({
    "P\\R": [
      { id: "u1", at: 1_000, title: "t", state: "applied", lines: [{ id: 1, rev: 3, ...line }] },
    ],
  });

  it("undoes a link although the item was edited since (034/FR-007)", async () => {
    const { writer, patches, store } = setup({ related: 2 });
    const added = { kind: "related" as const, a: 1, b: 2 };
    store.set(CHANGES_KEY, logged({ field: "Link", old: "", new: "Related", link: { added } }));
    await writer.undo("u1");
    expect(patches).toEqual([
      {
        id: 1,
        body: [
          { op: "test", path: "/rev", value: 5 },
          { op: "remove", path: "/relations/0" },
        ],
      },
    ]);
    expect(writer.changes()[0]?.state).toBe("undone");
  });

  it("still leaves a field when a fresh read raised the held rev since our write", async () => {
    const { writer, patches, store, posted } = setup();
    store.set(CHANGES_KEY, logged({ field: "System.IterationPath", old: FROM, new: TO }));
    await writer.read("o", [1], { fields: ["System.Title"] });
    await writer.undo("u1");
    expect(patches).toEqual([]);
    expect(posted).toContainEqual({
      type: "error",
      message: "#1 was changed by someone else since; left as it is",
    });
  });

  describe("dates of the Feature and the Epic (033/FR-003)", () => {
    const S = "Custom.Start";
    const T = "Custom.Target";
    // Item 1 sits in Sprint 1 (days 0..9) under Feature 10 under Epic 20; it moves to Sprint 2 (days 10..19).
    const dated = {
      ...loaded,
      dateFields: { start: S, target: T },
      typeFieldTypes: new Map(
        ["Feat", "Epic"].map((t) => [
          t,
          new Map([
            [S, "dateTime"],
            [T, "dateTime"],
          ]),
        ]),
      ),
      levels: {
        requirement: { types: ["Req"] },
        card: { types: ["Feat"] },
        task: { types: ["Job"] },
      },
      model: {
        range: { start: 0, end: 30 },
        items: [
          {
            id: 1,
            outside: false,
            type: "Req",
            level: "requirement",
            parentId: 10,
            from: 0,
            to: 10,
          },
          { id: 10, outside: false, type: "Feat", level: "card", parentId: 20, rev: 3 },
          { id: 20, outside: false, type: "Epic", level: "group", rev: 4 },
        ],
      },
    } as unknown as LoadedPlan;
    const fields = (id: number) =>
      id === 10 || id === 20
        ? {
            "System.WorkItemType": id === 10 ? "Feat" : "Epic",
            [S]: "1970-01-01T00:00:00Z",
            [T]: "1970-01-10T00:00:00Z",
          }
        : {};
    const readMissing = vi.fn((ids: readonly number[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, id === 10 ? [req] : []]))),
    );
    const req = { id: 1, fields: { "System.WorkItemType": "Req", "System.IterationPath": FROM } };
    const deps = (
      gateway: PlannerWriterDeps["gateway"],
    ): NonNullable<PlannerWriterDeps["dates"]> => {
      return {
        gateway,
        readMissing,
        childrenRead: () => true,
      };
    };

    it("writes the Feature and Epic dates in the same group and undoes them with it", async () => {
      const { writer, patches, posted } = setup({ plan: dated, dates: deps, fields });
      await writer.drop(1, "A", 12);
      expect(posted.at(-1)).toMatchObject({ type: "moveDialog", dialog: { itemId: 1 } });
      await writer.confirm();
      expect(patches.map((p) => p.id)).toEqual([1, 10, 20]);
      expect(writer.changes()[0]?.lines.map((l) => [l.id, l.field])).toEqual([
        [1, "System.IterationPath"],
        [10, S],
        [10, T],
        [20, S],
        [20, T],
      ]);
      await writer.undo("g1");
      expect(patches.slice(3).map((p) => p.id)).toEqual([20, 10, 1]);
    });

    it("with the setting empty it writes only the move", async () => {
      const { writer, patches } = setup({
        plan: { ...dated, dateFields: {} } as LoadedPlan,
        dates: deps,
        fields,
      });
      await writer.drop(1, "A", 12);
      expect(patches.map((p) => p.id)).toEqual([1]);
      expect(readMissing).not.toHaveBeenCalled();
    });

    describe("sync dates (033/FR-004)", () => {
      const date = (day: string) => `1970-01-${day}T00:00:00Z`;
      // Feature 10 and Epic 20 end on day 19 but their PBI ends on day 9.
      const stale = (id: number) => ({
        ...fields(id),
        ...(id === 10 || id === 20 ? { [T]: date("20") } : {}),
      });
      const source = (id: number, type: string) => ({
        id,
        rev: id * 10,
        type,
        title: `t${String(id)}`,
        start: date("01"),
        target: date("20"),
      });
      const withSources = {
        ...dated,
        dateSources: [source(10, "Feat"), source(20, "Epic")],
      } as unknown as LoadedPlan;

      it("lists the mismatches from the loaded plan with no request", async () => {
        const { writer, posted, requests } = setup({
          plan: withSources,
          dates: deps,
          fields: stale,
        });
        await writer.syncDates();
        expect(posted.at(-1)).toMatchObject({
          type: "dateMismatches",
          features: 1,
          epics: 1,
          items: [{ id: 10 }, { id: 20 }],
        });
        expect(requests()).toBe(0);
      });

      it("leaves an item alone whose children were not all read", async () => {
        const { writer, posted } = setup({
          plan: withSources,
          dates: (g) => ({ ...deps(g), childrenRead: (id) => id !== 10 }),
          fields: stale,
        });
        await writer.syncDates();
        expect(posted.at(-1)).toMatchObject({ type: "dateMismatches", items: [] });
      });

      it("writes them from a fresh read in one group and logs every line", async () => {
        const { writer, patches, posted } = setup({
          plan: withSources,
          dates: deps,
          fields: stale,
        });
        await writer.syncDates();
        await writer.confirmSync();
        expect(patches).toEqual([
          {
            id: 10,
            body: [
              { op: "test", path: "/rev", value: 100 },
              { op: "add", path: `/fields/${T}`, value: date("10") },
            ],
          },
          {
            id: 20,
            body: [
              { op: "test", path: "/rev", value: 200 },
              { op: "add", path: `/fields/${T}`, value: date("10") },
            ],
          },
        ]);
        expect(posted).toContainEqual({ type: "writeProgress", group: "g1", done: 2, total: 2 });
        expect(posted.some((m) => m.type === "moved")).toBe(false); // 059/FR-013
        expect(posted.at(-1)).toEqual({ type: "pending", ids: [] });
        expect(writer.changes()[0]?.lines.map((l) => [l.id, l.field])).toEqual([
          [10, T],
          [20, T],
        ]);
      });

      it("writes nothing when the list changed since it was shown", async () => {
        let fresh = false;
        const { writer, patches, posted } = setup({
          plan: withSources,
          dates: deps,
          fields: (id) => (fresh && id === 20 ? fields(id) : stale(id)),
        });
        await writer.syncDates();
        fresh = true; // Epic 20 was fixed by someone else
        await writer.confirmSync();
        expect(patches).toEqual([]);
        expect(posted.at(-1)).toMatchObject({
          type: "dateMismatches",
          changed: true,
          items: [{ id: 10 }],
        });
      });

      it("a lock while the sync dialog waits leaves the writer free (059/FR-010)", async () => {
        const { writer, patches } = setup({ plan: withSources, dates: deps, fields: stale });
        await writer.syncDates();
        writer.cancel();
        expect(writer.busy).toBe(false);
        await writer.confirmSync();
        expect(patches.map((p) => p.id)).toEqual([10, 20]);
      });

      it("Cancel after the first of two items writes exactly one and keeps it undoable", async () => {
        const ref: { writer?: PlannerWriter } = {};
        const { writer, patches } = setup({
          plan: withSources,
          dates: deps,
          fields: stale,
          patch: (_id, n) => {
            if (n === 1) ref.writer?.cancelSync();
            return 200;
          },
        });
        ref.writer = writer;
        await writer.syncDates();
        await writer.confirmSync();
        expect(patches.map((p) => p.id)).toEqual([10]);
        const [group] = writer.changes();
        expect(group?.lines.map((l) => [l.id, l.field])).toEqual([[10, T]]);
        await writer.undo("g1");
        expect(patches.map((p) => p.id)).toEqual([10, 10]);
      });

      it("with the setting empty it lists nothing", async () => {
        const { writer, posted, requests } = setup({
          plan: { ...withSources, dateFields: {} } as LoadedPlan,
          dates: deps,
          fields: stale,
        });
        await writer.syncDates();
        expect(posted.at(-1)).toMatchObject({ type: "dateMismatches", items: [] });
        expect(requests()).toBe(0);
      });
    });
  });
});

// Requirements 1 (in Sprint 1), 4 (already in Sprint 2) and 5 (Sprint 1) of lane A; 3 is team B's, not in the model.
const severalPlan = {
  ...parentPlan,
  snapshot: {
    items: [
      ...(parentPlan.snapshot.items as unknown[]),
      { id: 4, level: "requirement", lane: "A", iterationPath: TO },
      { id: 5, level: "requirement", lane: "A", iterationPath: FROM },
    ],
  },
  cadences: [
    {
      teams: ["A"],
      sprints: [
        { start: 0, end: 9, label: "Sprint 1", members: [sprint("Sprint 1", FROM, 0, 9)] },
        { start: 10, end: 19, label: "Sprint 2", members: [sprint("Sprint 2", TO, 10, 19)] },
        { start: 20, end: 29, label: "Sprint 3", members: [], projected: true },
      ],
    },
  ],
  model: {
    items: [
      ...(parentPlan.model.items as unknown[]),
      { id: 4, outside: false, level: "requirement", team: "A", parentId: 20 },
      { id: 5, outside: false, level: "requirement", team: "A", parentId: 20 },
    ],
  },
} as unknown as LoadedPlan;
const reqs = (id: number) =>
  id === 4
    ? { "System.WorkItemType": "Req", "System.State": "New", "System.IterationPath": TO }
    : id === 5
      ? { "System.WorkItemType": "Req", "System.State": "New" }
      : feats(id);

describe("PlannerWriter moved (059/FR-013)", () => {
  const moved = (p: PlannerHostMessage[]) => p.filter((m) => m.type === "moved");

  it("is posted after a complete move without the dialog, with the group that undo takes", async () => {
    const { writer, posted, reload } = setup();
    await writer.drop(1, "A", 12);
    expect(moved(posted)).toEqual([{ type: "moved", group: "g1", id: 1, sprint: "Sprint 2" }]);
    expect(writer.changes()[0]?.id).toBe("g1");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("is posted once the plan was read again, so its Undo is not refused as busy", async () => {
    const { writer, posted, reload } = setup();
    let busyAtReload: boolean | undefined;
    reload.mockImplementationOnce(() => {
      busyAtReload = writer.busy;
      expect(moved(posted)).toEqual([]);
      return Promise.resolve();
    });
    await writer.drop(1, "A", 12);
    expect(busyAtReload).toBe(true);
    expect(posted.at(-1)?.type).toBe("moved");
    expect(writer.busy).toBe(false);
  });

  it("is not posted for a confirmed move, nor for its undo", async () => {
    const { writer, patches, posted } = setup({ children: [7] });
    await writer.drop(1, "A", 12);
    await writer.confirm();
    await writer.undo("g1");
    expect(patches.length).toBeGreaterThan(1);
    expect(moved(posted)).toEqual([]);
  });

  it("is not posted for a failed or a refused move", async () => {
    const failed = setup({ patch: () => 412 });
    await failed.writer.drop(1, "A", 12);
    const refused = setup();
    await refused.writer.drop(1, "A", 25); // projected sprint
    expect(moved([...failed.posted, ...refused.posted])).toEqual([]);
  });

  it("is not posted for an estimate edit or a recorded capacity edit", async () => {
    const { writer, patches, posted } = setup({
      capacity: () => ({ estimateField: "Custom.Estimate" }),
    });
    await writer.writeEstimate(1, 8);
    await writer.record({ id: "c1", at: 1_000, title: "Capacity", state: "applied", lines: [] });
    expect(patches).toHaveLength(1);
    expect(moved(posted)).toEqual([]);
  });
});

describe("PlannerWriter dropSeveral (033/FR-010)", () => {
  it("asks first, writes one group of one PATCH per item, and Undo puts all back", async () => {
    const { writer, patches, posted } = setup({ plan: severalPlan, fields: reqs });
    await writer.dropSeveral([1, 5, 4], 12);
    expect(patches).toEqual([]);
    expect(posted.at(-1)).toMatchObject({
      type: "moveDialog",
      dialog: {
        staying: [{ id: 4 }],
        lines: [{ label: "#1" }, { label: "#5" }, { label: "stay" }],
      },
    });
    await writer.confirm();
    expect(patches.map((p) => p.id)).toEqual([1, 5]);
    expect(patches[0]?.body).toEqual([
      { op: "test", path: "/rev", value: 5 },
      { op: "add", path: "/fields/System.IterationPath", value: TO },
    ]);
    expect(writer.changes()).toHaveLength(1);
    expect(writer.changes()[0]?.lines.map((l) => l.id)).toEqual([1, 5]);
    await writer.undo("g1");
    expect(
      patches
        .slice(2)
        .map((p) => p.id)
        .sort((a, b) => a - b),
    ).toEqual([1, 5]);
    expect(writer.changes()[0]?.state).toBe("undone");
  });

  it("reads the items and their Tasks in two batches, not one request per item", async () => {
    const { writer, requests } = setup({ plan: severalPlan, fields: reqs });
    await writer.dropSeveral([1, 5], 12);
    expect(requests()).toBe(1); // no child Tasks: the second batch is empty
  });

  it("one refusal refuses all and nothing is written", async () => {
    const { writer, patches, posted, requests } = setup({ plan: severalPlan, fields: reqs });
    await writer.dropSeveral([1, 5], 25); // projected sprint
    await writer.dropSeveral([1, 5], 40); // no sprint
    await writer.dropSeveral([1, 3], 12); // 3 is not in the model
    await writer.dropSeveral([1, 2], 12); // 2 is a Feature
    await writer.dropSeveral([4], 12); // all there already
    await writer.dropSeveral([1, 99], 12); // not on the board
    expect(patches).toEqual([]);
    expect(posted.filter((m) => m.type === "error")).toHaveLength(6);
    expect(posted.some((m) => m.type === "moveDialog")).toBe(false);
    expect(requests()).toBe(0);
  });
});

describe("PlannerWriter dropOnFeature, several (033/FR-010)", () => {
  it("one dialog grouped per item, one PATCH per item, one group, Undo restores both", async () => {
    const { writer, patches, posted } = setup({ plan: severalPlan, parent: 20, fields: reqs });
    await writer.dropOnFeature([1, 5], 30, "A");
    expect(patches).toEqual([]);
    expect(
      (posted.at(-1) as { dialog: { lines: { label: string }[] } }).dialog.lines.map(
        (l) => l.label,
      ),
    ).toEqual(["#1 \u00b7 Parent", "#5 \u00b7 Parent"]);
    await writer.confirm();
    expect(patches.map((p) => p.id)).toEqual([1, 5]);
    expect(writer.changes()).toHaveLength(1);
    expect(writer.changes()[0]?.lines.map((l) => l.id)).toEqual([1, 5]);
  });

  it("an item already under the Feature stays; all of them there refuses; the Feature is read once", async () => {
    const one = setup({ plan: severalPlan, parent: 30, fields: reqs });
    await one.writer.dropOnFeature([5, 1], 30, "A"); // 1 is under 30 already
    expect(one.posted.at(-1)).toMatchObject({
      type: "moveDialog",
      dialog: { staying: [{ id: 1 }] },
    });
    await one.writer.confirm();
    expect(one.patches.map((p) => p.id)).toEqual([5]);
    const all = setup({ plan: severalPlan, parent: 30, fields: reqs });
    await all.writer.dropOnFeature([1, 1], 30, "A"); // one id: refuses as a single drop
    expect(all.patches).toEqual([]);
    expect(all.posted.at(-1)).toMatchObject({ type: "error" });
  });
});

const pbi = { mode: "pbiEstimates", estimateField: "F.Effort" } as const;
const ann = { uniqueName: "ann@x", displayName: "Ann" };

describe("PlannerWriter assignDrop (035/FR-015)", () => {
  it("asks, then one PATCH with replace assignee and the sprint; Undo checks a fresh read", async () => {
    const { writer, patches, posted } = setup({
      capacity: () => pbi,
      fields: () => ({ "System.AssignedTo": ann }),
    });
    await writer.assignDrop([1], "bo@x", TO);
    expect(patches).toEqual([]);
    expect(posted.at(-1)).toMatchObject({
      type: "moveDialog",
      dialog: { lines: [{ label: "#1", text: "Ann \u2192 bo@x \u00b7 Sprint 1 \u2192 Sprint 2" }] },
    });
    await writer.confirm();
    expect(patches).toHaveLength(1);
    expect(patches[0]?.body).toEqual([
      { op: "test", path: "/rev", value: 5 },
      { op: "replace", path: "/fields/System.AssignedTo", value: "bo@x" },
      { op: "add", path: "/fields/System.IterationPath", value: TO },
    ]);
    const lines = writer.changes()[0]!.lines;
    expect(lines.map((l) => l.assign ?? l.field)).toEqual([
      { from: "ann@x", to: "bo@x" },
      "System.IterationPath",
    ]);
  });

  it("a lane's identity id is written as the person's sign-in name; the dialog shows their name", async () => {
    const id = "5f1c2a9e-0000-4000-8000-000000000001";
    const { writer, patches, posted } = setup({
      capacity: () => pbi,
      fields: () => ({}),
      personOf: (key) => (key === id ? { signIn: "bo@x", name: "Bo" } : undefined),
    });
    await writer.assignDrop([1], id);
    expect(posted.at(-1)).toMatchObject({
      type: "moveDialog",
      dialog: { title: "Give #1 to Bo?", lines: [{ label: "#1", text: "unassigned \u2192 Bo" }] },
    });
    await writer.confirm();
    expect(patches[0]?.body).toContainEqual({
      op: "replace",
      path: "/fields/System.AssignedTo",
      value: "bo@x",
    });
  });

  it("the sprint can be named, and the dialog has the new person's capacity line", async () => {
    const meter = {
      unit: "" as const,
      done: 0,
      inProgress: 2,
      notStarted: 6,
      notEstimated: 0,
      capacity: 10,
      over: false,
    };
    const asked: string[][] = [];
    const { writer, posted } = setup({
      capacity: () => pbi,
      fields: () => ({ "System.AssignedTo": ann }),
      meters: (person, team, path) => {
        asked.push([person, team, path]);
        return meter;
      },
      estimateOf: () => 3,
    });
    await writer.assignDrop([1], "bo@x", "Sprint 2");
    expect(asked).toEqual([["bo@x", "A", TO]]);
    expect(posted.at(-1)).toMatchObject({
      type: "moveDialog",
      dialog: {
        lines: expect.arrayContaining([
          expect.objectContaining({
            label: "bo@x \u00b7 Sprint 2",
            text: "8/10 \u2192 11/10, over",
          }),
        ]),
      },
    });
  });

  it("Undo is a conflict line when the item changed since our write", async () => {
    let reads = 0;
    const { writer, patches } = setup({
      capacity: () => pbi,
      // The first read is before our write; the fake's fresh read answers revision 5, not the 101 we left.
      fields: () => ({ "System.AssignedTo": reads++ === 0 ? ann : { uniqueName: "bo@x" } }),
    });
    await writer.assignDrop([1], "bo@x", TO);
    await writer.confirm();
    await writer.undo("g1");
    expect(patches).toHaveLength(1);
    expect(writer.changes()[0]?.error).toContain("changed by someone else");
  });

  it("refuses outside PBI estimates, a sprint of another team, and nothing to change", async () => {
    const off = setup({ capacity: () => ({ mode: "taskHours" }) });
    await off.writer.assignDrop([1], "bo@x");
    const none = setup({ capacity: () => pbi });
    await none.writer.assignDrop([1]);
    await none.writer.assignDrop([1], undefined, "P\\R\\Elsewhere");
    await none.writer.assignDrop([2], "bo@x"); // a Feature
    await none.writer.assignDrop([99], "bo@x");
    expect(off.posted.filter((m) => m.type === "error")).toHaveLength(1);
    expect(none.posted.filter((m) => m.type === "error")).toHaveLength(4);
    expect(none.posted.some((m) => m.type === "moveDialog")).toBe(false);
    const same = setup({
      capacity: () => pbi,
      fields: () => ({ "System.AssignedTo": { uniqueName: "bo@x" } }),
    });
    await same.writer.assignDrop([1], "bo@x");
    expect(same.posted.at(-1)).toMatchObject({ type: "error" });
    expect(same.patches).toEqual([]);
  });
});

describe("PlannerWriter writeEstimate (035/FR-016)", () => {
  it("writes test /rev and add of the estimate field; Undo puts the old number back", async () => {
    const { writer, patches } = setup({
      capacity: () => pbi,
      fields: () => ({ "F.Effort": 3 }),
    });
    await writer.writeEstimate(1, 8);
    expect(patches[0]?.body).toEqual([
      { op: "test", path: "/rev", value: 5 },
      { op: "add", path: "/fields/F.Effort", value: 8 },
    ]);
    expect(writer.changes()[0]?.lines[0]).toMatchObject({
      field: "F.Effort",
      estimate: { from: 3, to: 8 },
    });
    await writer.undo("g1");
    expect(patches[1]?.body).toEqual([
      { op: "test", path: "/rev", value: 101 },
      { op: "add", path: "/fields/F.Effort", value: 3 },
    ]);
  });

  it("an empty value removes the field; no field or a Feature is refused", async () => {
    const { writer, patches } = setup({ capacity: () => pbi, fields: () => ({ "F.Effort": 3 }) });
    await writer.writeEstimate(1, null);
    expect(patches[0]?.body).toEqual([
      { op: "test", path: "/rev", value: 5 },
      { op: "remove", path: "/fields/F.Effort" },
    ]);
    const bad = setup({ capacity: () => ({ mode: "pbiEstimates" }) });
    await bad.writer.writeEstimate(1, 2);
    await bad.writer.writeEstimate(2, 2);
    expect(bad.posted.filter((m) => m.type === "error")).toHaveLength(2);
    expect(bad.patches).toEqual([]);
  });
});

describe("PlannerWriter and sprint creation (040)", () => {
  it("lends the busy flag once", async () => {
    const { writer, posted, patches } = setup();
    const release = writer.hold();
    expect(writer.busy).toBe(true);
    expect(writer.hold()).toBeUndefined();
    await writer.drop(1, "A", 12);
    expect(posted.at(-1)).toMatchObject({ type: "error" });
    expect(patches).toEqual([]);
    release?.();
    expect(writer.busy).toBe(false);
  });

  it("records under the given release", async () => {
    const { writer, store } = setup();
    const line = { id: 0, field: "Sprint", old: "", new: "x", rev: 0 };
    await writer.record({ id: "s", at: 1_000, title: "t", lines: [line], state: "applied" }, "k");
    expect(Object.keys(store.get(CHANGES_KEY) as object)).toEqual(["k"]);
  });

  it("sends the undo of a sprint group to the creator", async () => {
    const sprints = {
      openForMove: vi.fn(async () => undefined),
      owns: vi.fn((id: string) => id === "s"),
      undo: vi.fn(async () => undefined),
    };
    const { writer, posted } = setup({ sprints });
    await writer.undo("s");
    expect(sprints.undo).toHaveBeenCalledWith("s");
    expect(posted).toEqual([]);
  });
});

describe("PlannerWriter drops into projected sprints (040/FR-015, FR-016)", () => {
  const path = (n: number): string => `P\\R\\Sprint ${String(n)}`;
  const real = (n: number, start: number, end: number) => ({
    start,
    end,
    label: `Sprint ${String(n)}`,
    members: [sprint(`Sprint ${String(n)}`, path(n), start, end)],
  });
  const soon = (n: number, start: number) => ({
    start,
    end: start + 9,
    label: `Sprint ${String(n)}`,
    members: [],
    projected: true,
  });
  const planOf = (...sprints: unknown[]): LoadedPlan => {
    const items = [1, 5].map((id) => ({
      id,
      outside: false,
      level: "requirement",
      parentId: 20,
      team: "A",
      type: "Req",
      state: "New",
      iterationPath: path(1),
    }));
    return {
      ...withFeature,
      cadences: [{ key: "k", teams: ["A"], sprints }],
      snapshot: {
        items: [
          { id: 1, level: "requirement", lane: "A", iterationPath: path(1) },
          { id: 5, level: "requirement", lane: "A", iterationPath: path(3) },
          { id: 20, level: "card", lane: "A", title: "Feat", iterationPath: "" },
        ],
      },
      model: { items: [{ id: 20, outside: false, level: "card" }, ...items] },
    } as unknown as LoadedPlan;
  };
  // Sprint 2 (days 10..19) and Sprint 4 (30..39) are not created; 1 and 3 are.
  const before = planOf(real(1, 0, 9), soon(2, 10), real(3, 20, 29), soon(4, 30));
  // Sprint 2 was created with other dates than the projected ones.
  const after = planOf(real(1, 0, 9), real(2, 12, 17), real(3, 20, 29), soon(4, 30));
  const made = (n: number, start: number): MadeSprint => ({
    team: "A",
    start,
    path: path(n),
    name: `Sprint ${String(n)}`,
  });
  const fields = (id: number) => ({
    "System.WorkItemType": "Req",
    "System.State": "New",
    "System.IterationPath": path(id === 5 ? 3 : 1),
  });
  const run = (over: Parameters<typeof setup>[0] = {}) => {
    const asked: WaitingMove[] = [];
    const opts: NonNullable<Parameters<typeof setup>[0]> = {
      plan: before,
      fields,
      sprints: {
        openForMove: async (move) => void asked.push(move),
        owns: () => false,
        undo: async () => undefined,
      },
      ...over,
    };
    const t = setup(opts);
    const errors = (): string[] => t.posted.flatMap((m) => (m.type === "error" ? [m.message] : []));
    /** The creation and the reload, then the replay. */
    const goOn = async (
      sprints: MadeSprint[],
      reloaded: LoadedPlan = after,
      dropped = false,
    ): Promise<void> => {
      opts.plan = reloaded;
      await asked[0]?.go(sprints, () => dropped);
    };
    return { ...t, asked, errors, goOn };
  };
  const written = (patches: Patch[]): unknown[] =>
    patches.map((p) => [
      p.id,
      (p.body as { path: string; value: unknown }[]).find(
        (o) => o.path === "/fields/System.IterationPath",
      )?.value,
    ]);

  it("one item: asks for the sprint, then moves to the one created, whatever its dates", async () => {
    const t = run();
    await t.writer.drop(1, "A", 12);
    expect(t.asked[0]?.needs).toEqual({ cadence: "k", starts: [10] });
    expect(t.asked[0]?.lands).toEqual([{ team: "A", start: 10 }]);
    expect(t.writer.busy).toBe(false);
    expect(types(t.posted)).toEqual([]);
    // Far from where it was projected.
    await t.goOn([made(2, 10)], planOf(real(1, 0, 9), real(3, 20, 29), real(2, 50, 59)));
    expect(written(t.patches)).toEqual([[1, path(2)]]);
    expect(t.posted.at(-1)).toMatchObject({ type: "moved", id: 1, sprint: "Sprint 2" });
    expect(t.asked).toHaveLength(1);
  });

  it("a Feature shift: the sprints it lands in, then its own dialog; cancel there writes nothing", async () => {
    const t = run();
    await t.writer.dropFeature(20, "A", 3, 12);
    expect(t.asked[0]?.needs).toEqual({ cadence: "k", starts: [10, 30] });
    await t.goOn(
      [made(2, 10), made(4, 30)],
      planOf(real(1, 0, 9), real(2, 12, 17), real(3, 20, 29), real(4, 30, 39)),
    );
    expect(t.posted.at(-1)).toMatchObject({ type: "moveDialog", dialog: { itemId: 20 } });
    expect(t.patches).toEqual([]);
    t.writer.cancel();
    await t.writer.confirm();
    expect(t.patches).toEqual([]);

    const again = run();
    await again.writer.dropFeature(20, "A", 3, 12);
    await again.goOn(
      [made(2, 10), made(4, 30)],
      planOf(real(1, 0, 9), real(2, 12, 17), real(3, 20, 29), real(4, 30, 39)),
    );
    await again.writer.confirm();
    expect(written(again.patches)).toEqual([
      [1, path(2)],
      [5, path(4)],
    ]);
    expect(again.writer.changes()).toHaveLength(1);
  });

  it("several cards: asks once, then the dialog with the created sprint", async () => {
    const t = run({ fields: (id) => ({ ...fields(id), "System.IterationPath": path(1) }) });
    await t.writer.dropSeveral([1, 5], 12);
    expect(t.asked[0]?.lands).toEqual([
      { team: "A", start: 10 },
      { team: "A", start: 10 },
    ]);
    await t.goOn([made(2, 10)]);
    expect(t.posted.at(-1)).toMatchObject({ type: "moveDialog" });
    await t.writer.confirm();
    expect(written(t.patches)).toEqual([
      [1, path(2)],
      [5, path(2)],
    ]);
  });

  it("every other reason refuses before the sprint dialog", async () => {
    const t = run({ unreadable: [1] });
    await t.writer.drop(1, "A", 12);
    await t.writer.dropFeature(20, "A", 3, 12);
    await t.writer.dropSeveral([1, 5], 12);
    expect(t.errors()).toHaveLength(3);
    expect(t.asked).toEqual([]);
  });

  it("a lock during the reads opens nothing", async () => {
    const t = run();
    for (const drop of [
      () => t.writer.drop(1, "A", 12),
      () => t.writer.dropFeature(20, "A", 3, 12),
      () => t.writer.dropSeveral([1], 12),
    ]) {
      const running = drop();
      t.writer.cancel();
      await running;
    }
    expect(t.asked).toEqual([]);
    expect(t.errors()).toEqual([]);
  });

  it("drops the move when the plan has not the sprint, is another release, or locked", async () => {
    const other = { ...after, release: { kind: "node", path: "P\\Other" } } as LoadedPlan;
    const cases: [LoadedPlan, boolean, string][] = [
      [before, false, "the new sprints are not on the plan."],
      [other, false, "another release or project is on screen."],
      [after, true, "the plan was locked."],
    ];
    for (const [reloaded, dropped, why] of cases) {
      const t = run();
      await t.writer.drop(1, "A", 12);
      await t.goOn([made(2, 10)], reloaded, dropped);
      expect(t.errors()).toEqual([`The move was not made: ${why}`]);
      expect(t.patches).toEqual([]);
    }
  });

  it("never asks a second time: a move that now needs another sprint is dropped", async () => {
    let moved = false;
    // Item 5 has started: only item 1 moves, to Sprint 2; then it is in Sprint 3 and would land in Sprint 4.
    const t = run({
      fields: (id) => ({
        ...fields(id),
        ...(id === 5 ? { "System.State": "Doing" } : {}),
        ...(moved && id === 1 ? { "System.IterationPath": path(3) } : {}),
      }),
    });
    await t.writer.dropFeature(20, "A", 3, 12);
    moved = true;
    await t.goOn([made(2, 10)]);
    expect(t.errors()).toEqual([
      "The move was not made: it now needs other sprints that are not created yet.",
    ]);
    expect(t.asked).toHaveLength(1);
  });
});

describe("PlannerWriter plans and writePlan (043)", () => {
  const planned = <T extends object>(p: T | { refusal: string }): T => {
    if ("refusal" in p) throw new Error(p.refusal);
    return p;
  };

  it("planDrop: plans with its lines and asks or writes nothing", async () => {
    const t = setup();
    const p = planned(await t.writer.planDrop(1, "A", 10));
    expect(p.plan.steps.map((s) => s.request.id)).toEqual([1]);
    expect(p.plan.dialog?.lines[0]).toMatchObject({ label: "#1" });
    expect(t.patches).toEqual([]);
    expect(t.posted).toEqual([]);
    expect(t.writer.busy).toBe(false);
    expect(await t.writer.planDrop(1, "B", 10)).toHaveProperty("refusal");
  });

  it("planAssignDrop and planOnFeature: a plan or a refusal, never a write", async () => {
    const t = setup({ capacity: () => pbi });
    const assign = planned(await t.writer.planAssignDrop([1], "ann@x"));
    expect(assign.plan.steps.map((s) => s.request.id)).toEqual([1]);
    expect(await t.writer.planAssignDrop([2], "ann@x")).toHaveProperty("refusal");
    expect(await t.writer.planOnFeature([1], 99, "A")).toHaveProperty("refusal");
    expect(t.patches).toEqual([]);
    expect(t.posted).toEqual([]);
  });

  it("planOnFeature: plans the re-parent", async () => {
    const t = setup({ plan: parentPlan, parent: 20, fields: feats });
    const plan = await t.writer.planOnFeature([1], 30, "A");
    expect(planned(plan).plan.steps.length).toBeGreaterThan(0);
    expect(t.patches).toEqual([]);
  });

  it("writePlan: exactly the planned steps, under the title given", async () => {
    const t = setup({ children: [2] });
    const p = planned(await t.writer.planDrop(1, "A", 10));
    const outcome = await t.writer.writePlan(p, writeSignature(p.plan), "Suggestion: moved #1");
    expect(outcome).toEqual({ status: "written", group: "g1" });
    expect(t.patches.map((x) => x.id)).toEqual(p.plan.steps.map((s) => s.request.id));
    expect(t.writer.groupById("g1")?.title).toBe("Suggestion: moved #1");
    expect(t.writer.busy).toBe(false);
  });

  it("writePlan: nothing written for another signature or while busy", async () => {
    const t = setup();
    const p = planned(await t.writer.planDrop(1, "A", 10));
    expect(await t.writer.writePlan(p, "other")).toEqual({ status: "changed" });
    const release = t.writer.hold();
    expect(await t.writer.writePlan(p, writeSignature(p.plan))).toMatchObject({
      status: "refused",
    });
    release?.();
    expect(t.patches).toEqual([]);
  });

  it("writePlan: a refused step fails", async () => {
    const t = setup({ patch: () => 412 });
    const p = planned(await t.writer.planDrop(1, "A", 10));
    expect(await t.writer.writePlan(p, writeSignature(p.plan))).toEqual({ status: "failed" });
    expect(types(t.posted)).toContain("error");
  });
});
