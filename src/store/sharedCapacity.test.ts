import { beforeEach, describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../test/support/fakeGateway";
import { parseDay } from "../core/planner/dates";
import type { ChangeGroup, PlannerHostMessage } from "../webview/plannerProtocol";
import { resetRegistry } from "./data/dataLayer";
import { CapacityStore } from "./capacityStore";
import { CapacityWriter } from "./capacityWriter";
import { SharedCapacity } from "./sharedCapacity";
import type { SharedSettings } from "../core/planner/people/settings";
import { unitsOf } from "../core/planner/people/units";
import type { SharedBase } from "./plannerStore";

beforeEach(resetRegistry);

function setup(
  extra: {
    after?: SharedBase["sprints"];
    members?: Record<string, string[]>;
    names?: Record<string, string>;
    photos?: Record<string, string>;
    noPlan?: boolean;
    /** A second team in the release, after Team A. */
    teamB?: boolean;
  } = {},
) {
  const state: Record<string, { name: string; capacityPerDay: number }[]> = {
    ana: [{ name: "Dev", capacityPerDay: 2 }],
  };
  const patched: string[] = [];
  let reads = 0;
  const { gateway } = makeGateway((url, init) => {
    if (init.method !== "PATCH") reads++;
    const path = url.pathname;
    if (path.endsWith("/teamdaysoff")) return { body: { daysOff: [] } };
    if (init.method === "PATCH") {
      const person = path.split("/").pop() ?? "";
      state[person] = sentBody<{ activities: { name: string; capacityPerDay: number }[] }>(
        init,
      ).activities;
      patched.push(person);
      return { body: {} };
    }
    return {
      body: {
        teamMembers: Object.entries(state).map(([id, activities]) => ({
          teamMember: { id, displayName: `${id} (read)` },
          activities,
          daysOff: [],
        })),
      },
    };
  });
  const store = new CapacityStore(gateway);
  const settings: SharedSettings = { repeatModifier: "ctrl" };
  const groups: ChangeGroup[] = [];
  const written: string[] = [];
  const posted: PlannerHostMessage[] = [];
  const base: SharedBase = {
    request: { org: "o", project: "P", projectId: "pid" },
    today: parseDay("2026-12-14")!,
    sprints: [
      {
        teamId: "A",
        teamName: "Team A",
        sprintId: "s1",
        name: "Sprint 1",
        path: "P\\Sprint 1",
        start: parseDay("2026-12-14")!,
        end: parseDay("2026-12-25")!,
        workingDays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
      },
    ],
    ...(extra.after ? { after: extra.after } : {}),
    personName: (k) => k,
    units: unitsOf(undefined),
  };
  if (extra.teamB)
    base.sprints.push({ ...base.sprints[0]!, teamId: "B", teamName: "Team B", wholeRelease: true });
  const shared = new SharedCapacity({
    base: () => (extra.noPlan ? undefined : base),
    store,
    writer: new CapacityWriter(gateway, store, { now: () => 5, newId: () => "g" }),
    record: (g) => {
      const i = groups.findIndex((x) => x.id === g.id);
      if (i >= 0) groups[i] = g;
      else groups.push(g);
      return Promise.resolve();
    },
    group: (id) => groups.find((g) => g.id === id),
    post: (m) => posted.push(m),
    settings: () => settings,
    afterWrite: () => written.push("rebuilt"),
    ...(extra.members
      ? {
          members: (_request: SharedBase["request"], teamId: string) => {
            const list = extra.members?.[teamId];
            return list
              ? Promise.resolve({
                  members: list,
                  names: extra.names ?? {},
                  ...(extra.photos ? { photos: extra.photos } : {}),
                })
              : Promise.reject(new Error("forbidden"));
          },
        }
      : {}),
  });
  return {
    shared,
    posted,
    groups,
    patched,
    state,
    written,
    settings,
    store,
    request: base.request,
    reads: () => reads,
  };
}

const edits = {
  hours: { ana: { "A/s1": { Dev: 5 } } },
  daysOff: {},
  join: [],
  leave: [],
};

describe("SharedCapacity (045)", () => {
  it("sharedNeeded answers sharedData with the sprint's capacity", async () => {
    const t = setup();
    await t.shared.data();
    const m = t.posted[0];
    expect(m).toMatchObject({ type: "sharedData", sprints: [{ sprintId: "s1" }] });
    expect(m?.type === "sharedData" && m.capacities[0]?.people["ana"]?.activities).toEqual({
      Dev: 2,
    });
  });

  it("sharedData carries the two settings, and a change sends the data again (FR-021)", async () => {
    const t = setup();
    // Not opened yet: a change sends nothing.
    await t.shared.settingsChanged();
    expect(t.posted).toEqual([]);
    await t.shared.data();
    expect(t.posted[0]).toMatchObject({ dailyTarget: 8, repeatModifier: "ctrl" });
    t.settings.repeatModifier = "alt";
    await t.shared.settingsChanged();
    expect(t.posted[1]).toMatchObject({
      type: "sharedData",
      dailyTarget: 8,
      repeatModifier: "alt",
    });
  });

  it("a team whose members cannot be read is absent, not empty; the other keeps its own (060 FR-010)", async () => {
    const t = setup({ teamB: true, members: { A: ["ana"] } });
    await t.shared.data();
    const m = t.posted[0];
    expect(m?.type === "sharedData" && m.members).toEqual({ A: ["ana"] });
    expect(m?.type === "sharedData" && m.sprints[1]?.wholeRelease).toBe(true);
  });

  it("sharedData carries the members and the sprint after the release", async () => {
    const t = setup({
      members: { A: ["ana", "bo"] },
      names: { bo: "Bo Diaz" },
      photos: { bo: "aad.bo" },
      after: [
        {
          teamId: "A",
          teamName: "Team A",
          sprintId: "",
          name: "Sprint 2",
          path: "P\\Sprint 2",
          start: parseDay("2027-01-04")!,
          end: parseDay("2027-01-15")!,
          workingDays: ["monday"],
        },
      ],
    });
    await t.shared.data();
    const m = t.posted[0];
    expect(m?.type === "sharedData" && m.members).toEqual({ A: ["ana", "bo"] });
    // A member with no entry gets the team member's name; one with an entry, the read's.
    expect(m?.type === "sharedData" && m.names).toEqual({ bo: "Bo Diaz", ana: "ana (read)" });
    expect(m?.type === "sharedData" && m.photos).toEqual({ bo: "aad.bo" });
    expect(m?.type === "sharedData" && m.sprints.map((s) => s.name)).toEqual([
      "Sprint 1",
      "Sprint 2",
    ]);
    // The sprint after the release is told apart (060/FR-008).
    expect(m?.type === "sharedData" && m.sprints.map((s) => s.afterRelease ?? false)).toEqual([
      false,
      true,
    ]);
  });

  it("a join and a leave in the edits are written as an entry from nothing and a removal", async () => {
    const t = setup();
    await t.shared.write(
      1,
      {
        ...edits,
        hours: {},
        join: [{ personId: "cy", teamId: "A", fromSprintId: "s1", onlyThis: false }],
        leave: [{ personId: "ana", teamId: "A", fromSprintId: "s1" }],
      },
      {},
    );
    const m = t.posted.find((x) => x.type === "sharedWritten");
    expect(m?.type === "sharedWritten" && m.written.sort()).toEqual(["ana|A|s1", "cy|A|s1"]);
  });

  it("the group names a person with no entry yet by the team member's name, not the id", async () => {
    const t = setup({ members: { A: ["ana", "bo"] }, names: { bo: "Bo Diaz" } });
    await t.shared.data();
    await t.shared.write(
      1,
      {
        ...edits,
        hours: {},
        join: [{ personId: "bo", teamId: "A", fromSprintId: "s1", onlyThis: false }],
      },
      {},
    );
    expect(t.groups[0]?.title).toBe("Capacity · Bo Diaz");
    expect(t.groups[0]?.lines[0]?.capacity?.personName).toBe("Bo Diaz");
  });

  it("writes, holds the page, records one group, answers; undo restores", async () => {
    const t = setup();
    await t.shared.write(7, edits, { ana: { "A/s1": { activities: { Dev: 2 }, daysOff: [] } } });
    const m = t.posted.find((x) => x.type === "sharedWritten");
    expect(m).toMatchObject({ seq: 7, written: ["ana|A|s1"], conflicts: [], failed: [] });
    expect(m?.type === "sharedWritten" && m.capacities[0]?.people["ana"]?.activities).toEqual({
      Dev: 5,
    });
    expect(t.state["ana"]).toEqual([{ name: "Dev", capacityPerDay: 5 }]);
    expect(t.groups).toHaveLength(1);
    expect(t.groups[0]?.title).toBe("Capacity · ana · Team A · Sprint 1");
    expect(t.written).toEqual(["rebuilt"]);
    // The page is held: the next read asks nothing.
    const reads = t.reads();
    await t.store.read({
      ...t.request,
      teams: [
        { id: "A", name: "A", areas: [], pages: [{ id: "s1" }], taskPaths: [], pastPaths: [] },
      ],
    } as never);
    expect(t.reads()).toBe(reads);
    expect(t.shared.owns("g")).toBe(true);
    const before = t.reads();
    await t.shared.undo("g");
    // Only the conflict-test read: the restored page is held, not read again.
    expect(t.reads() - before).toBe(2);
    expect(t.state["ana"]).toEqual([{ name: "Dev", capacityPerDay: 2 }]);
    expect(t.groups[0]?.state).toBe("undone");
    expect(t.written).toEqual(["rebuilt", "rebuilt"]);
  });

  it("a person changed in Azure DevOps meanwhile is a conflict with the values read, not written", async () => {
    const t = setup();
    await t.shared.write(2, edits, { ana: { "A/s1": { activities: { Dev: 9 }, daysOff: [] } } });
    const m = t.posted.find((x) => x.type === "sharedWritten");
    expect(m).toMatchObject({
      written: [],
      conflicts: [{ key: "ana|A|s1", now: { activities: { Dev: 2 } } }],
    });
    expect(t.patched).toEqual([]);
    expect(t.groups).toEqual([]);
    expect(t.written).toEqual([]);
  });

  it("with no plan loaded, a write is answered with an error, not left waiting", async () => {
    const t = setup({ noPlan: true });
    await t.shared.write(1, edits, {});
    expect(t.posted).toEqual([
      { type: "error", message: "Save could not start: the plan is not loaded." },
    ]);
  });
});
