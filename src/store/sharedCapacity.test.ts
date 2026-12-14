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
    noPlan?: boolean;
  } = {},
) {
  const state: Record<string, { name: string; capacityPerDay: number }[]> = {
    ana: [{ name: "Dev", capacityPerDay: 2 }],
  };
  const patched: string[] = [];
  const { gateway } = makeGateway((url, init) => {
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
    afterWrite: () => written.push("cleared"),
    ...(extra.members
      ? { members: () => Promise.resolve({ members: extra.members!, names: extra.names ?? {} }) }
      : {}),
  });
  return { shared, posted, groups, patched, state, written, settings };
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

  it("sharedData carries the members and the sprint after the release", async () => {
    const t = setup({
      members: { A: ["ana", "bo"] },
      names: { bo: "Bo Diaz" },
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
    expect(m?.type === "sharedData" && m.sprints.map((s) => s.name)).toEqual([
      "Sprint 1",
      "Sprint 2",
    ]);
  });

  it("a join and a leave in the edits reach the preview as an entry from nothing and a removal", async () => {
    const t = setup();
    await t.shared.preview({
      ...edits,
      hours: {},
      join: [{ personId: "cy", teamId: "A", fromSprintId: "s1", onlyThis: false }],
      leave: [{ personId: "ana", teamId: "A", fromSprintId: "s1" }],
    });
    const preview = t.posted.find((m) => m.type === "applyPreview");
    const diffs = preview?.type === "applyPreview" ? preview.diffs : [];
    expect(diffs.find((d) => d.personId === "cy")).toMatchObject({ old: { activities: {} } });
    expect(diffs.find((d) => d.personId === "ana")).toMatchObject({ remove: true });
    expect(t.patched).toEqual([]);
  });

  it("previews without writing, confirm writes, records the group and answers; undo restores", async () => {
    const t = setup();
    await t.shared.preview(edits);
    const preview = t.posted.find((m) => m.type === "applyPreview");
    expect(preview).toBeDefined();
    expect(t.patched).toEqual([]);
    await t.shared.confirm();
    const result = t.posted.find((m) => m.type === "applyResult");
    expect(result?.type === "applyResult" && result.written.length).toBe(1);
    expect(t.posted.filter((m) => m.type === "applyProgress")).toEqual([
      {
        type: "applyProgress",
        teamId: expect.any(String),
        sprintId: expect.any(String),
        personId: "ana",
      },
    ]);
    expect(t.state["ana"]).toEqual([{ name: "Dev", capacityPerDay: 5 }]);
    expect(t.groups).toHaveLength(1);
    expect(t.written).toEqual(["cleared"]);
    expect(t.shared.owns("g")).toBe(true);
    await t.shared.undo("g");
    expect(t.state["ana"]).toEqual([{ name: "Dev", capacityPerDay: 2 }]);
    expect(t.groups[0]?.state).toBe("undone");
  });

  it("cancel drops the preview: confirm then does nothing", async () => {
    const t = setup();
    await t.shared.preview(edits);
    t.shared.cancel();
    await t.shared.confirm();
    expect(t.patched).toEqual([]);
    expect(t.posted.some((m) => m.type === "applyResult")).toBe(false);
  });

  it("with no plan loaded, Apply is answered with an error, not left waiting", async () => {
    const t = setup({ noPlan: true });
    await t.shared.preview(edits);
    expect(t.posted).toEqual([
      { type: "error", message: "Save could not start: the plan is not loaded." },
    ]);
  });
});
