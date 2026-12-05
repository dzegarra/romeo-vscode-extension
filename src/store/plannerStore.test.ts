import { describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { loadFixture, projectFixture } from "../../test/fixtures";
import type { DiskEntry, DiskMetadata, DiskStore } from "../azdo/diskCache";
import { DiskCache } from "../azdo/diskCache";
import type { WorkItem } from "../core/myWork/model";
import { dayOfDate } from "../core/planner/dates";
import { ProcessStore } from "./processStore";
import { TeamStore } from "./teamStore";
import { OPTIONS_KEY, PlannerStore, RELEASE_KEY, type PlannerSettings } from "./plannerStore";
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

function setup(over: { settings?: Partial<PlannerSettings>; wiql?: () => number[] } = {}) {
  const batches: { ids: number[]; fields?: string[] }[] = [];
  const wiqls: string[] = [];
  const revs = new Map<number, number>();
  const answers: Answers = { changed: [], links: [], inPlan: [] };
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
      wiqls.push(body.query);
      const ids = body.query.includes("ChangedDate")
        ? answers.changed
        : body.query.includes("ORDER BY")
          ? (over.wiql?.() ?? SCOPE)
          : answers.inPlan;
      return { body: { asOf: "2026-12-05T10:00:00Z", workItems: ids.map((id) => ({ id })) } };
    }
    if (path.endsWith("/_apis/wit/reporting/workitemlinks"))
      return {
        body: { values: answers.links.map((attributes) => ({ attributes })), isLastBatch: true },
      };
    if (path.endsWith("/_apis/wit/workitemsbatch")) {
      const body = JSON.parse(bodyOf(init)) as { ids: number[]; fields: string[] };
      batches.push(body);
      return {
        body: {
          value: body.ids.flatMap((id) => {
            const w = items.find((i) => i.id === id);
            if (!w) return [];
            const fields = Object.fromEntries(
              body.fields.flatMap((f) => (f in w.fields ? [[f, w.fields[f]]] : [])),
            );
            return [{ id, rev: revs.get(id) ?? w.rev, fields, url: "" }];
          }),
        },
      };
    }
    const team = plannerTeams.find((t) => path.includes(`/${t.id}/_apis/work/`));
    if (team) {
      const file = path.endsWith("/backlogconfiguration")
        ? "backlogconfiguration"
        : path.endsWith("/teamfieldvalues")
          ? "teamfieldvalues"
          : path.endsWith("/iterations")
            ? "iterations"
            : "teamsettings";
      return { body: loadFixture(`${FX}/teams/${team.slug}/${file}.json`) };
    }
    throw new Error(`unexpected ${path}`);
  });
  const memory = new Map<string, unknown>([
    [RELEASE_KEY, { kind: "node", path: `${p.name}\\Release 1` }],
  ]);
  const disk = memoryDisk();
  const settings: PlannerSettings = {
    teams: ["Team B", "Team C"],
    release: "",
    epicColours: {},
    hideTitlePrefixes: false,
    refreshOnReturn: true,
    ...over.settings,
  };
  const store = new PlannerStore({
    gateway,
    teams: new TeamStore(gateway),
    process: new ProcessStore(gateway),
    connection: () => connection,
    settings: () => settings,
    followed: () => undefined,
    storage: {
      get: <T>(key: string) => memory.get(key) as T | undefined,
      update: (key, value) => {
        if (value === undefined) memory.delete(key);
        else memory.set(key, value);
      },
    },
    disk: new DiskCache(disk.store),
    today: () => dayOfDate(new Date("2026-12-08")),
  });
  return { store, calls, batches, wiqls, revs, memory, gateway, disk, answers };
}

const full = (b: { fields?: string[] }): boolean => (b.fields?.length ?? 0) > 3;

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
    expect(t.store.state.unread).toEqual([]);
    expect(t.wiqls).toHaveLength(1);
    expect(t.wiqls[0]).toContain("UNDER 'My Scrum project\\Release 1'");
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

  it("warm reload: the metadata is cached and only the changed items are read in full", async () => {
    const t = setup();
    t.store.setVisible(true);
    await t.store.load();
    await new Promise((r) => setTimeout(r, 0)); // the disk writes are not awaited
    const before = t.calls.length;
    t.batches.length = 0;
    t.revs.set(353, 99); // changed in Azure DevOps
    await t.store.load();
    const requests = t.calls.slice(before).map((c) => decodeURIComponent(c.url.pathname));
    expect(requests.filter((r) => r.endsWith("/_apis/work/teamsettings")).length).toBe(0);
    expect(requests.some((r) => r.includes("/_apis/work/"))).toBe(false);
    expect(requests.some((r) => r.includes("classificationnodes"))).toBe(false);
    expect(requests.filter((r) => r.endsWith("/wiql"))).toHaveLength(1);
    const fulls = t.batches.filter(full);
    expect(fulls).toHaveLength(1);
    expect(fulls[0]!.ids).toEqual([353]);
    expect(t.store.state.plan!.snapshot.items.find((i) => i.id === 353)!.rev).toBe(99);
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
