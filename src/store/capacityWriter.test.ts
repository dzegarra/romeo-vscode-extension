import { beforeEach, describe, expect, it } from "vitest";
import { makeGateway, sentBody } from "../../test/support/fakeGateway";
import { parseDay } from "../core/planner/dates";
import type { CapacityDiff, EditSprint } from "../core/planner/people/memberEdits";
import { planUndo } from "../core/planner/undo";
import { resetRegistry } from "./data/dataLayer";
import { CapacityStore } from "./capacityStore";
import { CapacityWriter, samePerson } from "./capacityWriter";

beforeEach(resetRegistry);

const R = { org: "o", project: "P", projectId: "pid" };
type Entry = { activities: Record<string, number>; daysOff: { start: string; end: string }[] };

/** Team Sprint capacities by `team/sprint/person`; PATCH replaces the entry. `fail` answers a person with a status. */
function setup(
  state: Record<string, Entry>,
  fail: Record<string, number> = {},
  identities: Record<string, { displayName: string; uniqueName: string }> = {},
) {
  const patched: string[] = [];
  const bodies: unknown[] = [];
  const puts: string[][] = [];
  const calls: string[] = [];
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
    calls.push(`${init.method ?? "GET"} ${String(kind)}`);
    if (kind === "teamdaysoff") return { body: { daysOff: [] } };
    if (init.method === "PUT") {
      const prefix = `${team}/${sprint}/`;
      for (const k of Object.keys(state)) if (k.startsWith(prefix)) delete state[k];
      const body = sentBody<
        {
          teamMember: { id: string };
          activities: { name: string; capacityPerDay: number }[];
          daysOff: { start: string; end: string }[];
        }[]
      >(init);
      puts.push(body.map((b) => b.teamMember.id));
      for (const b of body)
        state[`${prefix}${b.teamMember.id}`] = {
          activities: Object.fromEntries(b.activities.map((a) => [a.name, a.capacityPerDay])),
          daysOff: b.daysOff,
        };
      return { body: { count: body.length, value: [] } };
    }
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
      return {
        body: {
          teamMember: { id: person, ...identities[person ?? ""] },
          activities: b.activities,
          daysOff: b.daysOff,
        },
      };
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
  return { writer, state, patched, bodies, puts, calls };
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
    const sprint = (sprintId: string, leftOut?: "noDates"): EditSprint => ({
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
      edits: { hours: { ana: { "A/s1": { Dev: 3, Design: 2 } } }, daysOff: {} },
      today: parseDay("2026-12-14")!,
    });
    expect(p.diffs.some((d) => d.personId === "ana" && !d.leftOut)).toBe(true);
    expect(p.leftOut).toEqual([]);
    expect(p.upToDate + p.diffs.length).toBe(2);
  });
});

describe("join and leave (FR-018)", () => {
  const sprint: EditSprint = {
    teamId: "A",
    sprintId: "s1",
    start: parseDay("2026-12-14")!,
    end: parseDay("2026-12-25")!,
    people: {},
  };
  const edits = (join: boolean) => ({
    sprintIds: () => ["s1"],
    edits: join
      ? { join: [{ personId: "cy", teamId: "A", fromSprintId: "s1", onlyThis: true }], leave: [] }
      : { join: [], leave: [{ personId: "bob", teamId: "A", fromSprintId: "s1" }] },
  });
  const base = {
    request: R,
    sprints: [sprint],
    edits: { hours: {}, daysOff: {} },
    today: parseDay("2026-12-14")!,
  };

  it("a join gives a diff from nothing: an entry at 0 h or the person's share", async () => {
    const { writer } = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const p = await writer.preview({
      ...base,
      edits: { hours: { cy: { "A/s1": { Dev: 3 } } }, daysOff: {} },
      membership: edits(true),
    });
    const d = p.diffs.find((x) => x.personId === "cy");
    expect(d?.old).toEqual({ activities: {}, daysOff: [] });
    expect(d?.new.activities).toEqual({ Dev: 3 });
    const none = await writer.preview({ ...base, membership: edits(true) });
    expect(none.diffs.find((x) => x.personId === "cy")?.new.activities).toEqual({ "": 0 });
  });

  it("a leave is a diff with remove; confirm puts the page back without the person", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }), "A/s1/bob": entry({ Dev: 4 }) });
    const p = await s.writer.preview({ ...base, membership: edits(false) });
    const d = p.diffs.find((x) => x.personId === "bob");
    expect(d).toMatchObject({ remove: true, new: { activities: {} } });
    const r = await s.writer.confirm({ request: R, diffs: [d!] });
    expect(r.written).toHaveLength(1);
    expect(s.puts).toEqual([["ana"]]);
    expect(s.state["A/s1/bob"]).toBeUndefined();
    expect(r.group.lines[0]?.new).toBe("(not taking part)");
    // Undo writes the entry back.
    const u = await s.writer.undo(R, r.group);
    expect(u.restored).toHaveLength(1);
    expect(s.state["A/s1/bob"]).toEqual(entry({ Dev: 4 }));
  });

  it("onProgress is called once per settled diff, removals included", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }), "A/s1/bob": entry({ Dev: 4 }) });
    const p = await s.writer.preview({ ...base, membership: edits(false) });
    const seen: string[] = [];
    await s.writer.confirm({
      request: R,
      diffs: p.diffs,
      onProgress: (d) => seen.push(d.personId),
    });
    expect(seen.sort()).toEqual(p.diffs.map((d) => d.personId).sort());
    expect(seen).toContain("bob");
  });

  it("undoing a join takes the person off the page again", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const join: CapacityDiff = {
      teamId: "A",
      sprintId: "s1",
      personId: "cy",
      old: { activities: {}, daysOff: [] },
      new: { activities: { Dev: 1 }, daysOff: [] },
    };
    const r = await s.writer.confirm({ request: R, diffs: [join] });
    expect(s.state["A/s1/cy"]).toEqual(entry({ Dev: 1 }));
    await s.writer.undo(R, r.group);
    expect(s.state["A/s1/cy"]).toBeUndefined();
    expect(s.puts).toEqual([["ana"]]);
  });
});

describe("removals are serialized per team sprint", () => {
  it("two undone joins in one sprint do not put back each other's entry", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const joins = ["cy", "di"].map((personId): CapacityDiff => ({
      teamId: "A",
      sprintId: "s1",
      personId,
      old: { activities: {}, daysOff: [] },
      new: { activities: { Dev: 1 }, daysOff: [] },
    }));
    const r = await s.writer.confirm({ request: R, diffs: joins });
    expect(r.written).toHaveLength(2);
    const u = await s.writer.undo(R, r.group);
    expect(u.restored).toHaveLength(2);
    expect(Object.keys(s.state)).toEqual(["A/s1/ana"]);
    expect(s.puts.at(-1)).toEqual(["ana"]);
  });
});

describe("days off (FR-009, FR-010)", () => {
  it("previews a typed range, names the part beyond the last sprint and writes it in the PATCH", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const sprint: EditSprint = {
      teamId: "A",
      sprintId: "s1",
      start: parseDay("2026-12-14")!,
      end: parseDay("2026-12-25")!,
      people: {},
    };
    const p = await s.writer.preview({
      request: R,
      sprints: [sprint],
      edits: { hours: {}, daysOff: { ana: [{ start: "2026-12-24", end: "2026-12-30" }] } },
      today: parseDay("2026-12-14")!,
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

describe("applied again (SC-003)", () => {
  it("after a write, the same edits over the read-back values give no diffs and write nothing", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2, Design: 2 }) });
    const sprint: EditSprint = {
      teamId: "A",
      sprintId: "s1",
      start: parseDay("2026-12-14")!,
      end: parseDay("2026-12-25")!,
      people: {},
    };
    const input = {
      request: R,
      sprints: [sprint],
      edits: {
        hours: { ana: { "A/s1": { Dev: 3.5, Design: 1 } } },
        daysOff: { ana: [{ start: "2026-12-24", end: "2026-12-25" }] },
      },
      today: parseDay("2026-12-14")!,
    };
    const first = await s.writer.preview(input);
    expect(first.diffs).toHaveLength(1);
    await s.writer.confirm({ request: R, diffs: first.diffs });
    expect(s.patched).toEqual(["A/s1/ana"]);
    const again = await s.writer.preview(input);
    expect(again.diffs).toEqual([]);
    expect(again.upToDate).toBe(1);
    await s.writer.confirm({ request: R, diffs: again.diffs });
    expect(s.patched).toEqual(["A/s1/ana"]);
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

describe("write (051/FR-010, FR-011, FR-016)", () => {
  const sp = (sprintId: string, people: EditSprint["people"], teamId = "A"): EditSprint => ({
    teamId,
    sprintId,
    start: parseDay("2026-12-14")!,
    end: parseDay("2026-12-25")!,
    people,
  });
  const held = (n: number) => ({ activities: { Dev: n }, daysOff: [] });
  const counts = (calls: string[]) => ({
    gets: calls.filter((c) => c.startsWith("GET")).length,
    writes: calls.filter((c) => !c.startsWith("GET")).length,
  });
  const today = parseDay("2026-12-14")!;
  const none = { hours: {}, daysOff: {}, join: [], leave: [] };

  it("one bar, one sprint: 2 reads + 1 write, one group, a page to hold", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const r = await s.writer.write({
      request: R,
      sprints: [sp("s1", { ana: held(2) })],
      edits: { ...none, hours: { ana: { "A/s1": { Dev: 5 } } } },
      base: { ana: { "A/s1": held(2) } },
      today,
    });
    expect(counts(s.calls)).toEqual({ gets: 2, writes: 1 });
    expect(r.results["ana|A|s1"]).toMatchObject({ status: "written" });
    expect(r.group.lines).toHaveLength(1);
    expect(r.pages[0]?.page.capacity?.teamMembers[0]?.activities).toEqual([
      { name: "Dev", capacityPerDay: 5 },
    ]);
  });

  it("three sprints: 6 reads + 3 writes", async () => {
    const s = setup({
      "A/s1/ana": entry({ Dev: 2 }),
      "A/s2/ana": entry({ Dev: 2 }),
      "A/s3/ana": entry({ Dev: 2 }),
    });
    const ids = ["s1", "s2", "s3"];
    await s.writer.write({
      request: R,
      sprints: ids.map((i) => sp(i, { ana: held(2) })),
      edits: {
        ...none,
        hours: { ana: Object.fromEntries(ids.map((i) => [`A/${i}`, { Dev: 4 }])) },
      },
      base: { ana: Object.fromEntries(ids.map((i) => [`A/${i}`, held(2)])) },
      today,
    });
    expect(counts(s.calls)).toEqual({ gets: 6, writes: 3 });
  });

  it("two teams, two sprints each: 8 reads + 4 writes", async () => {
    const state: Record<string, Entry> = {};
    const sprints: EditSprint[] = [];
    const hours: Record<string, { Dev: number }> = {};
    const base: Record<string, ReturnType<typeof held>> = {};
    for (const t of ["A", "B"])
      for (const i of ["s1", "s2"]) {
        state[`${t}/${i}/ana`] = entry({ Dev: 2 });
        sprints.push(sp(i, { ana: held(2) }, t));
        hours[`${t}/${i}`] = { Dev: 3 };
        base[`${t}/${i}`] = held(2);
      }
    const s = setup(state);
    await s.writer.write({
      request: R,
      sprints,
      edits: { ...none, hours: { ana: hours } },
      base: { ana: base },
      today,
    });
    expect(counts(s.calls)).toEqual({ gets: 8, writes: 4 });
  });

  it("a person changed meanwhile is not written; the result carries the values read", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 7 }), "A/s1/bob": entry({ Dev: 2 }) });
    const r = await s.writer.write({
      request: R,
      sprints: [sp("s1", { ana: held(2), bob: held(2) })],
      edits: { ...none, hours: { ana: { "A/s1": { Dev: 5 } }, bob: { "A/s1": { Dev: 5 } } } },
      base: { ana: { "A/s1": held(2) }, bob: { "A/s1": held(2) } },
      today,
    });
    expect(r.results["ana|A|s1"]).toEqual({ status: "conflict", now: held(7) });
    expect(r.results["bob|A|s1"]).toMatchObject({ status: "written" });
    expect(s.patched).toEqual(["A/s1/bob"]);
    expect(s.state["A/s1/ana"]).toEqual(entry({ Dev: 7 }));
    expect(counts(s.calls)).toEqual({ gets: 2, writes: 1 });
  });

  it("a join and its hours in one write: the entry gets the hours, not 0", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const r = await s.writer.write({
      request: R,
      sprints: [sp("s1", {})],
      edits: {
        ...none,
        hours: { bob: { "A/s1": { Dev: 3 } } },
        join: [{ personId: "bob", teamId: "A", fromSprintId: "s1", onlyThis: true }],
      },
      base: {},
      membership: {
        edits: {
          join: [{ personId: "bob", teamId: "A", fromSprintId: "s1", onlyThis: true }],
          leave: [],
        },
        sprintIds: () => ["s1"],
      },
      today,
    });
    expect(r.results["bob|A|s1"]).toMatchObject({ status: "written" });
    expect(s.state["A/s1/bob"]).toEqual(entry({ Dev: 3 }));
  });

  it("a joined person is held with the identity Azure DevOps answered, never the id as a name", async () => {
    const bob = { displayName: "Bob Diaz", uniqueName: "bob@example.com" };
    const join = [{ personId: "bob", teamId: "A", fromSprintId: "s1", onlyThis: true }];
    for (const [identities, expected] of [
      [{ bob }, { id: "bob", ...bob }],
      [{}, { id: "bob", displayName: "" }],
    ] as const) {
      const s = setup({ "A/s1/ana": entry({ Dev: 2 }) }, {}, identities);
      const r = await s.writer.write({
        request: R,
        sprints: [sp("s1", {})],
        edits: { ...none, join },
        base: {},
        membership: { edits: { join, leave: [] }, sprintIds: () => ["s1"] },
        today,
      });
      const members = r.pages[0]?.page.capacity?.teamMembers.map((m) => m.teamMember);
      expect(members?.find((m) => m.id === "bob")).toEqual(expected);
    }
  });

  it("undoing a leave holds the person with their identity, not the id as a name", async () => {
    const bob = { displayName: "Bob Diaz", uniqueName: "bob@example.com" };
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }), "A/s1/bob": entry({ Dev: 2 }) }, {}, { bob });
    const leave = [{ personId: "bob", teamId: "A", fromSprintId: "s1" }];
    const r = await s.writer.write({
      request: R,
      sprints: [sp("s1", {})],
      edits: { ...none, leave },
      base: {},
      membership: { edits: { join: [], leave }, sprintIds: () => ["s1"] },
      today,
    });
    const u = await s.writer.undo(R, r.group);
    expect(u.restored).toHaveLength(1);
    const members = u.pages[0]?.page.capacity?.teamMembers.map((m) => m.teamMember);
    expect(members?.find((m) => m.id === "bob")).toEqual({ id: "bob", ...bob });
  });

  it("hours for a person not on the sprint are a failure, not a silent no-op", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) });
    const r = await s.writer.write({
      request: R,
      sprints: [sp("s1", {})],
      edits: { ...none, hours: { bob: { "A/s1": { Dev: 3 } } } },
      base: {},
      today,
    });
    expect(r.results["bob|A|s1"]).toMatchObject({ status: "failed" });
    expect(s.patched).toEqual([]);
  });

  it("a failed PATCH is reported per key and the group fails", async () => {
    const s = setup({ "A/s1/ana": entry({ Dev: 2 }) }, { "A/s1/ana": 400 });
    const r = await s.writer.write({
      request: R,
      sprints: [sp("s1", { ana: held(2) })],
      edits: { ...none, hours: { ana: { "A/s1": { Dev: 5 } } } },
      base: { ana: { "A/s1": held(2) } },
      today,
    });
    expect(r.results["ana|A|s1"]?.status).toBe("failed");
    expect(r.group.lines).toHaveLength(0);
    expect(r.group.error).toBeDefined();
  });
});
