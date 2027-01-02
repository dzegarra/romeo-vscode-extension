import type { ProjectCapacity } from "../core/planner/people/settings";
// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end (plan Data)
import { describe, expect, it, vi } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { loadFixture, projectFixture } from "../../test/fixtures";
import type { DiskEntry, DiskMetadata, DiskStore } from "../azdo/diskCache";
import { DiskCache } from "../azdo/diskCache";
import type { WorkItem } from "../core/myWork/model";
import { dayOfDate } from "../core/planner/dates";
import { resetRegistry } from "./data/dataLayer";
import { FilterFieldsStore } from "./filterFieldsStore";
import { ProcessStore } from "./processStore";
import { TeamStore } from "./teamStore";
import {
  OPTIONS_KEY,
  PlannerStore,
  RELEASE_KEY,
  type PlannerDeps,
  type PlannerSettings,
} from "./plannerStore";
import { addEdit, reverseEdit } from "../core/planner/linkEdits";
import type { Connection } from "./connectionStore";

const FX = "../../src/core/planner/fixtures/scrum";
const p = projectFixture("scrum");
const plannerTeams = loadFixture<{ value: { id: string; name: string }[] }>(
  `${FX}/teams.json`,
).value.map((t) => ({ ...t, slug: t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") }));
const items = loadFixture<{ value: WorkItem[] }>(`${FX}/workitems.json`).value;
/** Release 1 as the WIQL would answer: the Team B and C items, and two PBIs of Team A's sprint 3. */
const SCOPE = [46, 47, 211, 215, 218, 353, 354, 355];

const connection: Connection = {
  org: "example-org",
  project: p.name,
  projectId: p.id,
  templateTypeId: p.templateTypeId,
  source: "settings",
  auth: "pat",
};

function memoryDisk() {
  const map = new Map<string, DiskEntry>();
  const store: DiskStore = {
    get: (key) => Promise.resolve(map.get(key)),
    put: (key, data, metadata: DiskMetadata) => {
      map.set(key, { data, metadata });
      return Promise.resolve();
    },
  };
  return { store, map };
}

interface Answers {
  changed: number[];
  links: unknown[];
  /** The ids of the changed ones that the plan query still finds. */
  inPlan: number[];
}

const bodyOf = (init: RequestInit): string => (typeof init.body === "string" ? init.body : "");

function setup(
  over: {
    settings?: Partial<PlannerSettings>;
    wiql?: () => number[];
    capacity?: unknown;
    projectFields?: PlannerDeps["projectFields"];
    /** Iterations answered for a team (by slug) instead of the fixture's. */
    iterations?: Record<string, unknown>;
    /** Fields laid over a fixture item, by id. */
    fields?: Record<number, Record<string, unknown>>;
    /** The types whose field list has the Effort field, and those whose list cannot be read. */
    effortOn?: string[];
    fieldsFail?: string[];
    /** Fields Azure DevOps refuses in a batch (the whole request), and whether the project's fields cannot be read. */
    refused?: string[];
    catalogueFails?: boolean;
    added?: string[];
    /** Ids the fixture does not have are answered as PBIs. */
    anyId?: boolean;
  } = {},
) {
  const capacity = { raw: over.capacity };
  const batches: { ids: number[]; fields?: string[]; $expand?: string }[] = [];
  const wiqls: string[] = [];
  const revs = new Map<number, number>();
  const answers: Answers = { changed: [], links: [], inPlan: [] };
  const kids = new Map<number, number[]>([[271, [211, 215, 28]]]);
  /** Dependency links the link query answers: [predecessor, successor]. */
  const deps: [number, number][] = [];
  const linkQueries: string[] = [];
  const { gateway, calls } = makeGateway((url, init) => {
    const path = decodeURIComponent(url.pathname);
    if (path.endsWith("/_apis/teams")) return { body: loadFixture("_org/myTeams.json") };
    if (path.endsWith(`/_apis/projects/${p.name}/teams`))
      return { body: loadFixture(`${FX}/teams.json`) };
    if (path.includes("/_apis/work/processes/"))
      return { body: loadFixture("scrum/process-workitemtypes.json") };
    if (path.endsWith("/workitemtypecategories"))
      return { body: loadFixture("scrum/workitemtypecategories.json") };
    if (path.endsWith("/classificationnodes/iterations"))
      return { body: loadFixture(`${FX}/iteration-tree.json`) };
    if (path.endsWith("/_apis/wit/wiql")) {
      const body = JSON.parse(bodyOf(init)) as { query: string };
      if (body.query.includes("FROM WorkItemLinks")) {
        linkQueries.push(body.query);
        return {
          body: {
            workItemRelations: deps.flatMap(([from, to]) => [
              {
                rel: null,
                source: null,
                target: { id: from, url: `https://x/_apis/wit/workItems/${from}` },
              },
              {
                rel: "System.LinkTypes.Dependency-Forward",
                source: { id: from },
                target: { id: to, url: `https://x/_apis/wit/workItems/${to}` },
              },
              {
                rel: "System.LinkTypes.Dependency-Reverse",
                source: { id: to },
                target: { id: from, url: `https://x/_apis/wit/workItems/${from}` },
              },
            ]),
          },
        };
      }
      wiqls.push(body.query);
      if (body.query.includes("IN ('Task')") || body.query.includes("IN ('Done')"))
        return { body: { asOf: "x", workItems: [{ id: 9001 }, { id: 9002 }] } };
      const ids = body.query.includes("ChangedDate")
        ? answers.changed
        : body.query.includes("ORDER BY")
          ? (over.wiql?.() ?? SCOPE)
          : answers.inPlan;
      return { body: { asOf: "2026-12-05T10:00:00Z", workItems: ids.map((id) => ({ id })) } };
    }
    if (path.endsWith("/_apis/wit/fields") && over.catalogueFails) return { status: 404, body: {} };
    if (path.endsWith("/_apis/wit/fields"))
      return {
        body: {
          value: [
            { referenceName: "My.Start", name: "Start", type: "dateTime" },
            { referenceName: "My.Target", name: "Target", type: "dateTime" },
            { referenceName: "My.Text", name: "Text", type: "string" },
          ],
        },
      };
    const typeFieldsOf = /\/workitemtypes\/([^/]+)\/fields$/.exec(path)?.[1];
    if (typeFieldsOf && over.fieldsFail?.includes(typeFieldsOf)) return { status: 500, body: {} };
    if (typeFieldsOf)
      return {
        body: {
          count: 2,
          value: [
            { referenceName: "System.Title", name: "Title", alwaysRequired: true },
            ...(typeFieldsOf === "Epic" ? [] : [{ referenceName: "My.Start", name: "Start" }]),
            ...(typeFieldsOf === "Task"
              ? [
                  {
                    referenceName: "Microsoft.VSTS.Common.Activity",
                    allowedValues: ["Design", "Development"],
                  },
                ]
              : []),
            { referenceName: "My.Text", name: "Text" },
            ...(over.effortOn?.includes(typeFieldsOf)
              ? [{ referenceName: "Microsoft.VSTS.Scheduling.Effort", name: "Effort" }]
              : []),
          ],
        },
      };
    if (path.endsWith("/_apis/wit/reporting/workitemlinks"))
      return {
        body: { values: answers.links.map((attributes) => ({ attributes })), isLastBatch: true },
      };
    if (path.endsWith("/_apis/wit/workitemsbatch")) {
      const body = JSON.parse(bodyOf(init)) as {
        ids: number[];
        fields: string[];
        $expand?: string;
      };
      batches.push(body);
      if (body.fields?.some((f) => over.refused?.includes(f))) return { status: 400, body: {} };
      if (body.ids.every((id) => id >= 9000))
        return {
          body: {
            value: body.ids.map((id) => ({
              id,
              rev: 1,
              url: "",
              fields: {
                "System.WorkItemType": "Task",
                "System.State": "To Do",
                "System.IterationPath": `${p.name}\\Release 1\\C Sprint 2`,
                "System.AssignedTo": { id: "u1", uniqueName: "u1@x.test" },
                "Microsoft.VSTS.Scheduling.RemainingWork": 5,
                "Microsoft.VSTS.Common.Activity": "Development",
                "Microsoft.VSTS.Scheduling.Effort": 3,
              },
            })),
          },
        };
      if (body.$expand)
        return {
          body: {
            value: body.ids.map((id) => ({
              id,
              rev: revs.get(id) ?? items.find((i) => i.id === id)?.rev ?? 1,
              fields: items.find((i) => i.id === id)?.fields ?? {},
              url: "",
              relations: (kids.get(id) ?? []).map((k) => ({
                rel: "System.LinkTypes.Hierarchy-Forward",
                url: `https://x/_apis/wit/workItems/${k}`,
              })),
            })),
          },
        };
      return {
        body: {
          value: body.ids.flatMap((id) => {
            const found =
              items.find((i) => i.id === id) ??
              (over.anyId
                ? {
                    id,
                    rev: 1,
                    fields: { "System.WorkItemType": "Product Backlog Item" } as Record<
                      string,
                      unknown
                    >,
                  }
                : undefined);
            if (!found) return [];
            const w = { ...found, fields: { ...found.fields, ...over.fields?.[id] } };
            const fields = Object.fromEntries(
              body.fields.flatMap((f) => (f in w.fields ? [[f, w.fields[f]]] : [])),
            );
            return [{ id, rev: revs.get(id) ?? w.rev, fields, url: "" }];
          }),
        },
      };
    }
    if (path.endsWith("/capacities"))
      return {
        body: {
          teamMembers: [
            {
              teamMember: { id: "u1", displayName: "U1", uniqueName: "u1@x.test" },
              activities: [{ capacityPerDay: 6, name: "Development" }],
              daysOff: [],
            },
          ],
        },
      };
    if (path.endsWith("/teamdaysoff")) return { body: { daysOff: [] } };
    if (path.endsWith("/members"))
      return { body: { value: [{ identity: { id: "u1", displayName: "U1" } }] } };
    const team = plannerTeams.find((t) => path.includes(`/${t.id}/_apis/work/`));
    if (team) {
      const file = path.endsWith("/backlogconfiguration")
        ? "backlogconfiguration"
        : path.endsWith("/teamfieldvalues")
          ? "teamfieldvalues"
          : path.endsWith("/iterations")
            ? "iterations"
            : "teamsettings";
      const replaced = file === "iterations" ? over.iterations?.[team.slug] : undefined;
      return { body: replaced ?? loadFixture(`${FX}/teams/${team.slug}/${file}.json`) };
    }
    throw new Error(`unexpected ${path}`);
  });
  const memory = new Map<string, unknown>([
    [RELEASE_KEY, { kind: "node", path: `${p.name}\\Release 1` }],
  ]);
  const disk = memoryDisk();
  const filterFields = new FilterFieldsStore({
    get: <T>(key: string) => memory.get(key) as T | undefined,
    update: async (key: string, value: unknown) => {
      memory.set(key, value);
    },
  });
  if (over.added) filterFields.add(connection.org, [connection.project], over.added[0]!);
  for (const ref of over.added?.slice(1) ?? [])
    filterFields.add(connection.org, [connection.project], ref);
  const settings: PlannerSettings = {
    teams: ["Team B", "Team C"],
    release: "",
    epicColours: {},
    hideTitlePrefixes: false,
    refreshOnReturn: true,
    filterArrows: "resting",
    dateFields: {},
    ...over.settings,
  };
  const store = new PlannerStore({
    filterFields,
    gateway,
    teams: new TeamStore(gateway),
    process: new ProcessStore(gateway),
    connection: () => connection,
    settings: () => settings,
    capacity: () => capacity.raw,
    ...(over.projectFields ? { projectFields: over.projectFields } : {}),
    followed: () => undefined,
    storage: {
      get: <T>(key: string) => memory.get(key) as T | undefined,
      update: (key, value) => {
        if (value === undefined) memory.delete(key);
        else memory.set(key, value);
      },
    },
    disk: new DiskCache(disk.store),
    // Both clocks on the fixtures' day: the velocity is held until the next sprint starts.
    now: () => Date.parse("2026-12-08T12:00:00Z"),
    today: () => dayOfDate(new Date("2026-12-08")),
  });
  return {
    store,
    filterFields,
    over,
    calls,
    batches,
    wiqls,
    revs,
    memory,
    gateway,
    disk,
    answers,
    settings,
    deps,
    linkQueries,
    capacity,
  };
}

const full = (b: { fields?: string[] }): boolean => b.fields?.includes("System.Title") ?? false;

describe("planner store: load (032 FR-015)", () => {
  it("nothing is read while hidden; showing reads the plan", async () => {
    const t = setup();
    await t.store.load();
    expect(t.calls).toHaveLength(0);
    expect(t.store.state.plan).toBeUndefined();
    t.store.setVisible(true);
    await t.store.load();
    const plan = t.store.state.plan!;
    expect(plan.teams).toEqual(["Team B", "Team C"]);
    expect(plan.release).toEqual({ kind: "node", path: `${p.name}\\Release 1` });
    expect(plan.model.stats.requirements).toBeGreaterThan(0);
    expect(plan.snapshot.items.some((i) => i.lane === "Team C" && i.span)).toBe(true);
    expect(plan.snapshot.cadences.length).toBeGreaterThan(0);
    // Every dated sprint of the planner teams, of any release (041/FR-013).
    expect(plan.sprints).toEqual(t.store.sprintTeams.flatMap((x) => x.sprints));
    expect(t.store.state.unread).toEqual([]);
    expect(t.wiqls).toHaveLength(1);
    expect(t.wiqls[0]).toContain("UNDER 'My Scrum project\\Release 1'");
  });

  it("gives the sprint teams and reads the iteration tree again once forgotten (040)", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const trees = () => t.calls.filter((c) => /classificationnodes/.test(c.url.pathname)).length;
    expect(t.store.sprintTeams.map((x) => x.name)).toEqual(["Team B", "Team C"]);
    expect(t.store.sprintTeams.every((x) => x.id && x.sprints.length > 0)).toBe(true);
    await t.store.load();
    expect(trees()).toBe(1);
    t.store.forgetIterations();
    await t.store.load();
    expect(trees()).toBe(2);
  });

  it("cold: revision read then one full read; parents in batch; logged as releasePlanner", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    // round 0: scope heads + full; round 1: the Features above the PBIs (270 is not readable)
    const heads = t.batches.filter((b) => !full(b));
    const fulls = t.batches.filter(full);
    expect(heads[0]!.ids).toEqual(SCOPE);
    expect(fulls[0]!.ids).toEqual(SCOPE);
    expect(heads.some((b) => b.ids.includes(271) && b.ids.includes(272))).toBe(true);
    const own = t.gateway.log
      .all()
      .filter((r) => /wiql|workitemsbatch|classificationnodes/.test(r.url));
    expect(own.length).toBeGreaterThan(3);
    expect(own.every((r) => r.feature === "releasePlanner")).toBe(true);
  });

  it("reads the links fresh at each load: a dependency added with no new rev shows", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    expect(t.linkQueries.length).toBeGreaterThan(0);
    expect(t.linkQueries[0]).toContain("System.LinkTypes.Dependency-Forward");
    expect(
      t.store.state.plan!.snapshot.items.find((i) => i.id === 354)?.predecessorIds,
    ).toBeUndefined();
    await new Promise((r) => setTimeout(r, 0));
    t.deps.push([353, 354]); // linked in Azure DevOps: no rev changes (API-WI-5)
    await t.store.load();
    const items = t.store.state.plan!.snapshot.items;
    expect(items.find((i) => i.id === 354)?.predecessorIds).toEqual([353]);
  });

  it("warm reload: the metadata is cached and only the changed items are read in full", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    await new Promise((r) => setTimeout(r, 0)); // the disk writes are not awaited
    const before = t.calls.length;
    const linksBefore = t.linkQueries.length;
    t.batches.length = 0;
    t.revs.set(353, 99); // changed in Azure DevOps
    await t.store.load();
    const requests = t.calls.slice(before).map((c) => decodeURIComponent(c.url.pathname));
    expect(requests.filter((r) => r.endsWith("/_apis/work/teamsettings")).length).toBe(0);
    expect(requests.some((r) => r.includes("/_apis/work/"))).toBe(false);
    expect(requests.some((r) => r.includes("classificationnodes"))).toBe(false);
    // The plan query, and the links (read fresh at each round, API-WI-5)
    expect(requests.filter((r) => r.endsWith("/wiql"))).toHaveLength(
      1 + t.linkQueries.length - linksBefore,
    );
    expect(t.linkQueries.length).toBeGreaterThan(linksBefore);
    const fulls = t.batches.filter(full);
    expect(fulls).toHaveLength(1);
    expect(fulls[0]!.ids).toEqual([353]);
    expect(t.store.state.plan!.snapshot.items.find((i) => i.id === 353)!.rev).toBe(99);
  });

  it("a parent swapped with no new revision (API-WI-25) is read fresh, not from the kept copy", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    await new Promise((r) => setTimeout(r, 0)); // the disk writes are not awaited
    const moved = t.store.state.plan!.snapshot.items.find(
      (i) => i.parentId === 271 && i.level === "requirement",
    )!;
    const source = items.find((i) => i.id === moved.id)!;
    const before = source.fields["System.Parent"];
    source.fields["System.Parent"] = 272;
    try {
      await t.store.load();
      expect(t.store.state.plan!.snapshot.items.find((i) => i.id === moved.id)!.parentId).toBe(272);
    } finally {
      source.fields["System.Parent"] = before;
    }
  });

  it("a team of another project or one that cannot be read is left out with a line (PLANNER-191)", async () => {
    const t = setup({ settings: { teams: ["Team C", "Gone Team"] } });
    t.store.setVisible(true);
    await t.store.load();
    expect(t.store.state.plan!.teams).toEqual(["Team C"]);
    expect(t.store.state.unread.map((u) => u.team)).toEqual(["Gone Team"]);
  });

  it("a failed load keeps the last plan and exposes the error", async () => {
    let fail = false;
    const t = setup({
      wiql: () => {
        if (fail) throw new Error("boom");
        return SCOPE;
      },
    });
    t.store.setVisible(true);
    await t.store.load();
    const plan = t.store.state.plan;
    fail = true;
    await t.store.load();
    expect(t.store.state.plan).toBe(plan);
    expect(t.store.state.error).toBeDefined();
    expect(t.store.state.loading).toBe(false);
  });
});

describe("planner store: options and release (kept in workspaceState)", () => {
  it("options default to the settings and are kept; levels reload", async () => {
    const t = setup({ settings: { hideTitlePrefixes: true } });
    expect(t.store.options).toMatchObject({
      colourByEpic: true,
      hideTitlePrefixes: true,
      refreshOnReturn: true,
    });
    t.store.setVisible(true);
    await t.store.load();
    const before = t.wiqls.length;
    await t.store.setOptions({ colourByEpic: false });
    expect(t.wiqls).toHaveLength(before);
    expect(t.memory.get(OPTIONS_KEY)).toEqual({ colourByEpic: false });
    expect(t.store.options.colourByEpic).toBe(false);
    const level = t.store.state.plan!.levels.portfolio[0]!;
    await t.store.setOptions({ levels: { cardId: level.id, groupId: null } });
    expect(t.wiqls).toHaveLength(before + 1);
    expect(t.store.state.plan!.levels.card?.id).toBe(level.id);
    expect(t.store.state.plan!.levels.group).toBeUndefined();
  });

  it("folds and open people are kept and nothing is posted (056/T023)", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const seen: string[] = [];
    t.store.onDidChange((c) => seen.push(c.kind));
    await t.store.setOptions({ foldedActivities: ["a"], foldedPeople: ["p"], openMembers: ["m"] });
    expect(seen).toEqual([]);
    expect(t.store.options).toMatchObject({
      foldedActivities: ["a"],
      foldedPeople: ["p"],
      openMembers: ["m"],
    });
    await t.store.setOptions({ colourByEpic: false });
    expect(seen).toEqual(["options", "state"]);
  });

  it("choosing a release is kept and reads it", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const range = { kind: "range", start: 20_800, end: 20_830 } as const;
    await t.store.chooseRelease(range);
    expect(t.memory.get(RELEASE_KEY)).toEqual(range);
    expect(t.store.state.plan!.release).toEqual(range);
  });

  it("without a chosen release the default is the node of the current sprint", async () => {
    const t = setup();
    t.memory.delete(RELEASE_KEY);
    t.store.setVisible(true);
    await t.store.load();
    expect(t.store.state.plan!.release).toMatchObject({ kind: "node" });
    expect(t.store.state.plan!.releases.length).toBeGreaterThan(0);
  });
});

describe("planner store: refresh on return (PLANNER-187, API-WI-7)", () => {
  async function back(answer: Partial<Answers>) {
    const t = setup();
    Object.assign(t.answers, answer);
    t.store.setVisible(true);
    await t.store.load();
    const loads = () => t.wiqls.filter((w) => w.includes("ORDER BY")).length;
    const before = { loads: loads(), calls: t.calls.length };
    await t.store.returned();
    return { t, reloaded: loads() - before.loads, requests: t.calls.length - before.calls };
  }

  it("nothing changed: two requests, no reload", async () => {
    const r = await back({});
    expect(r.reloaded).toBe(0);
    expect(r.requests).toBe(2);
  });

  it("an item of the plan changed: reload", async () => {
    expect((await back({ changed: [353] })).reloaded).toBe(1);
  });

  it("a link of an item of the plan changed: reload", async () => {
    const links = [
      { sourceId: 354, targetId: 9999, linkType: "System.LinkTypes.Dependency-Forward" },
    ];
    expect((await back({ links })).reloaded).toBe(1);
  });

  it("an item outside the plan changed: one more request, no reload", async () => {
    const r = await back({ changed: [9999] });
    expect(r.reloaded).toBe(0);
    expect(r.requests).toBe(3);
  });

  it("an item outside the plan changed into it: reload", async () => {
    expect((await back({ changed: [9999], inPlan: [9999] })).reloaded).toBe(1);
  });

  it("not when the option is off or the panel is hidden", async () => {
    const off = setup();
    off.store.setVisible(true);
    await off.store.load();
    await off.store.setOptions({ refreshOnReturn: false });
    const calls = off.calls.length;
    await off.store.returned();
    expect(off.calls).toHaveLength(calls);
    const hidden = setup();
    hidden.store.setVisible(true);
    await hidden.store.load();
    hidden.store.setVisible(false);
    const n = hidden.calls.length;
    await hidden.store.returned();
    expect(hidden.calls).toHaveLength(n);
  });
});

describe("planner store: date fields and children (033 FR-001, FR-012, FR-013)", () => {
  it("empty setting: the fields of the batches are 032's; set: the date fields join them", async () => {
    const a = setup();
    a.store.setVisible(true);
    await a.store.load();
    expect(a.batches.some((b) => b.fields?.includes("My.Start"))).toBe(false);
    const b = setup({ settings: { dateFields: { start: "My.Start", target: "My.Target" } } });
    b.store.setVisible(true);
    await b.store.load();
    expect(b.batches.filter(full).every((x) => x.fields?.includes("My.Start"))).toBe(true);
    expect(b.batches.filter(full).every((x) => x.fields?.includes("My.Target"))).toBe(true);
    expect(b.store.state.plan?.dateFields).toEqual({ start: "My.Start", target: "My.Target" });
  });

  it("a change of the setting builds the model again with no request", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const before = t.calls.length;
    let fired = 0;
    t.store.onDidChange(() => fired++);
    t.settings.dateFields = { start: "My.Start" };
    t.store.rebuild();
    expect(t.calls.length).toBe(before);
    expect(fired).toBe(1);
    expect(t.store.state.plan?.dateFields).toEqual({ start: "My.Start" });
    expect(t.store.state.plan?.model.range).toBeDefined();
  });

  it("children: not read after a load; one relations batch, then the missing children, once", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    expect(t.store.childrenRead(271)).toBe(false);
    t.batches.length = 0;
    const kids = await t.store.readMissingChildren([271]);
    expect(t.store.childrenRead(271)).toBe(true);
    expect(kids.get(271)?.map((k) => k.id)).toEqual([28, 211, 215]);
    expect(t.batches.map((b) => b.ids)).toEqual([[28]]); // 271's relations came with the load
    const calls = t.calls.length;
    await t.store.readMissingChildren([271]);
    expect(t.calls.length).toBe(calls);
    await t.store.load();
    expect(t.store.childrenRead(271)).toBe(false);
  });

  it("Features and Epics are read with relations and no fields; the others as before", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const withRel = t.batches.filter((b) => b.$expand === "relations");
    expect(withRel.length).toBeGreaterThan(0);
    expect(withRel.every((b) => b.fields === undefined)).toBe(true);
    expect(withRel.some((b) => b.ids.includes(271))).toBe(true);
    expect(t.batches.filter(full).some((b) => b.ids.includes(271))).toBe(false);
    expect(t.store.state.plan?.model.stats.requirements).toBeGreaterThan(0);
    // 271 has a child outside the plan; a Feature whose children are all held is complete
    expect(t.store.childrenRead(271)).toBe(false);
    const complete = withRel.flatMap((b) => b.ids).filter((id) => id !== 271);
    expect(complete.some((id) => t.store.childrenRead(id))).toBe(true);
  });

  it("readMissingChildren reads relations only for ids the load did not", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    t.batches.length = 0;
    await t.store.readMissingChildren([271, 211]);
    expect(t.batches.filter((b) => b.$expand).map((b) => b.ids)).toEqual([[211]]);
    expect(t.store.childrenRead(271)).toBe(true);
  });

  it("date fields: the type fields are read only when the setting is set, once per hour", async () => {
    const a = setup();
    a.store.setVisible(true);
    await a.store.load();
    expect(a.calls.some((c) => c.url.pathname.endsWith("/_apis/wit/fields"))).toBe(false);
    expect(a.store.state.plan?.dateFieldProblems).toEqual([]);
    const b = setup({ settings: { dateFields: { start: "My.Start", target: "My.Target" } } });
    b.store.setVisible(true);
    await b.store.load();
    const fieldReads = () =>
      b.calls.filter((c) => c.url.pathname.endsWith("/_apis/wit/fields")).length;
    expect(fieldReads()).toBe(1);
    const plan = b.store.state.plan!;
    expect(plan.typeFieldTypes.get("Feature")?.get("My.Start")).toBe("dateTime");
    expect(plan.dateFieldProblems).toContain("Epic has no My.Start");
    expect(plan.dateFieldProblems.some((m) => m.startsWith("Feature"))).toBe(true); // My.Target
    await b.store.load();
    expect(fieldReads()).toBe(1);
  });

  it("more than 200 ids go in batches of at most 200", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const ids = Array.from({ length: 450 }, (_, i) => 5000 + i);
    t.batches.length = 0;
    await t.store.readMissingChildren(ids);
    expect(t.batches.length).toBe(3);
    expect(Math.max(...t.batches.map((b) => b.ids.length))).toBe(200);
  });
});

describe("planner store: preview of a suggestion (043/FR-013)", () => {
  it("draws the edit on a copy, with no request and nothing kept", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const before = t.calls.length;
    const plan = t.store.state.plan;
    const moved = plan?.snapshot.items.find((i) => i.id === 211);
    const to = plan?.sprints.find((s) => s.path !== moved?.iterationPath)?.path ?? "";
    let fired = 0;
    t.store.onDidChange(() => fired++);
    const preview = t.store.preview([{ type: "move", id: 211, sprint: to }]);
    expect(preview?.items.find((i) => i.id === 211)?.iterationPath).toBe(to);
    expect(t.store.state.plan).toBe(plan);
    const given = t.store.preview([{ type: "assign", id: 211, person: "p" }]);
    expect(given?.items.find((i) => i.id === 211)?.assignee?.key).toBe("p");
    expect(t.calls.length).toBe(before);
    expect(fired).toBe(0);
  });

  it("draws the Parent edits, a child read only for the card included", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    t.store.setSuggestionsOpen(true);
    await vi.waitFor(() => expect(t.store.childrenRead(271)).toBe(true));
    const before = t.calls.length;
    const of = (edit: Parameters<typeof t.store.preview>[0][number], id: number) =>
      t.store.preview([edit])?.items.find((i) => i.id === id);
    // #28 is a child of #271 that the load left out.
    expect(t.store.state.plan?.snapshot.items.some((i) => i.id === 28)).toBe(false);
    expect(of({ type: "reparent", partId: 271, ids: [28] }, 28)?.parentId).toBe(271);
    expect(of({ type: "teamValue", parentId: 271, ids: [28] }, 28)).toBeDefined();
    const parent = t.store.state.plan?.snapshot.items.find((i) => i.id === 271);
    const moved = of({ type: "toParentIteration", parentId: 271, ids: [211], staying: [215] }, 211);
    expect(moved?.iterationPath ?? parent?.iterationPath).toBe(parent?.iterationPath);
    expect(
      of({ type: "toParentIteration", parentId: 271, ids: [211], staying: [215] }, 215),
    ).toEqual(t.store.state.plan?.snapshot.items.find((i) => i.id === 215));
    expect(t.calls.length).toBe(before);
  });
});

describe("planner store: the children the Suggestions read (043/FR-017)", () => {
  const families = (t: ReturnType<typeof setup>) => {
    let fired = 0;
    t.store.onDidChange((c) => {
      if (c.kind === "family") fired++;
    });
    return () => fired;
  };

  it("a load reads nothing more; opening the panel reads them once, until it closes", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    expect(t.store.childrenRead(271)).toBe(false);
    const ids = () => t.store.suggestionFamily.input?.items.map((w) => w.id) ?? [];
    expect(ids()).not.toContain(28);
    const fired = families(t);
    t.batches.length = 0;
    t.store.setSuggestionsOpen(true);
    expect(t.store.suggestionFamily.reading).toBe(true);
    await vi.waitFor(() => expect(fired()).toBe(2));
    expect(t.store.suggestionFamily).toMatchObject({ reading: false, failed: false });
    expect(ids()).toContain(28);
    expect(t.batches.some((b) => b.ids.includes(28) && full(b))).toBe(true);
    const calls = t.calls.length;
    t.store.setSuggestionsOpen(false);
    t.store.setSuggestionsOpen(true);
    await Promise.resolve();
    expect(t.calls.length).toBe(calls);
  });

  it("a load with the panel open reads them again; closed, it does not", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    t.store.setSuggestionsOpen(true);
    await vi.waitFor(() => expect(t.store.childrenRead(271)).toBe(true));
    await t.store.load();
    await vi.waitFor(() => expect(t.store.childrenRead(271)).toBe(true));
    t.store.setSuggestionsOpen(false);
    await t.store.load();
    expect(t.store.childrenRead(271)).toBe(false);
  });
});

describe("planner store: link edits in place (034)", () => {
  it("patches both ends and signals a new state with no request; the reverse edit puts it back", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const before = t.calls.length;
    let changes = 0;
    t.store.onDidChange(() => {
      changes++;
    });
    const edit = addEdit({ kind: "dependency", first: 211, then: 215 });
    t.store.applyLinkEdit(edit);
    const items = () => t.store.state.plan!.model.items;
    expect(items().find((i) => i.id === 215)?.predecessorIds).toContain(211);
    expect(items().find((i) => i.id === 211)?.successorIds).toContain(215);
    expect(changes).toBe(1);
    expect(t.calls).toHaveLength(before);
    // a rebuild (setting change) keeps it
    t.store.rebuild();
    expect(items().find((i) => i.id === 215)?.predecessorIds).toContain(211);
    // the plan message carries the links, from the patched relations (T029, FR-015)
    const snap = () => t.store.state.plan!.snapshot.items;
    expect(snap().find((i) => i.id === 215)?.predecessorIds).toContain(211);
    expect(snap().find((i) => i.id === 211)?.successorIds).toContain(215);
    t.store.applyLinkEdit(reverseEdit(edit));
    expect(snap().find((i) => i.id === 215)?.predecessorIds ?? []).not.toContain(211);
    expect(items().find((i) => i.id === 215)?.predecessorIds).not.toContain(211);
    expect(items().find((i) => i.id === 211)?.successorIds).not.toContain(215);
  });
});

describe("planner store: capacity reads (035/FR-023, SC-006)", () => {
  const KEY = `example-org/${p.name}`;
  const capacityCalls = (calls: { url: URL }[]) =>
    calls.filter((c) => /\/(capacities|teamdaysoff)$/.test(c.url.pathname)).length;

  it("no mode: showing People reads nothing more than the plan", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const before = t.calls.length;
    t.store.setCapacityNeeded(true);
    await new Promise((r) => setTimeout(r, 0));
    t.store.rebuildCapacity();
    await new Promise((r) => setTimeout(r, 0));
    expect(t.calls).toHaveLength(before);
    expect(t.store.capacity).toMatchObject({
      availability: [],
      loads: [],
      velocity: [],
      activities: [],
    });
    expect(typeof t.store.capacity?.taskHoursAvailable).toBe("boolean");
  });

  it("refuses an estimate field that is not a number field of the requirement types", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const base: ProjectCapacity = {
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    };
    expect(await t.store.checkCapacity({ ...base, estimateField: "My.Text" })).toMatch(
      /not a number field/,
    );
    expect(await t.store.checkCapacity({ ...base })).toBeUndefined();
  });

  it("refuses Task hours when the process lacks the Activity or Remaining Work role", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const built = (t.store as unknown as { built: Record<string, unknown> }).built;
    const base: ProjectCapacity = {
      mode: "taskHours",
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    };
    expect(await t.store.checkCapacity(base)).toBeUndefined();
    for (const role of ["activityField", "remainingField"]) {
      const kept = built[role];
      built[role] = undefined;
      expect(await t.store.checkCapacity(base)).toMatch(/Task hours needs/);
      expect(await t.store.checkCapacity({ ...base, mode: "pbiEstimates" })).toBeUndefined();
      built[role] = kept;
    }
  });

  it("ruleValues: title starts come from the loaded plan, with no request", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const before = t.calls.length;
    const values = await t.store.ruleValues("title");
    expect(t.calls.length).toBe(before);
    expect(Array.isArray(values)).toBe(true);
  });

  it("a mode reads only while People or the drawer is shown", async () => {
    const t = setup({ capacity: { [KEY]: { mode: "taskHours" } } });
    t.store.setVisible(true);
    await t.store.load();
    expect(capacityCalls(t.calls)).toBe(0);
    expect(t.store.capacity).toBeUndefined();
  });

  it("Task hours: 2 requests per team and sprint, Tasks by WIQL and batch; edits ask for nothing", async () => {
    const t = setup({ capacity: { [KEY]: { mode: "taskHours" } } });
    t.store.setVisible(true);
    await t.store.load();
    t.store.setCapacityNeeded(true);
    await vi.waitFor(() => expect(t.store.capacity?.mode).toBe("taskHours"));
    const data = t.store.capacity!;
    const pages = capacityCalls(t.calls);
    expect(pages).toBeGreaterThan(0);
    expect(pages % 2).toBe(0);
    expect(data.availability.length).toBeGreaterThan(0);
    expect(data.availability[0]!.hours["Development"]).toBeGreaterThan(0);
    expect(data.loads.length).toBeGreaterThan(0);
    expect(data.loads[0]!.item).toMatchObject({
      assignee: "u1",
      activity: "Development",
      amount: 5,
    });
    expect(data.activities).toEqual(["Design", "Development"]);
    // Everyone assigned has an entry (u1), so nothing is outside; both team sprints list who takes part.
    expect(data.assignedOutside).toBe(0);
    expect(data.participation?.[0]).toMatchObject({ taking: [{ person: "u1", hoursPerDay: 6 }] });
    expect(t.wiqls.filter((q) => q.includes("IN ('Task')"))).toHaveLength(2); // one per team
    const before = t.calls.length;
    t.capacity.raw = { [KEY]: { mode: "taskHours", activityRules: [] } }; // a hand edit
    t.store.rebuildCapacity();
    await new Promise((r) => setTimeout(r, 0));
    expect(t.calls).toHaveLength(before);
  });

  it("a rule that needs a field the plan did not read reads the plan again; an edit that does not does not", async () => {
    const t = setup({ capacity: { [KEY]: { mode: "pbiEstimates" } } });
    t.store.setVisible(true);
    await t.store.load();
    t.store.setCapacityNeeded(true);
    await vi.waitFor(() => expect(t.store.capacity?.mode).toBe("pbiEstimates"));
    const read = () => t.batches.some((b) => b.fields?.includes("My.Text"));
    expect(read()).toBe(false);
    const rule = (value: string) => ({ source: "field", field: "My.Text", value });
    t.capacity.raw = { [KEY]: { mode: "pbiEstimates", activityRules: [rule("a")] } };
    t.store.rebuildCapacity();
    await vi.waitFor(() => expect(read()).toBe(true));
    // The plan read, then the capacity build it starts, must both end before counting (slow CI runners).
    await vi.waitFor(() => {
      expect(t.store.state.loading).toBe(false);
      expect(t.store.capacityLoading).toBe(false);
    });
    const reads = t.wiqls.length;
    t.capacity.raw = {
      [KEY]: {
        mode: "pbiEstimates",
        activityRules: [rule("b"), { source: "tag", value: "b" }],
      },
    };
    t.store.rebuildCapacity();
    await new Promise((r) => setTimeout(r, 20));
    expect(t.wiqls).toHaveLength(reads);
  });

  it("a release-long team costs 2 capacity reads and 1 of members, and none before the capacity is asked for (060)", async () => {
    const path = `${p.name}\\Release 1`;
    const own = { assignee: "u9", "System.IterationPath": path };
    resetRegistry(); // the items other tests read are held by id
    const item = (state: string) => ({
      "System.IterationPath": own["System.IterationPath"],
      "System.AssignedTo": {
        id: own.assignee,
        uniqueName: "u9@x.test",
        displayName: "User Nine",
      },
      "System.State": state,
    });
    const t = setup({
      capacity: { [KEY]: { mode: "pbiEstimates" } },
      iterations: {
        "team-b": {
          count: 1,
          value: [
            {
              id: "long",
              name: "Release 1",
              path,
              attributes: {
                startDate: "2026-11-09T00:00:00Z",
                finishDate: "2027-01-29T00:00:00Z",
              },
            },
          ],
        },
      },
      fields: { 46: item("Done"), 47: item("New") },
    });
    const teamB = plannerTeams.find((x) => x.name === "Team B")!.id;
    const ofTeamB = (end: RegExp) =>
      t.calls.filter((c) => c.url.pathname.includes(teamB) && end.test(c.url.pathname)).length;
    t.store.setVisible(true);
    await t.store.load();
    expect(ofTeamB(/\/(capacities|teamdaysoff|members)$/)).toBe(0);
    expect(t.store.state.plan?.model.items.find((i) => i.id === 47)?.wholeRelease).toBe(true);
    t.store.setCapacityNeeded(true);
    await vi.waitFor(() => expect(t.store.capacity?.mode).toBe("pbiEstimates"));
    expect(ofTeamB(/\/(capacities|teamdaysoff)$/)).toBe(2);
    expect(ofTeamB(/\/members$/)).toBe(1);
    // Finished work in the release iteration may be months old: only the open item counts as outside.
    expect(Object.keys(t.store.capacity?.outside ?? {})).toEqual(["47"]);
    const mine = t.store.sharedBase()?.sprints.filter((s) => s.teamId === teamB);
    expect(mine).toMatchObject([{ sprintId: "long", wholeRelease: true }]);
    // An assignee with no entry and no membership has a name for the Changes list (060/FR-008).
    expect(t.store.sharedBase()?.personName("u9")).toBe("User Nine");
  });

  describe("estimate fields (048)", () => {
    const field = (referenceName: string, name: string, type: string, isPicklist = false) => ({
      referenceName,
      name,
      type,
      ...(isPicklist ? { isPicklist: true as const } : {}),
    });
    const all = [
      field("System.Id", "ID", "integer"),
      field("System.Rev", "Rev", "integer"),
      field("Microsoft.VSTS.Common.StackRank", "Stack Rank", "double"),
      field("Custom.Size", "T-shirt Size", "integer"),
      field("Custom.Hours", "Expected Hours", "double"),
      field("Custom.Level", "Level", "integer", true),
      field("Custom.Note", "Note", "string"),
      field("Microsoft.VSTS.Scheduling.StoryPoints", "Story Points", "double"),
    ];
    const open = async (over: Parameters<typeof setup>[0]) => {
      const t = setup({ capacity: { [KEY]: { mode: "pbiEstimates" } }, ...over });
      t.store.setVisible(true);
      await t.store.load();
      t.store.setCapacityNeeded(true);
      await vi.waitFor(() => expect(t.store.capacity?.mode).toBe("pbiEstimates"));
      return t;
    };

    it("lists the numeric fields by display name, the role's field first, no counters or picklists", async () => {
      const t = await open({ projectFields: async () => all });
      const list = t.store.capacity!.estimateFields!;
      const refs = list.map((f) => f.ref);
      expect(refs).not.toContain("System.Id");
      expect(refs).not.toContain("System.Rev");
      expect(refs).not.toContain("Microsoft.VSTS.Common.StackRank");
      expect(refs).not.toContain("Custom.Level");
      expect(refs).not.toContain("Custom.Note");
      expect(refs).toContain("Custom.Size");
      expect(list.find((f) => f.ref === "Custom.Hours")?.name).toBe("Expected Hours");
      const role = t.store.capacity!.estimateFields![0]!;
      expect(role.role).toBe(true);
      expect(list.filter((f) => f.role)).toHaveLength(1);
      expect(refs.filter((r) => r === role.ref)).toHaveLength(1);
    });

    it("keeps the chosen field even when the project does not list it", async () => {
      const t = await open({
        capacity: { [KEY]: { mode: "pbiEstimates", estimateField: "Custom.Gone" } },
        projectFields: async () => all,
      });
      expect(t.store.capacity!.estimateFields!.map((f) => f.ref)).toContain("Custom.Gone");
    });

    it("reads the fields once per project, not on every build", async () => {
      const read = vi.fn(async () => all);
      const t = await open({ projectFields: read });
      t.store.rebuildCapacity();
      await vi.waitFor(() => expect(t.store.capacity?.mode).toBe("pbiEstimates"));
      await new Promise((r) => setTimeout(r, 0));
      expect(read).toHaveBeenCalledTimes(1);
    });

    it("a failed read falls back to the role's field and the chosen one, silently", async () => {
      const t = await open({
        capacity: { [KEY]: { mode: "pbiEstimates", estimateField: "Custom.Size" } },
        projectFields: async () => {
          throw new Error("TF400813");
        },
      });
      const list = t.store.capacity!.estimateFields!;
      expect(list.map((f) => f.ref)).toContain("Custom.Size");
      expect(list.length).toBeLessThanOrEqual(2);
    });

    it("the default unit name reads the field's display name", async () => {
      const t = await open({
        capacity: { [KEY]: { mode: "pbiEstimates", estimateField: "Custom.Size" } },
        projectFields: async () => [field("Custom.Size", "Size in points", "integer")],
      });
      expect(t.store.capacity!.units!.estimate).toEqual({ short: "pts", plural: "points" });
    });
  });

  it("unmatchedFor: the draft rules' count; a field the plan lacked is read once", async () => {
    const t = setup({ capacity: { [KEY]: { mode: "pbiEstimates" } } });
    t.store.setVisible(true);
    await t.store.load();
    t.store.setCapacityNeeded(true);
    await vi.waitFor(() => expect(t.store.capacity?.mode).toBe("pbiEstimates"));
    const activities = t.store.capacity!.activities;
    expect(activities.length).toBeGreaterThan(0);
    const all = await t.store.unmatchedFor([]);
    expect(all).toBe(t.store.capacity!.unmatched);
    const batches = t.batches.length;
    const tag = { source: "tag" as const, value: "x", activity: activities[0]! };
    expect(await t.store.unmatchedFor([tag])).toBeLessThanOrEqual(all!);
    expect(t.batches).toHaveLength(batches); // tags came with the plan
    const rules = [{ ...tag, source: "field" as const, field: "My.Text" }];
    await t.store.unmatchedFor(rules);
    expect(t.batches).toHaveLength(batches + 1);
    await t.store.unmatchedFor(rules);
    expect(t.batches).toHaveLength(batches + 1);
  });

  it("Refresh reads the capacity again, and the read says when it runs", async () => {
    const t = setup({ capacity: { [KEY]: { mode: "pbiEstimates" } } });
    const seen: string[] = [];
    t.store.onDidChange((c) => {
      if (c.kind === "capacityLoading") seen.push(String(t.store.capacityLoading));
    });
    t.store.setVisible(true);
    await t.store.load();
    t.store.setCapacityNeeded(true);
    await vi.waitFor(() => expect(t.store.capacity?.mode).toBe("pbiEstimates"));
    await vi.waitFor(() => expect(t.store.capacityLoading).toBe(false));
    expect(seen).toEqual(["true", "false"]);
    const before = capacityCalls(t.calls);
    expect(before).toBeGreaterThan(0);
    await t.store.refresh();
    await vi.waitFor(() => expect(capacityCalls(t.calls)).toBeGreaterThan(before));
    await vi.waitFor(() => expect(t.store.capacityLoading).toBe(false));
    expect(seen).toEqual(["true", "false", "true", "false"]);
  });

  it("PBI estimates with velocity: Completed state names, one WIQL per team", async () => {
    const t = setup({
      capacity: { [KEY]: { mode: "pbiEstimates", conversion: { kind: "velocity", sprints: 3 } } },
    });
    t.store.setVisible(true);
    await t.store.load();
    t.store.setCapacityNeeded(true);
    await vi.waitFor(() => expect(t.store.capacity?.mode).toBe("pbiEstimates"));
    expect(t.wiqls.filter((q) => q.includes("[System.State] IN (")).length).toBeGreaterThan(0);
    expect(t.wiqls.every((q) => !q.includes("GROUP"))).toBe(true);
    expect(t.store.capacity!.velocity.map((v) => v.team)).toEqual(["Team B", "Team C"]);
  });
});

describe("planner store: filter values (062 FR-002, FR-007, FR-026)", () => {
  const typeReads = (t: ReturnType<typeof setup>) =>
    t.calls.filter((c) => /\/workitemtypes\/[^/]+\/fields$/.test(c.url.pathname)).length;

  it("items carry state and tags from the plan's batch; types carry their states; no field is read", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    const snap = t.store.state.plan!.snapshot;
    const item = snap.items.find((i) => i.id === 215)!;
    expect(item.tags).toEqual(["backend", "seed-more"]);
    expect(item.state).toBe(items.find((i) => i.id === 215)!.fields["System.State"]);
    const type = snap.types!.find((x) => x.name === item.type)!;
    expect(type.states!.map((s) => s.name)).toContain(item.state);
    expect(snap.typesWith).toBeUndefined();
    expect(typeReads(t)).toBe(0);
    expect(t.batches.filter(full).every((b) => b.fields!.includes("System.Tags"))).toBe(true);
  });

  it("450 items: one full batch per 200 with the tags in it", async () => {
    const t = setup({ anyId: true, wiql: () => Array.from({ length: 450 }, (_, i) => 5000 + i) });
    t.store.setVisible(true);
    await t.store.load();
    const fulls = t.batches.filter(full);
    expect(fulls.map((b) => b.ids.length)).toEqual([200, 200, 50]);
    expect(fulls.every((b) => b.fields!.includes("System.Tags"))).toBe(true);
  });

  it("the types with Effort are read when asked, once an hour, and stay in later loads", async () => {
    const t = setup({ effortOn: ["Product Backlog Item"] });
    t.store.setVisible(true);
    await t.store.load();
    await t.store.readFilterTypes();
    expect(t.store.state.plan!.snapshot.typesWith).toEqual({ effort: ["Product Backlog Item"] });
    const reads = typeReads(t);
    expect(reads).toBe(t.store.state.plan!.levels.requirement!.types.length);
    await t.store.readFilterTypes();
    await t.store.load();
    expect(t.store.state.plan!.snapshot.typesWith).toEqual({ effort: ["Product Backlog Item"] });
    expect(typeReads(t)).toBe(reads);
  });

  it("a type whose fields cannot be read is unknown, and the plan stays", async () => {
    const t = setup({ effortOn: ["Bug"], fieldsFail: ["Product Backlog Item"] });
    t.store.setVisible(true);
    await t.store.load();
    await t.store.readFilterTypes();
    expect(t.store.state.error).toBeUndefined();
    expect(t.store.state.plan!.snapshot.typesWith?.effort).not.toContain("Product Backlog Item");
    await t.store.load();
    expect(t.store.state.error).toBeUndefined();
    expect(t.store.state.plan!.snapshot.items.length).toBeGreaterThan(0);
  });
});

describe("planner store: added filter fields (062 FR-019 to FR-022, FR-026)", () => {
  type T = ReturnType<typeof setup>;
  const load = async (t: T) => {
    t.store.setVisible(true);
    await t.store.load();
  };
  const snap = (t: T) => t.store.state.plan!.snapshot;
  const added = (t: T) => snap(t).addedFields?.map((f) => [f.ref, f.state]);
  const settled = (t: T, state: string) =>
    vi.waitFor(() => expect(snap(t).addedFields?.map((f) => f.state)).toEqual([state]));
  /** The batches that ask for the field alone (the reader adds the project). */
  const alone = (t: T) =>
    t.batches.filter((b) => b.fields?.includes("My.Text") && !b.fields.includes("System.Title"));
  const catalogueReads = (t: T) =>
    t.calls.filter((c) => /\/(wit|workitemtypes\/[^/]+)\/fields$/.test(c.url.pathname)).length;
  const many = {
    anyId: true,
    wiql: () => Array.from({ length: 450 }, (_, i) => 5000 + i),
    fields: { 5000: { "My.Text": "alpha" } },
  };

  it("no added field: no catalogue read, nothing more in the batch, nothing on the model", async () => {
    const t = setup();
    await load(t);
    expect(catalogueReads(t)).toBe(0);
    expect(t.batches.some((b) => b.fields?.includes("My.Text"))).toBe(false);
    expect(snap(t).addedFields).toBeUndefined();
  });

  it("a field added is read alone, one request per 200 items, then joins the batch; removing reads nothing", async () => {
    const t = setup(many);
    await load(t);
    await t.store.askFilterFields();
    expect(t.store.filterFields!.state).toBe("ready");
    expect(t.store.filterFields!.offered.map((f) => f.ref)).toContain("My.Text");
    const types = catalogueReads(t);
    await t.store.addFilterField("my.text");
    await settled(t, "ready");
    expect(alone(t).map((b) => b.ids.length)).toEqual([200, 200, 50]);
    expect(catalogueReads(t)).toBe(types);
    expect(snap(t).items.find((i) => i.id === 5000)!.fields).toEqual({ "My.Text": "alpha" });
    expect(t.store.filterFields!.offered.map((f) => f.ref)).not.toContain("My.Text");

    t.batches.length = 0;
    await t.store.load();
    expect(alone(t)).toEqual([]);
    const full = t.batches.filter((b) => b.fields?.includes("System.Title"));
    expect(full.every((b) => b.fields!.includes("My.Text"))).toBe(true);
    expect(added(t)).toEqual([["My.Text", "ready"]]);

    const calls = t.calls.length;
    t.store.removeFilterField("My.Text");
    expect(snap(t).addedFields).toBeUndefined();
    expect(snap(t).items.find((i) => i.id === 5000)!.fields).toBeUndefined();
    expect(t.calls).toHaveLength(calls);
    expect(t.store.filterFields!.offered.map((f) => f.ref)).toContain("My.Text");
  });

  it("a catalogue that cannot be read: failed, the plan stays; Retry reads it", async () => {
    const t = setup({ added: ["My.Text"], catalogueFails: true });
    await load(t);
    expect(t.store.state.error).toBeUndefined();
    expect(added(t)).toEqual([["My.Text", "failed"]]);
    await t.store.askFilterFields();
    expect(t.store.filterFields).toEqual({ type: "filterFields", state: "failed", offered: [] });
    t.over.catalogueFails = false;
    await t.store.askFilterFields();
    expect(t.store.filterFields!.state).toBe("ready");
    await settled(t, "ready");
  });

  it("a refused field never breaks the load: failed and left out of the batch until Retry", async () => {
    const t = setup({ added: ["My.Text"], refused: ["My.Text"] });
    await load(t);
    await settled(t, "failed");
    expect(t.store.state.error).toBeUndefined();
    expect(snap(t).items.length).toBeGreaterThan(0);

    t.batches.length = 0;
    await t.store.load();
    expect(t.batches.some((b) => b.fields?.includes("My.Text"))).toBe(false);
    expect(added(t)).toEqual([["My.Text", "failed"]]);

    t.over.refused = [];
    await t.store.askFilterFields();
    await settled(t, "ready");
  });

  it("a remembered field the project no longer has is not asked for nor shown", async () => {
    const t = setup({ added: ["My.Gone"] });
    await load(t);
    expect(t.batches.some((b) => b.fields?.includes("My.Gone"))).toBe(false);
    expect(snap(t).addedFields).toBeUndefined();
    expect(t.filterFields.list(connection.org, [connection.project])).toEqual(["My.Gone"]);
  });

  it("a field added on another board reaches the plan, read when the panel is shown", async () => {
    const t = setup();
    await load(t);
    t.filterFields.add(connection.org, [connection.project], "My.Text");
    await settled(t, "ready");
    expect(alone(t)).toHaveLength(1);

    const hidden = setup();
    await load(hidden);
    hidden.store.setVisible(false);
    hidden.filterFields.add(connection.org, [connection.project], "My.Text");
    expect(added(hidden)).toEqual([["My.Text", "reading"]]);
    expect(alone(hidden)).toEqual([]);
    hidden.store.setVisible(true);
    await settled(hidden, "ready");
  });
});
