import { beforeEach, describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../test/support/fakeGateway";
import { planUndo } from "../core/planner/undo";
import { resetRegistry } from "./data/dataLayer";
import { CapacityStore } from "./capacityStore";
import { CapacityUnitConverter, type ConvertTeam } from "./capacityUnitConvert";
import { CapacityWriter } from "./capacityWriter";
import { RELEASE_NODE } from "../core/planner/plannerFixture";

beforeEach(resetRegistry);

const R = { org: "o", project: "P", projectId: "pid" };
const RW = "Microsoft.VSTS.Scheduling.RemainingWork";
type Entry = { activities: Record<string, number>; daysOff: { start: string; end: string }[] };
type Task = { rev: number; remaining?: number };

/**
 * Capacity pages by `team/sprint/person` and Tasks by id. `meanwhile` changes a page entry after its first read
 * (the writer's fresh test then fails); `staleTask` answers a Task PATCH with 412.
 */
function setup(
  pages: Record<string, Entry>,
  tasks: Record<number, Task>,
  opts: { meanwhile?: string; staleTask?: number } = {},
) {
  const read: string[] = [];
  const patchedTasks: { id: number; ops: unknown }[] = [];
  let wiql = "";
  const { gateway } = makeGateway((url, init) => {
    const path = decodeURIComponent(url.pathname);
    if (path.endsWith("/_apis/wit/wiql")) {
      wiql = sentBody<{ query: string }>(init).query;
      return { body: { workItems: Object.keys(tasks).map((id) => ({ id: Number(id) })) } };
    }
    if (path.endsWith("/_apis/wit/workitemsbatch")) {
      const ids = sentBody<{ ids: number[] }>(init).ids;
      return {
        body: {
          value: ids.map((id) => ({
            id,
            rev: tasks[id]?.rev ?? 1,
            fields: {
              "System.Title": `T${String(id)}`,
              ...(tasks[id]?.remaining === undefined ? {} : { [RW]: tasks[id]?.remaining }),
            },
            url: "",
          })),
        },
      };
    }
    const wi = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path);
    if (wi && init.method === "PATCH") {
      const id = Number(wi[1]);
      if (opts.staleTask === id) return { status: 412, body: { message: "rev" } };
      const ops = sentBody<{ op: string; path: string; value: number }[]>(init);
      patchedTasks.push({ id, ops });
      const t = tasks[id];
      if (t) {
        t.rev++;
        t.remaining = ops[1]?.value;
      }
      return {
        body: { id, rev: t?.rev ?? 1, fields: { [RW]: t?.remaining }, url: "" },
      };
    }
    const m =
      /\/([^/]+)\/_apis\/work\/teamsettings\/iterations\/([^/]+)\/(capacities|teamdaysoff)(?:\/(.+))?$/.exec(
        path,
      );
    if (!m) throw new Error(`unexpected ${path}`);
    const [, team, sprint, kind, person] = m;
    if (kind === "teamdaysoff") return { body: { daysOff: [] } };
    if (init.method === "PATCH") {
      const b = sentBody<Entry & { activities: { name: string; capacityPerDay: number }[] }>(init);
      pages[`${team}/${sprint}/${person}`] = {
        activities: Object.fromEntries(b.activities.map((a) => [a.name, a.capacityPerDay])),
        daysOff: b.daysOff,
      };
      return { body: {} };
    }
    const prefix = `${team}/${sprint}/`;
    read.push(`${team}/${sprint}`);
    const answer = {
      body: {
        teamMembers: Object.entries(pages)
          .filter(([k]) => k.startsWith(prefix))
          .map(([k, e]) => ({
            teamMember: { id: k.slice(prefix.length), displayName: k.slice(prefix.length) },
            activities: Object.entries(e.activities).map(([name, capacityPerDay]) => ({
              name,
              capacityPerDay,
            })),
            daysOff: e.daysOff,
          })),
      },
    };
    if (opts.meanwhile && read.filter((r) => r === `${team}/${sprint}`).length === 1) {
      const e = pages[opts.meanwhile];
      if (e) e.activities = { Dev: 99 };
    }
    return answer;
  });
  const store = new CapacityStore(gateway);
  const converter = new CapacityUnitConverter(
    gateway,
    store,
    new CapacityWriter(gateway, store, { now: () => 1000, newId: () => "g1" }),
    { now: () => 1000, newId: () => "g2" },
  );
  return { converter, pages, tasks, read, patchedTasks, wiql: () => wiql };
}

const team: ConvertTeam = {
  id: "A",
  name: "Team A",
  areas: [{ field: "System.AreaPath", value: "P\\A", includeChildren: true }],
  sprints: [
    { id: "s0", name: "Sprint 0", path: "P\\S0", timeFrame: "past" },
    { id: "s1", name: "Sprint 1", path: "P\\S1", timeFrame: "current" },
    { id: "s2", name: "Sprint 2", path: "P\\S2", timeFrame: "future" },
  ],
};
const TASKS = { types: ["Task"], removedStates: ["Removed"], remainingField: RW };
const entry = (activities: Record<string, number>): Entry => ({ activities, daysOff: [] });

describe("CapacityUnitConverter", () => {
  it("reads only the current and future sprints and converts capacity and Remaining Work", async () => {
    const s = setup(
      {
        "A/s0/ana": entry({ Dev: 8 }),
        "A/s1/ana": entry({ Dev: 6, "": 2 }),
        "A/s2/ana": entry({ Dev: 4 }),
      },
      { 10: { rev: 3, remaining: 4 }, 11: { rev: 1 }, 12: { rev: 1, remaining: 0 } },
    );
    const preview = await s.converter.preview({
      scope: R,
      teams: [team],
      tasks: TASKS,
      direction: "toDays",
      hoursPerDay: 8,
    });
    expect(s.read.sort()).toEqual(["A/s1", "A/s2"]);
    expect(s.wiql()).toContain("'P\\S1', 'P\\S2'");
    expect(preview.diffs.map((d) => [d.sprintId, d.new.activities])).toEqual([
      ["s1", { Dev: 0.8, "": 0.3 }],
      ["s2", { Dev: 0.5 }],
    ]);
    expect(preview.tasks).toEqual([{ id: 10, rev: 3, title: "T10", from: 4, to: 0.5 }]);

    const r = await s.converter.apply({ scope: R, preview });
    expect(r.capacity.written).toHaveLength(2);
    expect(s.pages["A/s1/ana"]?.activities).toEqual({ Dev: 0.8, "": 0.3 });
    expect(s.pages["A/s0/ana"]?.activities).toEqual({ Dev: 8 });
    expect(s.patchedTasks).toEqual([
      {
        id: 10,
        ops: [
          { op: "test", path: "/rev", value: 3 },
          { op: "replace", path: `/fields/${RW}`, value: 0.5 },
        ],
      },
    ]);
    expect(r.taskProblems).toEqual([]);
    expect(r.taskGroup.title).toBe("Convert Remaining Work to days");
    // Undo puts the number back at the rev the write left.
    expect(planUndo(r.taskGroup)[0]?.ops).toEqual([
      { op: "test", path: "/rev", value: 4 },
      { op: "add", path: `/fields/${RW}`, value: 4 },
    ]);
  });

  it("reports a capacity changed meanwhile and a stale Task, and writes neither", async () => {
    const s = setup(
      { "A/s1/ana": entry({ Dev: 6 }) },
      { 10: { rev: 3, remaining: 4 } },
      { meanwhile: "A/s1/ana", staleTask: 10 },
    );
    const preview = await s.converter.preview({
      scope: R,
      teams: [team],
      tasks: TASKS,
      direction: "toDays",
      hoursPerDay: 8,
    });
    const r = await s.converter.apply({ scope: R, preview });
    expect(r.capacity.written).toEqual([]);
    expect(r.capacity.conflicts).toHaveLength(1);
    expect(r.tasksWritten).toBe(0);
    expect(r.taskProblems).toEqual(["#10: changed in Azure DevOps meanwhile"]);
  });

  it("reads no Tasks when the process has no Remaining Work field", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 1 }) }, { 10: { rev: 1, remaining: 1 } });
    const preview = await s.converter.preview({
      scope: R,
      teams: [team],
      tasks: { types: ["Task"], removedStates: [] },
      direction: "toHours",
      hoursPerDay: 8,
    });
    expect(s.wiql()).toBe("");
    expect(preview.tasks).toEqual([]);
    expect(preview.diffs[0]?.new.activities).toEqual({ Dev: 8 });
  });

  it("reads the release node as the sprint of a team that selected it (050)", async () => {
    const s = setup({ "UX/rel/ana": entry({ Design: 6 }) }, { 20: { rev: 1, remaining: 8 } });
    const ux: ConvertTeam = {
      id: "UX",
      name: "User Experience Team",
      areas: [{ field: "System.AreaPath", value: "P\\UX", includeChildren: true }],
      sprints: [{ id: "rel", name: "Release 1", path: RELEASE_NODE, timeFrame: "current" }],
    };
    const preview = await s.converter.preview({
      scope: R,
      teams: [ux],
      tasks: TASKS,
      direction: "toDays",
      hoursPerDay: 8,
    });
    expect(s.read).toEqual(["UX/rel"]);
    expect(s.wiql()).toContain(`'${RELEASE_NODE}'`);
    expect(preview.diffs.map((d) => [d.sprintId, d.new.activities])).toEqual([
      ["rel", { Design: 0.8 }],
    ]);
    expect(preview.tasks).toEqual([{ id: 20, rev: 1, title: "T20", from: 8, to: 1 }]);
  });
});

describe("nested teams (050/FR-007)", () => {
  it("skips a team that selects a sprint and one under it, with the reason, and reads nothing for it", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 8 }) }, { 10: { rev: 1, remaining: 4 } });
    const nested: ConvertTeam = {
      id: "N",
      name: "Nested Team",
      areas: team.areas,
      sprints: [
        { id: "r", name: "Release 1", path: RELEASE_NODE, timeFrame: "current" },
        { id: "c", name: "C Sprint 1", path: `${RELEASE_NODE}\\C Sprint 1`, timeFrame: "current" },
      ],
    };
    const preview = await s.converter.preview({
      scope: R,
      teams: [nested, team],
      tasks: TASKS,
      direction: "toDays",
      hoursPerDay: 8,
    });
    expect(preview.skipped).toEqual([
      `Nested Team selects ${RELEASE_NODE} and ${RELEASE_NODE}\\C Sprint 1, which is under it: fix it in Project settings → Team configuration → Iterations.`,
    ]);
    expect(s.read.some((r) => r.startsWith("N/"))).toBe(false);
    expect(preview.sprints.every((x) => x.teamId === "A")).toBe(true);
    expect(s.wiql()).not.toContain("C Sprint 1");
  });
});
