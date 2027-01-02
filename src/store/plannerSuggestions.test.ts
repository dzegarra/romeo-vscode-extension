import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import type { ProcessModel } from "../core/process/model";
import type { PlanSnapshot, PlannerHostMessage } from "../webview/plannerProtocol";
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

function setup(over: { patchStatus?: number; hooks?: SuggestionHooks } = {}) {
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
          },
          relations: [],
          url: "",
        })),
      },
    };
  });
  const store = new Map<string, unknown>();
  const posted: PlannerHostMessage[] = [];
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
    newId: () => "g1",
  });
  const previewOf = vi.fn(() => preview);
  const suggestions = new PlannerSuggestions({
    plan: () => loaded,
    capacity: () => undefined,
    capacityLoading: () => false,
    writer,
    preview: previewOf,
    post: (m) => void posted.push(m),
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
    const applied = vi.fn();
    const t = setup({ hooks: { applied } });
    const key = t.card().key;
    await t.suggestions.select(key, t.option(), 1);
    await t.suggestions.apply(key, t.option(), t.plans()[0]?.signature ?? "");
    expect(t.patches).toEqual([1]);
    expect(t.writer.groupById("g1")?.title).toBe("Suggestion: moved #1 to Sprint 1");
    expect(t.posted).toContainEqual({ type: "suggestionApplied", key, group: "g1", at: 2_000 });
    expect(applied).toHaveBeenCalledOnce();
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
    const applied = vi.fn();
    const t = setup({ patchStatus: 412, hooks: { applied } });
    const key = t.card().key;
    await t.suggestions.select(key, t.option(), 1);
    await t.suggestions.apply(key, t.option(), t.plans()[0]?.signature ?? "");
    expect(applied).not.toHaveBeenCalled();
    expect(t.plans().at(-1)?.refusal).toBe("Not everything was written: see Changes.");
  });

  it("an unknown suggestion is refused; dismiss and secondary reach only their hooks", async () => {
    const dismiss = vi.fn();
    const secondary = vi.fn();
    const t = setup({ hooks: { dismiss, secondary } });
    await t.suggestions.select("dependency:9>9", 0, 1);
    expect(t.plans()[0]?.refusal).toBe("That suggestion is not in the list any more.");
    t.suggestions.dismiss(t.card().key, "wrong");
    t.suggestions.secondary(t.card().key);
    expect(dismiss).toHaveBeenCalledWith(t.card(), "wrong");
    expect(secondary).not.toHaveBeenCalled();
    expect(t.requests()).toBe(0);
  });
});
