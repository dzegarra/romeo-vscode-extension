import { beforeEach, describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../test/support/fakeGateway";
import { parseDay } from "../core/planner/dates";
import type { CapacityDiff, SplitSprint } from "../core/planner/people/sharedSplit";
import { planUndo } from "../core/planner/undo";
import { resetRegistry } from "./data/dataLayer";
import { CapacityStore } from "./capacityStore";
import { CapacityWriter, samePerson } from "./capacityWriter";

beforeEach(resetRegistry);

const R = { org: "o", project: "P", projectId: "pid" };
type Entry = { activities: Record<string, number>; daysOff: { start: string; end: string }[] };

/** Team Sprint capacities by `team/sprint/person`; PATCH replaces the entry. `fail` answers a person with a status. */
function setup(state: Record<string, Entry>, fail: Record<string, number> = {}) {
  const patched: string[] = [];
  const bodies: unknown[] = [];
  const { gateway } = makeGateway((url, init) => {
    const path = decodeURIComponent(url.pathname);
    const m =
      /\/([^/]+)\/_apis\/work\/teamsettings\/iterations\/([^/]+)\/(capacities|teamdaysoff)(?:\/(.+))?$/.exec(
        path,
      ) ??
      /\/([^/]+)\/([^/]+)\/_apis\/work\/teamsettings\/iterations\/([^/]+)\/(capacities|teamdaysoff)(?:\/(.+))?$/.exec(
        path,
      );
    if (!m) throw new Error(`unexpected ${path}`);
    const [team, sprint, kind, person] =
      m.length === 5 ? [m[1], m[2], m[3], m[4]] : [m[2], m[3], m[4], m[5]];
    if (kind === "teamdaysoff") return { body: { daysOff: [] } };
    if (init.method === "PATCH") {
      const key = `${team}/${sprint}/${person}`;
      if (fail[key])
        return fail[key] === 500
          ? {
              status: 500,
              body: {
                typeKey: "TeamSecurityException",
                message: "TF400491: User has no team write permissions.",
              },
            }
          : { status: 400, body: { message: "bad" } };
      patched.push(key);
      bodies.push(sentBody(init));
      const b = sentBody<{
        activities: { name: string; capacityPerDay: number }[];
        daysOff: { start: string; end: string }[];
      }>(init);
      state[key] = {
        activities: Object.fromEntries(b.activities.map((a) => [a.name, a.capacityPerDay])),
        daysOff: b.daysOff,
      };
      return { body: { teamMember: { id: person }, activities: b.activities, daysOff: b.daysOff } };
    }
    const prefix = `${team}/${sprint}/`;
    return {
      body: {
        teamMembers: Object.entries(state)
          .filter(([k]) => k.startsWith(prefix))
          .map(([k, e]) => ({
            teamMember: { id: k.slice(prefix.length) },
            // ADO returns the activities sorted by name.
            activities: Object.entries(e.activities)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([name, capacityPerDay]) => ({ name, capacityPerDay })),
            daysOff: e.daysOff,
          })),
      },
    };
  });
  const writer = new CapacityWriter(gateway, new CapacityStore(gateway), {
    now: () => 1000,
    newId: () => "g1",
  });
  return { writer, state, patched, bodies };
}

const entry = (activities: Record<string, number>): Entry => ({ activities, daysOff: [] });
const diff = (
  sprintId: string,
  personId: string,
  from: Record<string, number>,
  to: Record<string, number>,
): CapacityDiff => ({
  teamId: "A",
  sprintId,
  personId,
  old: { activities: from, daysOff: [] },
  new: { activities: to, daysOff: [] },
});

describe("preview (FR-011)", () => {
  it("reads fresh, counts the up to date ones and lists what is left out", async () => {
    // Read fresh: the people of the sprint are those of the answer, not of the input.
    const { writer } = setup({
      "A/s1/ana": entry({ Dev: 2, Design: 2 }),
      "A/s1/bob": entry({ Dev: 4 }),
    });
    const sprint = (sprintId: string, leftOut?: "noDates"): SplitSprint => ({
      teamId: "A",
      sprintId,
      start: parseDay("2026-12-14")!,
      end: parseDay("2026-12-25")!,
      people: {},
      ...(leftOut ? { leftOut } : {}),
    });
    const p = await writer.preview({
      request: R,
      sprints: [sprint("s1"), sprint("s2", "noDates")],
      periods: { ana: [{ start: "2026-12-14", end: "2026-12-25", hours: { Dev: 3, Design: 2 } }] },
      today: parseDay("2026-12-14")!,
      to: parseDay("2026-12-25")!,
      demandKind: "taskHours",
    });
    expect(p.demandKind).toBe("taskHours");
    expect(p.diffs.some((d) => d.personId === "ana" && !d.leftOut)).toBe(true);
    expect(p.leftOut).toEqual([]);
    expect(p.upToDate + p.diffs.length).toBe(2);
  });
});

describe("days off (FR-009, FR-010)", () => {
  it("previews a typed range, names the part beyond the last sprint and writes it in the PATCH", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const sprint: SplitSprint = {
      teamId: "A",
      sprintId: "s1",
      start: parseDay("2026-12-14")!,
      end: parseDay("2026-12-25")!,
      people: {},
    };
    const p = await s.writer.preview({
      request: R,
      sprints: [sprint],
      periods: {},
      daysOff: { ana: [{ start: "2026-12-24", end: "2026-12-30" }] },
      today: parseDay("2026-12-14")!,
      to: parseDay("2026-12-25")!,
    });
    expect(p.diffs).toHaveLength(1);
    expect(p.diffs[0]!.new.daysOff).toEqual([{ start: "2026-12-24", end: "2026-12-25" }]);
    expect(p.daysOffBeyond).toEqual([
      { personId: "ana", teamId: "A", range: { start: "2026-12-26", end: "2026-12-30" } },
    ]);
    await s.writer.confirm({ request: R, diffs: p.diffs });
    expect(s.state["A/s1/ana"]!.daysOff).toEqual([{ start: "2026-12-24", end: "2026-12-25" }]);
  });
});

describe("confirm (FR-012, FR-013)", () => {
  it("skips a conflict, writes the other and records a partial group", async () => {
    const s = setup({
      "A/s1/ana": entry({ Dev: 2, Design: 2 }),
      "A/s2/ana": entry({ Dev: 9 }), // changed meanwhile
    });
    const r = await s.writer.confirm({
      request: R,
      diffs: [
        diff("s1", "ana", { Design: 2, Dev: 2 }, { Design: 3, Dev: 2 }),
        diff("s2", "ana", { Dev: 2 }, { Dev: 3 }),
      ],
    });
    expect(r.written.map((d) => d.sprintId)).toEqual(["s1"]);
    expect(r.conflicts.map((d) => d.sprintId)).toEqual(["s2"]);
    expect(s.patched).toEqual(["A/s1/ana"]);
    expect(s.bodies[0]).toEqual({
      activities: [
        { name: "Design", capacityPerDay: 3 },
        { name: "Dev", capacityPerDay: 2 },
      ],
      daysOff: [],
    });
    expect(s.state["A/s2/ana"]).toEqual(entry({ Dev: 9 }));
    expect(r.group.state).toBe("partly");
    expect(r.group.error).toContain("changed in Azure DevOps meanwhile");
    expect(r.group.lines).toHaveLength(1);
    expect(r.group.lines[0]).toMatchObject({ id: 0, rev: 0, capacity: { sprintId: "s1" } });
  });

  it("writes nothing for an unchanged diff and an all-written group is applied", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const r = await s.writer.confirm({
      request: R,
      diffs: [diff("s1", "ana", { Dev: 2 }, { Dev: 2 }), diff("s1", "ana", { Dev: 2 }, { Dev: 5 })],
    });
    expect(s.patched).toEqual(["A/s1/ana"]);
    expect(r.group.state).toBe("applied");
    expect(r.group.error).toBeUndefined();
  });

  it("answers TF400491 as left out forbidden, other errors as failed", async () => {
    const s = setup(
      { "A/s1/ana": entry({ Dev: 2 }), "A/s2/ana": entry({ Dev: 2 }) },
      { "A/s1/ana": 500, "A/s2/ana": 400 },
    );
    const r = await s.writer.confirm({
      request: R,
      diffs: [diff("s1", "ana", { Dev: 2 }, { Dev: 3 }), diff("s2", "ana", { Dev: 2 }, { Dev: 3 })],
    });
    expect(r.leftOut.map((d) => [d.sprintId, d.leftOut])).toEqual([["s1", "forbidden"]]);
    expect(r.failed.map((f) => f.diff.sprintId)).toEqual(["s2"]);
    expect(r.written).toEqual([]);
    expect(r.group.lines).toEqual([]);
  });
});

describe("undo (FR-013)", () => {
  it("writes before back where the capacity still is after; a changed one is a conflict", async () => {
    const s = setup({
      "A/s1/ana": entry({ Dev: 2 }),
      "A/s2/ana": entry({ Dev: 2 }),
    });
    const done = await s.writer.confirm({
      request: R,
      diffs: [diff("s1", "ana", { Dev: 2 }, { Dev: 3 }), diff("s2", "ana", { Dev: 2 }, { Dev: 4 })],
    });
    expect(planUndo(done.group)).toEqual([]);
    // Someone changes s2 after us.
    s.state["A/s2/ana"] = entry({ Dev: 7 });
    const u = await s.writer.undo(R, done.group);
    expect(s.state["A/s1/ana"]).toEqual(entry({ Dev: 2 }));
    expect(s.state["A/s2/ana"]).toEqual(entry({ Dev: 7 }));
    expect(u.restored).toHaveLength(1);
    expect(u.conflicts).toHaveLength(1);
    expect(u.group.state).toBe("partly");
    expect(u.group.lines).toHaveLength(1);
    const again = await s.writer.undo(R, { ...u.group, lines: u.group.lines });
    expect(again.group.state).toBe("partly");
  });

  it("an undo with nothing in the way marks the group undone", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const done = await s.writer.confirm({
      request: R,
      diffs: [diff("s1", "ana", { Dev: 2 }, { Dev: 3 })],
    });
    const u = await s.writer.undo(R, done.group);
    expect(u.group.state).toBe("undone");
    expect(s.state["A/s1/ana"]).toEqual(entry({ Dev: 2 }));
  });
});

describe("samePerson", () => {
  it("ignores the order of activities and days off", () => {
    const a = {
      activities: { A: 1, B: 2 },
      daysOff: [
        { start: "1", end: "2" },
        { start: "3", end: "4" },
      ],
    };
    const b = {
      activities: { B: 2, A: 1 },
      daysOff: [
        { start: "3", end: "4" },
        { start: "1", end: "2" },
      ],
    };
    expect(samePerson(a, b)).toBe(true);
    expect(samePerson(a, { ...b, activities: { B: 2 } })).toBe(false);
  });
});
