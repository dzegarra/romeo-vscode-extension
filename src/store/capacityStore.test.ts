import { beforeEach, describe, expect, it } from "vitest";
import { makeGateway } from "../../test/support/fakeGateway";
import { loadFixture } from "../../test/fixtures";
import type { CapacityAnswer } from "../core/answers";
import { resetRegistry } from "./data/dataLayer";
import { CapacityStore, type CapacityRequest, type CapacityTeam } from "./capacityStore";

// The rows live in one layer per organization: each test starts with none.
beforeEach(resetRegistry);

const HOUR = 3_600_000;
const capacities = loadFixture<CapacityAnswer>(
  "scrum/teams/my-scrum-project-team/capacities-current.json",
);
const ANA = { id: "ANA-ID", uniqueName: "ana@x.test" };

function setup() {
  let clock = 1_700_000_000_000;
  const wiqls: string[] = [];
  const batches: { ids: number[]; fields: string[] }[] = [];
  const { gateway, calls } = makeGateway((url, init) => {
    const path = decodeURIComponent(url.pathname);
    const body = typeof init.body === "string" ? init.body : "";
    if (path.endsWith("/capacities")) return { body: capacities };
    if (path.endsWith("/teamdaysoff")) return { body: { daysOff: [] } };
    if (path.endsWith("/_apis/wit/wiql")) {
      const query = (JSON.parse(body) as { query: string }).query;
      wiqls.push(query);
      return { body: { asOf: "x", workItems: [{ id: 1 }, { id: 2 }, { id: 3 }] } };
    }
    if (path.endsWith("/_apis/wit/workitemsbatch")) {
      const b = JSON.parse(body) as { ids: number[]; fields: string[] };
      batches.push(b);
      return {
        body: {
          value: b.ids.map((id) => ({
            id,
            rev: 1,
            url: "",
            fields: {
              "System.WorkItemType": "Task",
              "System.State": id === 3 ? "Done" : "To Do",
              "System.IterationPath": id === 3 ? "P\\Sprint 1" : "P\\Sprint 2",
              ...(id === 1 ? { "System.AssignedTo": ANA } : {}),
              ...(id === 3 ? {} : { "Custom.Remaining": 4 }),
              "Custom.Activity": "Design",
              "Custom.Estimate": id,
            },
          })),
        },
      };
    }
    throw new Error(`unexpected ${path}`);
  });
  const store = new CapacityStore(gateway, () => clock);
  const team = (id: string): CapacityTeam => ({
    id,
    name: `Team ${id}`,
    areas: [{ field: "System.AreaPath", value: `P\\${id}`, includeChildren: true }],
    pages: [{ id: "s2" }, { id: "s3" }],
    taskPaths: ["P\\Sprint 1", "P\\Sprint 2"],
    pastPaths: ["P\\Sprint 1"],
    velocityUntil: clock + 2 * HOUR * 24,
  });
  const base = (over: Partial<CapacityRequest> = {}): CapacityRequest => ({
    org: "o",
    project: "P",
    projectId: "pid",
    teams: [team("a"), team("b")],
    ...over,
  });
  return {
    store,
    calls,
    wiqls,
    batches,
    base,
    advance: (ms: number) => void (clock += ms),
  };
}

describe("CapacityStore (035/FR-023)", () => {
  it("reads 2 requests per team and sprint, kept an hour, Refresh clears", async () => {
    const t = setup();
    const read = await t.store.read(t.base());
    expect(t.calls).toHaveLength(8); // 2 teams x 2 sprints x (page + days off)
    expect(read.pages.get("a/s2")?.capacity?.teamMembers.length).toBeGreaterThan(0);
    await t.store.read(t.base());
    expect(t.calls).toHaveLength(8);
    t.advance(HOUR + 1);
    await t.store.read(t.base());
    expect(t.calls).toHaveLength(16);
    t.store.clear();
    await t.store.read(t.base());
    expect(t.calls).toHaveLength(24);
  });

  it("an unreadable page gives nothing from it, a 404 is none", async () => {
    const { gateway } = makeGateway((url) =>
      url.pathname.endsWith("/capacities")
        ? { status: 500, body: { message: "boom" } }
        : { status: 404, body: {} },
    );
    const store = new CapacityStore(gateway);
    const read = await store.read({
      org: "o",
      project: "P",
      projectId: "p",
      teams: [
        { id: "a", name: "A", areas: [], pages: [{ id: "s" }], taskPaths: [], pastPaths: [] },
      ],
    });
    expect(read.pages.get("a/s")).toEqual({ teamDaysOff: [] });
  });

  it("Task hours: one WIQL per team, then one batch; no Remaining Work on Done tasks", async () => {
    const t = setup();
    const read = await t.store.read(
      t.base({
        teams: [{ ...t.base().teams[0]!, pages: [] }],
        tasks: {
          types: ["Task"],
          removedStates: ["Removed"],
          remainingField: "Custom.Remaining",
          activityField: "Custom.Activity",
        },
      }),
    );
    expect(t.calls).toHaveLength(2);
    expect(t.wiqls[0]).toContain("[System.WorkItemType] IN ('Task')");
    expect(t.wiqls[0]).toContain("[System.State] NOT IN ('Removed')");
    expect(t.wiqls[0]).toContain("[System.IterationPath] IN ('P\\Sprint 1', 'P\\Sprint 2')");
    expect(read.tasks.get("a")).toEqual([
      {
        id: 1,
        type: "Task",
        state: "To Do",
        sprint: "P\\Sprint 2",
        assignee: "ana-id",
        activity: "Design",
        remaining: 4,
      },
      {
        id: 2,
        type: "Task",
        state: "To Do",
        sprint: "P\\Sprint 2",
        activity: "Design",
        remaining: 4,
      },
      { id: 3, type: "Task", state: "Done", sprint: "P\\Sprint 1", activity: "Design" },
    ]);
  });

  it("velocity: Completed state names (never IN GROUP), totals per past sprint, held until the next sprint", async () => {
    const t = setup();
    const req = t.base({
      teams: [{ ...t.base().teams[0]!, pages: [] }],
      velocity: {
        types: ["Product Backlog Item"],
        completedStates: ["Done"],
        estimateField: "Custom.Estimate",
      },
    });
    const read = await t.store.read(req);
    expect(t.wiqls[0]).toContain("[System.State] IN ('Done')");
    expect(t.wiqls[0]).not.toContain("GROUP");
    expect(read.velocity.get("a")).toEqual([3]); // the Done item of Sprint 1, its estimate
    expect(t.calls).toHaveLength(2);
    t.advance(HOUR * 24);
    await t.store.read(req);
    expect(t.calls).toHaveLength(2);
    t.advance(HOUR * 24 + 1);
    await t.store.read(req);
    expect(t.calls).toHaveLength(3); // the query again; the held rows are not read again (036)
  });

  it("PBI assignees: one batch for the ids not held", async () => {
    const t = setup();
    const req = t.base({ teams: [], items: { ids: [1, 2] } });
    const read = await t.store.read(req);
    expect(read.items.get(1)).toEqual({ assignee: "ana-id" });
    expect(read.items.get(2)).toEqual({});
    await t.store.read({ ...req, items: { ids: [1, 2, 3] } });
    expect(t.batches.map((b) => b.ids)).toEqual([[1, 2], [3]]);
  });

  it("past sprints: the last 3, kept a day; fresh bypasses the cache", async () => {
    const t = setup();
    const r = { org: "o", project: "P", projectId: "pid" };
    const past = await t.store.readPast(r, "a", ["p0", "p1", "p2", "p3"]);
    expect([...past.keys()].sort()).toEqual(["p1", "p2", "p3"]);
    expect(t.calls).toHaveLength(3);
    t.advance(HOUR + 1);
    await t.store.readPast(r, "a", ["p0", "p1", "p2", "p3"]);
    expect(t.calls).toHaveLength(3);
    t.advance(24 * HOUR);
    await t.store.readPast(r, "a", ["p3"]);
    expect(t.calls).toHaveLength(4);
    await t.store.read(t.base({ teams: [{ ...t.base().teams[0]!, pages: [{ id: "s2" }] }] }));
    const before = t.calls.length;
    const fresh = await t.store.readFresh(r, "a", "s2");
    expect(t.calls).toHaveLength(before + 2);
    expect(fresh.capacity?.teamMembers.length).toBeGreaterThan(0);
    expect(fresh.teamDaysOff).toEqual([]);
  });

  it("asks nothing when the request names nothing", async () => {
    const t = setup();
    await t.store.read(t.base({ teams: [] }));
    expect(t.calls).toHaveLength(0);
  });
});
