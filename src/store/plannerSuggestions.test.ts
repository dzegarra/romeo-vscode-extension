import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import type { ProcessModel } from "../core/process/model";
import type { CapacityData, PlanSnapshot, PlannerHostMessage } from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import { resetRegistry } from "./data/dataLayer";
import type { LoadedPlan } from "./plannerStore";
import { PlannerSuggestions, type SuggestionHooks } from "./plannerSuggestions";
import { PlannerWriter } from "./plannerWriter";

beforeEach(() => resetRegistry());

const process: ProcessModel = {
  types: [
    {
      name: "Req",
      disabled: false,
      states: [
        { name: "New", category: "Proposed" },
        { name: "Done", category: "Completed" },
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
const ONE = "P\\R\\Sprint 1";
const TWO = "P\\R\\Sprint 2";
const sprint = (name: string, path: string, start: number, end: number) => ({
  team: "A",
  path,
  name,
  start,
  end,
});
const item = (id: number, path: string, links: { pred?: number[]; succ?: number[] }) => ({
  id,
  level: "requirement",
  type: "Req",
  title: `Item ${String(id)}`,
  state: "New",
  tone: "new",
  open: true,
  outside: false,
  team: "A",
  lane: "A",
  iterationPath: path,
  ...(path === ONE ? { from: 0, to: 10 } : { from: 10, to: 20 }),
  predecessorIds: links.pred ?? [],
  successorIds: links.succ ?? [],
});
// #4 (Sprint 1) waits for #1, planned in Sprint 2.
const items = [item(1, TWO, { succ: [4] }), item(4, ONE, { pred: [1] })];
const loaded = {
  release: { kind: "node", path: "P\\R" },
  levels: { requirement: { types: ["Req"] }, task: { types: ["Job"] } },
  snapshot: { items },
  model: { items, range: { start: 0, end: 19 } },
  dateFields: {},
  typeFieldTypes: new Map(),
  cadences: [
    {
      key: "c",
      teams: ["A"],
      sprints: [
        { start: 0, end: 9, label: "Sprint 1", members: [sprint("Sprint 1", ONE, 0, 9)] },
        { start: 10, end: 19, label: "Sprint 2", members: [sprint("Sprint 2", TWO, 10, 19)] },
      ],
    },
  ],
} as unknown as LoadedPlan;
const preview = { items: [] } as unknown as PlanSnapshot;

function setup(
  over: {
    patchStatus?: number;
    hooks?: SuggestionHooks;
    plan?: LoadedPlan;
    capacity?: CapacityData;
    capacityFailed?: boolean;
    /** What `globalState` holds already, as after a reload of the window. */
    stored?: Map<string, unknown>;
  } = {},
) {
  const plan = over.plan ?? loaded;
  const patches: number[] = [];
  const revs = new Map<number, number>();
  let requests = 0;
  const { gateway } = makeGateway((url, init) => {
    requests++;
    if (init.method === "PATCH") {
      const id = Number(url.pathname.split("/").pop());
      if (over.patchStatus)
        return { status: over.patchStatus, body: { message: "nope", typeKey: "X" } };
      patches.push(id);
      return { body: { id, rev: 100, fields: {}, url: "" } };
    }
    const ids = (JSON.parse(init.body as string) as { ids: number[] }).ids;
    return {
      body: {
        value: ids.map((id) => ({
          id,
          rev: revs.get(id) ?? 1,
          fields: {
            "System.WorkItemType": "Req",
            "System.State": "New",
            "System.IterationPath": id === 1 ? TWO : ONE,
            ...(over.capacity ? { "System.AssignedTo": { uniqueName: "a" } } : {}),
          },
          relations: [],
          url: "",
        })),
      },
    };
  });
  const store = over.stored ?? new Map<string, unknown>();
  const posted: PlannerHostMessage[] = [];
  const writer = new PlannerWriter({
    gateway,
    connection: () => connection,
    plan: () => plan,
    process: () => Promise.resolve(process),
    storage: {
      get: <T>(k: string) => store.get(k) as T | undefined,
      update: (k, v) => void store.set(k, v),
    },
    reload: () => Promise.resolve(),
    post: (m) => void posted.push(m),
    now: () => 1_000,
    newId: () => "g1",
  });
  const previewOf = vi.fn(() => preview);
  const suggestions = new PlannerSuggestions({
    plan: () => plan,
    capacity: () => over.capacity,
    capacityLoading: () => false,
    capacityFailed: () => over.capacityFailed === true,
    writer,
    preview: previewOf,
    post: (m) => void posted.push(m),
    storage: {
      get: <T>(k: string) => store.get(k) as T | undefined,
      update: (k, v) => void store.set(k, v),
    },
    today: () => 0,
    now: () => 2_000,
    ...(over.hooks ? { hooks: over.hooks } : {}),
  });
  const plans = () =>
    posted.filter(
      (m): m is Extract<PlannerHostMessage, { type: "suggestionPlan" }> =>
        m.type === "suggestionPlan",
    );
  const card = () => {
    const found = suggestions.message()?.items[0];
    if (!found) throw new Error("no suggestion");
    return found;
  };
  /** The option that moves #1. */
  const option = () => card().options.findIndex((o) => o.edit.type === "move" && o.edit.id === 1);
  return {
    suggestions,
    writer,
    patches,
    revs,
    posted,
    plans,
    card,
    option,
    previewOf,
    store,
    stats: () => suggestions.message()?.stats,
    requests: () => requests,
  };
}

describe("PlannerSuggestions (043)", () => {
  it("lists the late pair with no request (SC-005)", () => {
    const t = setup();
    expect(t.suggestions.message()).toMatchObject({
      type: "suggestions",
      reading: false,
      unread: [],
    });
    expect(t.card().options).toHaveLength(2);
    expect(t.requests()).toBe(0);
  });

  it("select: the exact writes and the preview, nothing written", async () => {
    const t = setup();
    const key = t.card().key;
    await t.suggestions.select(key, t.option(), 7);
    expect(t.plans()[0]).toMatchObject({ key, option: t.option(), seq: 7, preview });
    expect(t.plans()[0]?.lines[0]).toMatchObject({ label: "#1" });
    expect(t.plans()[0]?.signature).toBeTruthy();
    expect(t.previewOf).toHaveBeenCalledWith([t.card().options[t.option()]?.edit]);
    expect(t.patches).toEqual([]);
  });

  it("apply: writes what was listed, as a Suggestion group, and counts it", async () => {
    const t = setup();
    const key = t.card().key;
    await t.suggestions.select(key, t.option(), 1);
    await t.suggestions.apply(key, t.option(), t.plans()[0]?.signature ?? "");
    expect(t.patches).toEqual([1]);
    expect(t.writer.groupById("g1")?.title).toBe("Suggestion: moved #1 to Sprint 1");
    expect(t.posted).toContainEqual({ type: "suggestionApplied", key, group: "g1", at: 2_000 });
    expect(t.stats()?.applied).toBe(1);
    // The list goes out again with the count.
    expect(t.posted.at(-1)).toMatchObject({ type: "suggestions", stats: { applied: 1 } });
    expect(t.writer.busy).toBe(false);
  });

  it("apply after the item changed: nothing written, the new writes with `changed`", async () => {
    const t = setup();
    const key = t.card().key;
    await t.suggestions.select(key, t.option(), 3);
    const first = t.plans()[0]?.signature ?? "";
    t.revs.set(1, 2);
    await t.suggestions.apply(key, t.option(), first);
    expect(t.patches).toEqual([]);
    expect(t.plans()[1]).toMatchObject({ key, option: t.option(), seq: 3, changed: true });
    expect(t.plans()[1]?.signature).not.toBe(first);
  });

  it("apply while another edit runs: refused with no request", async () => {
    const t = setup();
    const key = t.card().key;
    const release = t.writer.hold();
    await t.suggestions.apply(key, 0, "x");
    expect(t.plans()[0]?.refusal).toBe("Wait for the current move to finish.");
    expect(t.requests()).toBe(0);
    release?.();
  });

  it("a refused write is not counted", async () => {
    const t = setup({ patchStatus: 412 });
    const key = t.card().key;
    await t.suggestions.select(key, t.option(), 1);
    await t.suggestions.apply(key, t.option(), t.plans()[0]?.signature ?? "");
    expect(t.stats()?.applied).toBe(0);
    expect(t.plans().at(-1)?.refusal).toBe("Not everything was written: see Changes.");
  });

  it("an unknown suggestion is refused; secondary reaches only its hook", async () => {
    const secondary = vi.fn();
    const t = setup({ hooks: { secondary } });
    await t.suggestions.select("dependency:9>9", 0, 1);
    expect(t.plans()[0]?.refusal).toBe("That suggestion is not in the list any more.");
    await t.suggestions.dismiss("dependency:9>9", "wrong");
    t.suggestions.secondary(t.card().key);
    expect(secondary).not.toHaveBeenCalled();
    expect(t.store.size).toBe(0);
    expect(t.requests()).toBe(0);
  });

  it("dismiss: the card leaves at once with no request, and stays away after a reload", async () => {
    const t = setup();
    await t.suggestions.dismiss(t.card().key, "wrong");
    expect(t.posted.at(-1)).toMatchObject({
      type: "suggestions",
      items: [],
      stats: { applied: 0, notNow: 0, wrong: 1 },
    });
    expect(t.requests()).toBe(0);
    expect(setup({ stored: t.store }).suggestions.message()?.items).toEqual([]);
  });

  it("dismiss is kept per release, and malformed stored data hides nothing", async () => {
    const t = setup();
    await t.suggestions.dismiss(t.card().key, "notNow");
    const other = {
      ...loaded,
      release: { kind: "node", path: "P\\Other" },
    } as unknown as LoadedPlan;
    expect(setup({ stored: t.store, plan: other }).suggestions.message()?.items).toHaveLength(1);
    for (const raw of ["x", { "P\\R": { dismissed: 3, applied: "no" } }]) {
      const stored = new Map<string, unknown>([["romeo-azdo.planner.suggestions", raw]]);
      expect(setup({ stored }).suggestions.message()?.items).toHaveLength(1);
    }
  });
});

// `a` has 10 of 8 in Sprint 1, `b` nothing.
const mine = [5, 6].map((id) => ({
  ...item(id, ONE, {}),
  assignee: { key: "a", name: "Ann" },
}));
const assigned = {
  ...loaded,
  snapshot: { items: mine },
  model: { items: mine, range: { start: 0, end: 19 } },
} as unknown as LoadedPlan;
const capacity: CapacityData = {
  mode: "pbiEstimates",
  conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 },
  availability: ["a", "b"].map((person) => ({
    person,
    team: "A",
    sprint: ONE,
    hours: { X: 64 },
    daysOff: [],
  })),
  loads: [5, 6].map((id) => ({
    team: "A",
    sprint: ONE,
    item: { id, amount: 5, category: "Proposed", assignee: "a" },
  })),
  velocity: [],
  activities: [],
  people: [{ key: "b", name: "Bo", signIn: "b@x" }],
};

describe("capacity suggestions on the host (043/FR-005, FR-013)", () => {
  it("gives an item away: writes, both loads before and after, and the apply", async () => {
    const t = setup({ plan: assigned, capacity });
    const card = t.card();
    const option = card.options.findIndex((o) => o.edit.type === "assign");
    await t.suggestions.select(card.key, option, 1);
    const answer = t.plans()[0];
    expect(answer?.loads?.map((l) => [l.name, l.before.planned, l.after.planned])).toEqual([
      ["Ann", 10, 5],
      ["Bo", 0, 5],
    ]);
    expect(answer?.signature).toBeTruthy();
    await t.suggestions.apply(card.key, option, answer?.signature ?? "");
    expect(t.patches).toHaveLength(1);
    expect(t.writer.groupById("g1")?.title).toMatch(/^Suggestion: gave #/);
  });

  it("says that capacity could not be read, except over an earlier read", () => {
    expect(setup({ capacityFailed: true }).suggestions.message()?.unread).toEqual(["capacity"]);
    expect(
      setup({ capacityFailed: true, plan: assigned, capacity }).suggestions.message()?.unread,
    ).toEqual([]);
    expect(setup().suggestions.message()?.unread).toEqual([]);
  });
});
