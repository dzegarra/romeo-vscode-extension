import { describe, expect, it, vi } from "vitest";
import { makeGateway, sentBody } from "../../test/support/fakeGateway";
import type { ProcessModel } from "../core/process/model";
import type { ChangeGroup, PlannerHostMessage } from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import type { LoadedPlan } from "./plannerStore";
import { CHANGES_KEY, PlannerWriter, type PlannerWriterDeps } from "./plannerWriter";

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

type Patch = { id: number; body: unknown };

function setup(
  opts: {
    children?: number[];
    patch?: (id: number, n: number) => number;
    teamDays?: PlannerWriterDeps["teamDays"];
  } = {},
) {
  const patches: Patch[] = [];
  const children = opts.children ?? [];
  const { gateway } = makeGateway((url, init) => {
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
        value: ids.map((id) => ({
          id,
          rev: id === 1 ? 5 : id * 10,
          fields: {
            "System.WorkItemType": id === 1 ? "Req" : "Job",
            "System.State": id === 1 ? "New" : "Open",
            "System.IterationPath": FROM,
            "System.Title": `t${String(id)}`,
          },
          ...(id === 1 ? { relations: rel } : {}),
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
    plan: () => loaded,
    process: () => Promise.resolve(process),
    ...(opts.teamDays ? { teamDays: opts.teamDays } : {}),
    storage: {
      get: <T>(k: string) => store.get(k) as T | undefined,
      update: (k, v) => void store.set(k, v),
    },
    reload,
    post: (m) => void posted.push(m),
    now: () => 1_000,
    newId: () => "g1",
  });
  return { writer, patches, posted, reload, store };
}
const types = (p: PlannerHostMessage[]) => p.map((m) => m.type);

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
    expect(posted.at(-1)).toEqual({ type: "pending", ids: [] });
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
});
