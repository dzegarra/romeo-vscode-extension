// The Parent suggestions on the host (043/FR-006 to FR-008, FR-014): the reads, each edit's writes, one group for
// several lanes, and a plan that changed before Apply.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import type { SuggestionEdit } from "../core/planner/suggestions/types";
import type { ProcessModel } from "../core/process/model";
import type { WorkItem } from "../core/myWork/model";
import type { PlanSnapshot, PlannerHostMessage } from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import { resetRegistry } from "./data/dataLayer";
import type { LoadedPlan, SuggestionFamily } from "./plannerStore";
import { PlannerSuggestions, type SuggestionHooks } from "./plannerSuggestions";
import { PlannerWriter } from "./plannerWriter";

beforeEach(() => resetRegistry());

const states = [
  { name: "New", category: "Proposed" as const },
  { name: "Active", category: "InProgress" as const },
  { name: "Done", category: "Completed" as const },
];
const process: ProcessModel = {
  types: ["Feat", "Req", "Job"].map((name) => ({ name, disabled: false, states })),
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
const FIELD = "Custom.Team";
const HERE = "P\\R\\Sprint 1";
const AWAY = "P\\R2";
const levels = {
  requirement: { types: ["Req"] },
  card: { types: ["Feat"] },
  task: { types: ["Job"], name: "Jobs" },
};
const owners = ["A", "B"].map((name) => ({
  name,
  field: FIELD,
  areas: [{ value: `P\\${name}`, includeChildren: true }],
}));
const sprints = ["A", "B"].map((team) => ({
  team,
  path: HERE,
  name: "Sprint 1",
  start: 0,
  end: 9,
}));

interface Row {
  type: string;
  state?: string;
  iteration: string;
  area: string;
  title?: string;
  parent?: number;
  related?: number[];
}

// #10 is in another release: its children #11 (team A), #12 (team B) and #13 (started) are in this one, and #20 is
// its part here. #31, under #30, is in an area no team owns, with its Task.
const ROWS: Record<number, Row> = {
  10: { type: "Feat", iteration: AWAY, area: "P\\A", title: "Checkout", related: [20] },
  11: { type: "Req", iteration: HERE, area: "P\\A", parent: 10 },
  12: { type: "Req", iteration: HERE, area: "P\\B", parent: 10 },
  13: { type: "Req", state: "Active", iteration: HERE, area: "P\\A", parent: 10 },
  20: { type: "Feat", iteration: "P\\R", area: "P\\A", title: "Checkout" },
  30: { type: "Feat", iteration: "P\\R", area: "P\\A" },
  31: { type: "Req", iteration: HERE, area: "P\\X", parent: 30 },
  40: { type: "Job", iteration: HERE, area: "P\\X", parent: 31 },
  41: { type: "Job", iteration: HERE, area: "P\\A", parent: 11 },
};

function workItem(id: number, rev: number): WorkItem {
  const row = ROWS[id]!;
  const link = (rel: string, to: number) => ({
    rel,
    url: `https://x/_apis/wit/workItems/${String(to)}`,
    attributes: {},
  });
  return {
    id,
    rev,
    url: `https://x/_apis/wit/workItems/${String(id)}`,
    fields: {
      "System.WorkItemType": row.type,
      "System.State": row.state ?? "New",
      "System.Title": row.title ?? `Item ${String(id)}`,
      "System.IterationPath": row.iteration,
      [FIELD]: row.area,
      ...(row.parent === undefined ? {} : { "System.Parent": row.parent }),
    },
    relations: [
      ...(row.parent === undefined ? [] : [link("System.LinkTypes.Hierarchy-Reverse", row.parent)]),
      ...Object.entries(ROWS)
        .filter(([, other]) => other.parent === id)
        .map(([child]) => link("System.LinkTypes.Hierarchy-Forward", Number(child))),
      ...(row.related ?? []).map((to) => link("System.LinkTypes.Related", to)),
    ],
  } as WorkItem;
}

const model = [11, 12, 13, 20, 30, 10].map((id) => {
  const row = ROWS[id]!;
  const team = row.area.slice(2);
  return {
    id,
    level: row.type === "Feat" ? "card" : "requirement",
    type: row.type,
    title: row.title ?? `Item ${String(id)}`,
    state: row.state ?? "New",
    open: true,
    outside: id === 10,
    team,
    lane: team,
    iterationPath: row.iteration,
    ...(row.parent === undefined ? {} : { parentId: row.parent }),
    ...(row.iteration === HERE ? { from: 0, to: 10 } : {}),
    predecessorIds: [],
    successorIds: [],
  };
});
const loaded = {
  release: { kind: "node", path: "P\\R" },
  levels,
  owners,
  snapshot: { items: model },
  model: { items: model, range: { start: 0, end: 9 } },
  dateFields: {},
  typeFieldTypes: new Map(),
  cadences: [
    {
      key: "c",
      teams: ["A", "B"],
      sprints: [{ start: 0, end: 9, label: "Sprint 1", members: sprints }],
    },
  ],
} as unknown as LoadedPlan;

function setup(
  over: { family?: Partial<SuggestionFamily>; hooks?: SuggestionHooks; failId?: number } = {},
) {
  const revs = new Map<number, number>();
  const patches: { id: number; ops: { op: string; path: string; value?: unknown }[] }[] = [];
  let requests = 0;
  const { gateway } = makeGateway((url, init) => {
    requests++;
    if (init.method === "PATCH") {
      const id = Number(url.pathname.split("/").pop());
      if (id === over.failId) return { status: 412, body: { message: "nope", typeKey: "X" } };
      patches.push({ id, ops: JSON.parse(init.body as string) as never });
      return { body: { id, rev: 100, fields: {}, url: "" } };
    }
    const { ids } = JSON.parse(init.body as string) as { ids: number[] };
    return { body: { value: ids.map((id) => workItem(id, revs.get(id) ?? 1)) } };
  });
  const store = new Map<string, unknown>();
  const posted: PlannerHostMessage[] = [];
  let groups = 0;
  const writer = new PlannerWriter({
    gateway,
    connection: () => connection,
    plan: () => loaded,
    process: () => Promise.resolve(process),
    storage: {
      get: <T>(k: string) => store.get(k) as T | undefined,
      update: (k, v) => void store.set(k, v),
    },
    reload: () => Promise.resolve(),
    post: (m) => void posted.push(m),
    now: () => 1_000,
    newId: () => `g${String(++groups)}`,
  });
  const preview = vi.fn(() => ({ items: [] }) as unknown as PlanSnapshot);
  const family: SuggestionFamily = {
    input: {
      process,
      levels: levels as never,
      teams: owners.map((o) => ({ ...o, sprints: sprints.filter((s) => s.team === o.name) })),
      release: loaded.release as never,
      tree: [],
      items: Object.keys(ROWS).map((id) => workItem(Number(id), 1)),
    },
    reading: false,
    failed: false,
    ...over.family,
  };
  const suggestions = new PlannerSuggestions({
    plan: () => loaded,
    capacity: () => undefined,
    capacityLoading: () => false,
    family: () => family,
    writer,
    preview,
    post: (m) => void posted.push(m),
    storage: {
      get: <T>(k: string) => store.get(k) as T | undefined,
      update: (k, v) => void store.set(k, v),
    },
    today: () => 0,
    now: () => 2_000,
    ...(over.hooks ? { hooks: over.hooks } : {}),
  });
  const find = (type: SuggestionEdit["type"]) => {
    for (const card of suggestions.message()?.items ?? []) {
      const option = card.options.findIndex((o) => o.edit.type === type);
      if (option >= 0) return { key: card.key, option };
    }
    throw new Error(`no ${type}`);
  };
  /** Picks the option and answers what its card would list. */
  const select = async (type: SuggestionEdit["type"]) => {
    const { key, option } = find(type);
    await suggestions.select(key, option, 1);
    const answer = posted.filter((m) => m.type === "suggestionPlan").at(-1);
    if (answer?.type !== "suggestionPlan") throw new Error("no answer");
    return { key, option, answer };
  };
  /** The written values of a field, as `[id, value]`. */
  const written = (field: string) =>
    patches.flatMap((p) =>
      p.ops.filter((o) => o.path === `/fields/${field}`).map((o) => [p.id, o.value]),
    );
  return { suggestions, writer, posted, patches, revs, select, written, requests: () => requests };
}

describe("Parent suggestions on the host (043)", () => {
  it("lists them with no request; a read under way says so, a failed one shows no Parent card", () => {
    const t = setup();
    const message = t.suggestions.message();
    expect(message?.items.map((i) => i.kind)).toEqual(["parent", "parent"]);
    expect(message).toMatchObject({ reading: false, unread: [] });
    expect(t.requests()).toBe(0);
    expect(setup({ family: { reading: true } }).suggestions.message()?.reading).toBe(true);
    const failed = setup({ family: { input: undefined, failed: true } }).suggestions.message();
    expect(failed).toMatchObject({ items: [], unread: ["parent"] });
  });

  it("team value: the child and its Task take the parent's, as one Suggestion group", async () => {
    const t = setup();
    const { key, option, answer } = await t.select("teamValue");
    expect(answer.lines.map((l) => l.label)).toEqual(["#31", "1 Jobs"]);
    expect(t.patches).toEqual([]);
    await t.suggestions.apply(key, option, answer.signature ?? "");
    expect(t.written(FIELD)).toEqual([
      [31, "P\\A"],
      [40, "P\\A"],
    ]);
    expect(t.writer.groupById("g1")?.title).toMatch(/^Suggestion: set the team value of #31/);
  });

  it("to the parent's iteration: unstarted ones and their Tasks move, the started one stays in amber", async () => {
    const t = setup();
    const { key, option, answer } = await t.select("toParentIteration");
    expect(answer.lines.find((l) => l.tone === "warn")?.label).toBe("#13");
    await t.suggestions.apply(key, option, answer.signature ?? "");
    expect(t.written("System.IterationPath")).toEqual([
      [11, AWAY],
      [41, AWAY],
      [12, AWAY],
    ]);
  });

  it("a group written in part is not counted as applied (043/FR-016)", async () => {
    const t = setup({ failId: 12 });
    const { key, option, answer } = await t.select("toParentIteration");
    await t.suggestions.apply(key, option, answer.signature ?? "");
    expect(t.patches.length).toBeGreaterThan(0);
    expect(t.writer.groupById("g1")?.state).toBe("partly");
    expect(t.suggestions.message()?.stats.applied).toBe(0);
    expect(t.posted.some((m) => m.type === "suggestionApplied")).toBe(false);
  });

  it("reparent: each lane's items go under the part, in one group", async () => {
    const t = setup();
    const { key, option, answer } = await t.select("reparent");
    await t.suggestions.apply(key, option, answer.signature ?? "");
    const parents = t.patches.filter((p) => p.ops.some((o) => o.path === "/relations/-"));
    expect(parents.map((p) => p.id).sort((a, b) => a - b)).toEqual([11, 12, 13]);
    // Each keeps the team value of its own lane.
    expect(t.written(FIELD).filter(([, value]) => value !== "P\\A" && value !== "P\\B")).toEqual(
      [],
    );
    expect(t.writer.groupById("g1")?.title).toMatch(/^Suggestion: moved 3 items under #20/);
    expect(t.writer.groupById("g2")).toBeUndefined();
  });

  it.each(["teamValue", "toParentIteration", "reparent"] as const)(
    "%s: nothing written when an item changed before Apply",
    async (type) => {
      const t = setup();
      const { key, option, answer } = await t.select(type);
      for (const id of [11, 31]) t.revs.set(id, 2);
      await t.suggestions.apply(key, option, answer.signature ?? "");
      expect(t.patches).toEqual([]);
      expect(t.posted.at(-1)).toMatchObject({ type: "suggestionPlan", changed: true });
    },
  );
});
