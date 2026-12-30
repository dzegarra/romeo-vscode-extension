import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeGateway, sentBody, type Scripted } from "../../test/support/fakeGateway";
import { processModelOf } from "../../test/support/processFixtures";
import { parseDay } from "../core/planner/dates";
import type { PlannerLevels } from "../core/planner/levels";
import { planRelease, type ReleaseChoices } from "../core/planner/releaseMove";
import {
  releaseFixture,
  releaseShown,
  releaseTeams,
  releaseTree,
  RELEASE_PATH,
  TARGET_PATH,
  type ReleaseProcess,
} from "../core/planner/releaseFixture";
import type { IterationNode } from "../core/planner/release";
import type {
  ChangeGroup,
  PlannerHostMessage,
  ReleaseDialogData,
} from "../webview/plannerProtocol";
import type { Connection } from "./connectionStore";
import { resetRegistry } from "./data/dataLayer";
import type { LoadedPlan } from "./plannerStore";
import { CHANGES_KEY, PlannerWriter } from "./plannerWriter";
import { ReleaseMover, type ReleaseMode } from "./releaseMover";

const PROCESSES: ReleaseProcess[] = ["basic", "agile", "scrum", "cmmi"];
const REVERSE = "System.LinkTypes.Hierarchy-Reverse";
const FORWARD = "System.LinkTypes.Hierarchy-Forward";
const RELATED = "System.LinkTypes.Related";
const urlOf = (id: number) => `https://dev.azure.com/org/_apis/wit/workItems/${id}`;
const idOf = (url: string) => Number(url.split("/").at(-1));
const d = (iso: string): number => parseDay(iso)!;

interface Item {
  rev: number;
  fields: Record<string, unknown>;
  related: number[];
}

interface Op {
  op: string;
  path: string;
  value?: unknown;
}

interface Raw {
  name: string;
  path: string;
  attributes: Record<string, string>;
  children: Raw[];
}

const rawNode = (n: IterationNode): Raw => ({
  name: n.name,
  path: `\\Shop\\Iteration${n.path.slice("Shop".length)}`,
  attributes:
    n.start === undefined
      ? {}
      : {
          startDate: new Date(n.start * 86_400_000).toISOString(),
          finishDate: new Date(n.end! * 86_400_000).toISOString(),
        },
  children: n.children.map(rawNode),
});

/** A small Azure DevOps with the family of a process and the items of the target. */
function server(slug: ReleaseProcess) {
  const fixture = releaseFixture(slug);
  const items = new Map<number, Item>();
  for (const w of fixture.items) {
    items.set(w.id, {
      rev: 1,
      fields: { ...w.fields, "System.Tags": "web; pay" },
      related: (w.relations ?? []).map((r) => idOf(r.url)),
    });
  }
  for (const c of fixture.candidates) {
    items.set(c.id, {
      rev: 1,
      fields: {
        "System.WorkItemType": c.type,
        "System.Title": c.title,
        "System.State": fixture.items.find((w) => w.id === 110)!.fields["System.State"],
        "System.IterationPath": TARGET_PATH,
        "System.AreaPath": c.teamValue,
      },
      related: [],
    });
  }
  const state = {
    items,
    hidden: new Set<number>(),
    writes: [] as { method: string; path: string; ops: Op[] }[],
    queries: [] as string[],
    fail: (_method: string, _id: number): Scripted | undefined => undefined,
    onWrite: () => {},
    next: 2000,
  };
  const relationsOf = (id: number) => {
    const item = items.get(id)!;
    const parent = item.fields["System.Parent"];
    return [
      ...(typeof parent === "number" ? [{ rel: REVERSE, url: urlOf(parent) }] : []),
      ...[...items]
        .filter(([, kid]) => kid.fields["System.Parent"] === id)
        .map(([kid]) => ({ rel: FORWARD, url: urlOf(kid) })),
      ...item.related.map((r) => ({ rel: RELATED, url: urlOf(r) })),
    ];
  };
  const answer = (id: number, relations: boolean) => ({
    id,
    rev: items.get(id)!.rev,
    fields: { ...items.get(id)!.fields },
    ...(relations ? { relations: relationsOf(id) } : {}),
    url: urlOf(id),
  });
  const { gateway, calls } = makeGateway((url, init) => {
    const path = decodeURIComponent(url.pathname);
    const method = init.method ?? "GET";
    if (path.includes("/classificationnodes/")) {
      return {
        body: {
          name: "Shop",
          path: "\\Shop\\Iteration",
          attributes: {},
          children: releaseTree[0]!.children.map(rawNode),
        },
      };
    }
    if (path.endsWith("/workitemsbatch")) {
      const asked = sentBody<{ ids: number[]; $expand?: string }>(init);
      return {
        body: {
          value: asked.ids
            .filter((id) => items.has(id) && !state.hidden.has(id))
            .map((id) => answer(id, asked.$expand === "relations")),
        },
      };
    }
    if (path.endsWith("/wiql")) {
      const query = sentBody<{ query: string }>(init).query;
      state.queries.push(query);
      const found = [...items].filter(
        ([, i]) =>
          String(i.fields["System.IterationPath"]).startsWith(TARGET_PATH) &&
          query.includes(`'${String(i.fields["System.WorkItemType"])}'`),
      );
      return { body: { asOf: "x", workItems: found.map(([id]) => ({ id })) } };
    }
    if (path.endsWith("/fields")) {
      return {
        body: {
          value: [
            { referenceName: "System.State", alwaysRequired: true },
            { referenceName: "My.Priority", alwaysRequired: true },
            { referenceName: "My.Other", alwaysRequired: false },
          ],
        },
      };
    }
    const ops = sentBody<Op[]>(init);
    const id = method === "POST" ? state.next : Number(path.split("/").at(-1));
    const failed = state.fail(method, id);
    if (failed) return failed;
    state.writes.push({ method, path, ops });
    if (method === "POST") {
      state.next++;
      items.set(id, { rev: 0, fields: { "System.WorkItemType": path.split("$")[1] }, related: [] });
    }
    const item = items.get(id)!;
    const test = ops.find((o) => o.op === "test");
    if (test && test.value !== item.rev)
      return {
        status: 412,
        body: { message: "stale", typeKey: "TestPatchOperationFailedException" },
      };
    let changed = method === "POST";
    for (const o of ops) {
      if (o.path.startsWith("/fields/")) {
        const name = o.path.slice("/fields/".length);
        if (o.op === "remove") delete item.fields[name];
        else item.fields[name] = o.value;
        changed = true;
      } else if (o.op === "remove") {
        const gone = relationsOf(id)[Number(o.path.split("/").at(-1))]!;
        if (gone.rel === REVERSE) delete item.fields["System.Parent"];
      } else if (o.op === "add" && o.path === "/relations/-") {
        const link = o.value as { rel: string; url: string };
        if (link.rel === REVERSE) item.fields["System.Parent"] = idOf(link.url);
        else item.related.push(idOf(link.url));
      }
    }
    // A link-only write keeps the revision (API-WI-25).
    if (changed) item.rev++;
    state.onWrite();
    return { body: answer(id, true) };
  });
  return Object.assign(state, { gateway, calls, fixture });
}

function levelsOf(slug: ReleaseProcess): PlannerLevels {
  const { family } = releaseFixture(slug);
  const types = (...levels: string[]) => [
    ...new Set(family.filter((i) => levels.includes(i.level)).map((i) => i.type)),
  ];
  const level = (id: string, names: string[]) => ({ id, name: `${names[0]}s`, types: names });
  const group = types("group");
  return {
    requirement: level("r", types("requirement", "bug")),
    card: level("c", types("card")),
    group: group.length > 0 ? level("g", group) : undefined,
    task: level("t", types("task")),
    portfolio: [],
    cardChoices: [],
    groupChoices: () => [],
  };
}

const connection = { org: "org", project: "Shop", projectId: "p" } as Connection;

function setup(slug: ReleaseProcess, withDates = false) {
  const s = server(slug);
  const loaded = {
    release: releaseShown,
    levels: levelsOf(slug),
    owners: releaseTeams.map(({ name, field, areas }) => ({ name, field, areas })),
    sprints: [],
    model: {
      items: releaseFixture(slug).family.map((i) => ({
        id: i.id,
        level: i.level,
        title: i.title,
        open: false,
        predecessorIds: [],
      })),
    },
    dateFields: withDates ? { start: "My.Start", target: "My.Target" } : {},
    typeFieldTypes: new Map(
      releaseFixture(slug).family.map((i) => [
        i.type,
        new Map([
          ["My.Start", "dateTime"],
          ["My.Target", "dateTime"],
        ]),
      ]),
    ),
  } as unknown as LoadedPlan;
  if (withDates) loaded.model.range = { start: d("2026-01-05"), end: d("2026-02-01") };
  const posted: PlannerHostMessage[] = [];
  const stored = new Map<string, unknown>();
  const reload = vi.fn(async () => undefined);
  const process = async () => processModelOf(slug);
  const post = (m: PlannerHostMessage) => void posted.push(structuredClone(m));
  const writer = new PlannerWriter({
    gateway: s.gateway,
    connection: () => connection,
    plan: () => loaded,
    process,
    storage: {
      get: <T>(key: string) => stored.get(key) as T | undefined,
      update: async (key: string, value: unknown) => void stored.set(key, value),
    },
    reload,
    post,
  });
  const mover = new ReleaseMover({
    gateway: s.gateway,
    connection: () => connection,
    plan: () => loaded,
    process,
    writer,
    ...(withDates
      ? {
          dates: {
            gateway: s.gateway,
            childrenRead: () => true,
            readMissing: async (ids: readonly number[]) =>
              new Map(
                ids.map((id) => [
                  id,
                  s.fixture.items.filter((w) => w.fields["System.Parent"] === id),
                ]),
              ),
          },
        }
      : {}),
    reload,
    post,
    today: () => d("2026-01-10"),
    newId: () => "g1",
  });
  const of = <T extends PlannerHostMessage["type"]>(type: T) =>
    posted.filter((m): m is Extract<PlannerHostMessage, { type: T }> => m.type === type);
  const dialog = (): ReleaseDialogData =>
    of("releaseDialog")
      .filter((m) => m.dialog)
      .at(-1)!.dialog as ReleaseDialogData;
  const groups = (): ChangeGroup[] =>
    (stored.get(CHANGES_KEY) as Record<string, ChangeGroup[]> | undefined)?.[RELEASE_PATH] ?? [];

  /** Opens, picks the target and gives what the page would confirm. */
  async function ask(root: number, more: Partial<ReleaseChoices> = {}, mode: ReleaseMode = "move") {
    await mover.open(root, mode);
    await mover.target(TARGET_PATH);
    const parts = of("releaseParts").at(-1)!;
    const choices = { target: TARGET_PATH, parts: {}, ...more };
    const plan = planRelease(
      dialog().family,
      {
        ...dialog().targets.find((t) => t.path === TARGET_PATH)!,
        candidates: "candidates" in parts ? parts.candidates : [],
      },
      choices,
    );
    return { plan, confirm: () => mover.confirm(choices, plan.signature) };
  }
  return { s, mover, writer, posted, of, dialog, groups, reload, ask, loaded };
}

beforeEach(() => resetRegistry());

describe("opening (041 FR-002, FR-003)", () => {
  it.each(PROCESSES)("reads the family by level and the targets (%s)", async (slug) => {
    const t = setup(slug);
    await t.mover.open(110, "move");
    const { family, targets, mode } = t.dialog();
    expect(mode).toBe("move");
    expect(family.releaseName).toBe("Release 1");
    expect(family.items.map((i) => i.id).sort((a, b) => a - b)).toEqual(
      slug === "basic" ? [110, 111, 112, 113, 114, 115] : [100, 110, 111, 112, 113, 114, 115],
    );
    expect(family.unreadable).toBeUndefined();
    expect(targets.filter((r) => r.pickable).map((r) => r.path)).toEqual([TARGET_PATH]);
    // Root, PBIs, Tasks and the Epic: one batch each.
    const batches = t.s.calls.filter((c) => c.url.pathname.endsWith("/workitemsbatch"));
    expect(batches).toHaveLength(slug === "basic" ? 3 : 4);
    expect(t.s.writes).toEqual([]);
  });

  it("reads an Epic's Features and their work", async () => {
    const t = setup("scrum");
    await t.mover.open(100, "move");
    expect(t.dialog().family.items.map((i) => i.id)).toEqual(
      expect.arrayContaining([100, 110, 120, 111, 121, 122, 123, 113, 124]),
    );
  });

  it("gives the items that wait for one of the family", async () => {
    const t = setup("agile");
    t.loaded.model.items.push({
      id: 5,
      level: "requirement",
      title: "Pay",
      open: true,
      from: 1,
      to: 2,
      wholeRelease: true,
      predecessorIds: [111],
    } as never);
    await t.mover.open(110, "move");
    expect(t.dialog().family.waiting).toEqual([{ id: 5, title: "Pay", predecessorIds: [111] }]);
  });

  it("says which child cannot be read, and writes nothing", async () => {
    const t = setup("agile");
    t.s.hidden.add(112);
    const asked = await t.ask(110);
    expect(t.dialog().family.unreadable).toEqual([112]);
    expect(asked.plan.blocked).toBe("unreadable");
    await asked.confirm();
    expect(t.of("releaseDialog").at(-1)?.dialog?.changed).toBe(true);
    expect(t.s.writes).toEqual([]);
    expect(t.writer.busy).toBe(false);
  });

  it("reads the dialog again on Try again", async () => {
    const t = setup("agile");
    t.s.hidden.add(112);
    await t.mover.open(110, "move");
    t.s.hidden.delete(112);
    await t.mover.retry();
    expect(t.dialog().family.unreadable).toBeUndefined();
  });

  it("refuses an item the menu cannot be used on, and while another write runs", async () => {
    const t = setup("agile");
    await t.mover.open(111, "move");
    await t.mover.open(100, "split");
    const done = t.writer.hold()!;
    await t.mover.open(110, "move");
    done();
    expect(t.of("error").map((m) => m.message)).toEqual([
      "That item is not on the board.",
      "That item is not on the board.",
      "Wait for the current move to finish.",
    ]);
    expect(t.s.calls).toEqual([]);
  });
});

describe("picking a target (FR-007, FR-008)", () => {
  it.each(PROCESSES)("asks one query for the types of the parts (%s)", async (slug) => {
    const t = setup(slug);
    await t.mover.open(110, "move");
    await t.mover.target(TARGET_PATH);
    expect(t.s.queries).toHaveLength(1);
    expect(t.s.queries[0]).toContain(`[System.IterationPath] UNDER '${TARGET_PATH}'`);
    const parts = t.of("releaseParts").at(-1)!;
    expect("candidates" in parts && parts.candidates.map((c) => c.id)).toEqual(
      slug === "basic" ? [910] : [900, 910],
    );
  });

  it("answers an error for an iteration that cannot be picked", async () => {
    const t = setup("agile");
    await t.mover.open(110, "move");
    await t.mover.target(RELEASE_PATH);
    expect(t.of("releaseParts").at(-1)).toMatchObject({ error: expect.any(String) });
  });
});

describe("confirming (FR-009, FR-012, FR-014)", () => {
  it.each(PROCESSES)("creates the copy, then moves under it (%s)", async (slug) => {
    const t = setup(slug);
    const asked = await t.ask(120);
    await asked.confirm();
    expect(t.of("error")).toEqual([]);
    const [create, ...patches] = t.s.writes;
    const original = t.s.items.get(120)!;
    expect(create!.method).toBe("POST");
    const added = Object.fromEntries(
      create!.ops
        .filter((o) => o.path.startsWith("/fields/"))
        .map((o) => [o.path.slice(8), o.value]),
    );
    expect(added).toEqual({
      "System.Title": "Vouchers",
      "System.IterationPath": TARGET_PATH,
      "System.AreaPath": "Shop\\Web",
      "System.Tags": "web; pay",
      "System.Description": "<p>Split from #120</p>",
    });
    const links = create!.ops.filter((o) => o.path === "/relations/-").map((o) => o.value);
    expect(links).toEqual([
      ...(slug === "basic" ? [] : [{ rel: REVERSE, url: urlOf(900) }]),
      { rel: RELATED, url: urlOf(120) },
    ]);
    // Iteration and parent in one patch with the revision test; the Task follows.
    expect(patches[0]!.path).toContain("/workitems/122");
    expect(patches[0]!.ops).toEqual([
      { op: "test", path: "/rev", value: 1 },
      { op: "add", path: "/fields/System.IterationPath", value: TARGET_PATH },
      { op: "remove", path: "/relations/0" },
      { op: "add", path: "/relations/-", value: { rel: REVERSE, url: urlOf(2000) } },
    ]);
    expect(patches[1]!.ops).toEqual([
      { op: "test", path: "/rev", value: 1 },
      { op: "add", path: "/fields/System.IterationPath", value: TARGET_PATH },
    ]);
    expect(original.rev).toBe(1);
    const [group] = t.groups();
    expect(group).toMatchObject({ title: "Moved Vouchers to Release 2", state: "applied" });
    expect(group!.lines[0]).toMatchObject({
      id: 2000,
      created: { type: original.fields["System.WorkItemType"], from: 120 },
    });
    expect(group!.lines.find((l) => l.relation)?.relation).toEqual({
      rel: REVERSE,
      oldParent: 120,
      newParent: 2000,
    });
    expect(t.of("writeProgress").map((m) => [m.done, m.total, m.what])).toEqual(
      Array.from({ length: asked.plan.steps.length + 1 }, (_, i) => [
        i,
        asked.plan.steps.length,
        "move",
      ]),
    );
    expect(t.of("releaseDialog").at(-1)?.dialog).toBeNull();
    expect(t.of("pending").at(-1)?.ids).toEqual([]);
    expect(t.reload).toHaveBeenCalledOnce();
    expect(t.writer.busy).toBe(false);
  });

  it("copies the fields the type always requires, read once a day", async () => {
    const t = setup("cmmi");
    t.s.items.get(120)!.fields["My.Priority"] = 2;
    t.s.items.get(120)!.fields["My.Other"] = "x";
    await (await t.ask(120)).confirm();
    const create = t.s.writes[0]!;
    expect(create.ops).toContainEqual({ op: "add", path: "/fields/My.Priority", value: 2 });
    expect(create.ops.map((o) => o.path)).not.toContain("/fields/My.Other");
    await (await t.ask(100)).confirm();
    const reads = t.s.calls.filter((c) => c.url.pathname.endsWith("/fields"));
    expect(reads).toHaveLength(1);
  });

  it.each(PROCESSES)("moves only what is ticked on a split (%s)", async (slug) => {
    const t = setup(slug);
    const asked = await t.ask(120, { ticked: [122] }, "split");
    await asked.confirm();
    expect(t.groups()[0]?.title).toBe("Split Vouchers into Release 2");
    expect(t.of("writeProgress").at(-1)).toMatchObject({ done: 3, total: 3, what: "split" });
    expect(t.s.items.get(123)?.fields["System.IterationPath"] ?? "").not.toBe(TARGET_PATH);
  });

  it.each(PROCESSES)("clears the mover's dates in the same patch (%s)", async (slug) => {
    const t = setup(slug, true);
    const stored = "2026-01-05T00:00:00Z";
    t.s.items.get(110)!.fields["My.Start"] = stored;
    await (await t.ask(110)).confirm();
    expect(t.of("error")).toEqual([]);
    const patch = t.s.writes.find((w) => w.path.endsWith("/workitems/110"))!;
    expect(patch.ops).toContainEqual({ op: "remove", path: "/fields/My.Start" });
    expect(patch.ops.map((o) => o.path)).not.toContain("/fields/My.Target");
    expect(patch.ops).toContainEqual({
      op: "add",
      path: "/fields/System.IterationPath",
      value: TARGET_PATH,
    });
    expect(t.groups()[0]?.lines).toContainEqual(
      expect.objectContaining({ id: 110, field: "My.Start", old: stored, new: "" }),
    );
  });

  it("writes nothing when the fresh plan differs", async () => {
    const t = setup("scrum");
    const asked = await t.ask(110);
    // Someone started a PBI meanwhile.
    t.s.items.get(112)!.fields["System.State"] = "Committed";
    await asked.confirm();
    expect(t.s.writes).toEqual([]);
    expect(t.dialog().changed).toBe(true);
    expect(t.dialog().family.items.find((i) => i.id === 112)?.work).toBe("started");
    expect(t.of("releaseParts").at(-1)).toMatchObject({ target: TARGET_PATH });
    expect(t.groups()).toEqual([]);
    expect(t.writer.busy).toBe(false);
  });

  it("stops at the first failure and keeps what was written", async () => {
    const t = setup("agile");
    const asked = await t.ask(120);
    t.s.fail = (_method, id) =>
      id === 124 ? { status: 400, body: { message: "No rule allows it." } } : undefined;
    await asked.confirm();
    expect(t.s.writes.map((w) => w.method)).toEqual(["POST", "PATCH"]);
    const [group] = t.groups();
    expect(group?.state).toBe("partly");
    expect(group?.error).toBe(
      "Updating #124 failed: No rule allows it.. 2 of 4 written (see Changes: Undo puts them back).",
    );
    expect(t.of("error").at(-1)?.message).toBe(group?.error);
    expect(t.reload).toHaveBeenCalledOnce();
    expect(t.writer.busy).toBe(false);
  });

  it("says why the copy was refused, and moves nothing", async () => {
    const t = setup("cmmi");
    const asked = await t.ask(120);
    t.s.fail = (method) =>
      method === "POST" ? { status: 400, body: { message: "Triage is required." } } : undefined;
    await asked.confirm();
    expect(t.s.writes).toEqual([]);
    expect(t.of("error").at(-1)?.message).toContain("Triage is required.");
    expect(t.groups()).toEqual([]);
  });

  it("does not write over an item changed during the run", async () => {
    const t = setup("agile");
    const asked = await t.ask(120);
    t.s.onWrite = () => {
      t.s.items.get(122)!.rev = 9;
      t.s.onWrite = () => {};
    };
    await asked.confirm();
    expect(t.s.writes).toHaveLength(1);
    expect(t.groups()[0]?.error).toContain("changed by someone else");
  });

  it("stops between items on Cancel; a lock does not stop it", async () => {
    const t = setup("scrum");
    const asked = await t.ask(110);
    t.s.onWrite = () => t.mover.close();
    await asked.confirm();
    expect(t.s.writes).toHaveLength(asked.plan.steps.length);

    resetRegistry();
    const u = setup("scrum");
    const again = await u.ask(110);
    u.s.onWrite = () => u.mover.cancel();
    await again.confirm();
    expect(u.s.writes).toHaveLength(1);
    expect(u.groups()[0]).toMatchObject({
      state: "partly",
      error: `Cancelled: 1 of ${again.plan.steps.length} written.`,
    });
  });

  it("writes nothing when the dialog closes while it reads", async () => {
    const t = setup("agile");
    const asked = await t.ask(110);
    const running = asked.confirm();
    t.mover.close();
    await running;
    expect(t.s.writes).toEqual([]);
    expect(t.writer.busy).toBe(false);
    await asked.confirm();
    expect(t.of("error").at(-1)?.message).toContain("out of date");
  });
});
