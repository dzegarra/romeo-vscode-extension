import { describe, expect, it } from "vitest";
import { parseDay, type Day } from "../../core/planner/dates.ts";
import {
  addDaysOff,
  changeDaysOff,
  buildSharedModel,
  checkDaysOff,
  openWork,
  removeDaysOff,
  toggleDaysOff,
  withMembership,
} from "./sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_BUSY,
  SHARED_DATA,
  SHARED_KANBAN,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
  withHours,
} from "./sharedFixtures.ts";

const d = (iso: string): Day => parseDay(iso) as Day;
const model = () =>
  buildSharedModel({
    data: SHARED_DATA,
    today: SHARED_TODAY,
    releaseEnd: SHARED_RELEASE_END,
    releaseName: "R3",
    names: SHARED_NAMES,
    activities: SHARED_ACTIVITIES,
  });
const person = (m: ReturnType<typeof model>, id: string) => {
  const found = m.people.find((p) => p.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

describe("buildSharedModel", () => {
  it("starts at the current sprint, one ruler per cadence", () => {
    const m = model();
    expect(m.from).toBe(d("2026-12-07"));
    expect(m.to).toBe(d("2027-02-19"));
    expect(m.cadences.map((c) => c.teams)).toEqual([["Team A"], ["Team B"]]);
  });

  it("names a sprint two synced teams share by what their names have in common, as the Sprint timeline does", () => {
    const a = SHARED_DATA.sprints.filter((x) => x.teamId === "a");
    const b = a.map((x) => ({ ...x, teamId: "b", teamName: "Team B", name: `Web ${x.name}` }));
    const m = buildSharedModel({
      data: { ...SHARED_DATA, sprints: [...a, ...b] },
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
    });
    expect(m.cadences).toHaveLength(1);
    expect(m.cadences[0]?.sprints[0]?.label).toBe("Sprint 42");
    expect(m.cadences[0]?.sprints[0]?.names).toEqual(["Sprint 42", "Web Sprint 42"]);
    const c = a.map((x) => ({ ...x, teamId: "b", teamName: "Team B", name: `Apps ${x.name}` }));
    const n = buildSharedModel({
      data: { ...SHARED_DATA, sprints: [...a.map((x) => ({ ...x, name: `Web ${x.name}` })), ...c] },
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
    });
    expect(n.cadences[0]?.sprints[0]?.label).toBe("Sprint 42");
  });

  it("offers capacity on a sprint the person does not take part in: it joins that sprint (FR-018)", () => {
    const lane = person(model(), "u3").lanes.find((l) => l.teamId === "a");
    // Sprint 45 is read without User 3: Set capacity… joins it; Sprint 46 has no read at all.
    expect(lane?.bars.find((b) => b.sprintId === "45")).toMatchObject({
      empty: true,
      joins: true,
      title: "Sprint 45 · not taking part",
    });
    expect(lane?.bars.find((b) => b.sprintId === "46")).toMatchObject({ empty: true });
    expect(lane?.bars.find((b) => b.sprintId === "46")?.joins).toBeUndefined();
  });

  it("the team lane names the team's days off, not the sprints the person skips", () => {
    const m = buildSharedModel({
      data: {
        ...SHARED_DATA,
        teamDaysOff: [
          { teamId: "a", sprintId: "43", days: [{ start: "2026-12-24", end: "2026-12-26" }] },
          { teamId: "a", sprintId: "44", days: [{ start: "2027-01-04", end: "2027-01-04" }] },
        ],
      },
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
      activities: SHARED_ACTIVITIES,
    });
    const lanes = person(m, "u3").lanes;
    expect(lanes.find((l) => l.teamId === "a")?.part?.teamOff).toBe(
      "Team days off: Dec 24 – 26, Jan 4",
    );
    expect(lanes.find((l) => l.teamId === "b")?.part?.teamOff).toBe("Team days off: None");
  });

  it("draws a bar per working day with hours, stacked by activity, with the day's card (FR-001)", () => {
    const you = person(model(), "you");
    // Mon Dec 14: Team A 6 + Team B 2 in Development.
    const day = you.days.find((b) => b.day === d("2026-12-14"));
    expect(day).toMatchObject({ total: 8, label: "Mon Dec 14" });
    expect(day?.segments).toEqual([{ key: "Development", hours: 8 }]);
    expect(day?.card.teams.map((r) => [r.team, r.hours])).toEqual([
      ["Team A", 6],
      ["Team B", 2],
    ]);
    expect(day?.card.activities).toEqual([{ key: "Development", hours: 8, edited: false }]);
    // No bar on a weekend; a day off has a card with no hours (Dec 24 on).
    expect(you.days.some((b) => b.day === d("2026-12-19"))).toBe(false);
    expect(you.days.find((b) => b.day === d("2026-12-25"))?.total).toBe(0);
  });

  it("gives a card to a day off and to a day with no hours, where the person takes part in a sprint", () => {
    const off = person(model(), "you").days.find((b) => b.day === d("2026-12-24"));
    expect(off).toMatchObject({ off: true, total: 0, segments: [] });
    const m = buildSharedModel({
      data: withHours(
        withHours(SHARED_DATA, "u3", "a", "42", { Development: 0 }),
        "u3",
        "b",
        "13",
        { Development: 0 },
      ),
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
      releaseName: "R3",
      names: SHARED_NAMES,
      activities: SHARED_ACTIVITIES,
    });
    const empty = person(m, "u3").days.find((b) => b.day === d("2026-12-16"));
    expect(empty?.total).toBe(0);
    expect(empty?.off).toBeUndefined();
    expect(empty?.card).toEqual({ activities: [], teams: [] });
    // No sprint of the person covers a weekend, nor Sprint 45 for User 3.
    expect(person(m, "u3").days.some((b) => b.day === d("2026-12-19"))).toBe(false);
    // The counts of days over and under ignore them.
    expect(person(m, "you").under).toBe(person(model(), "you").under);
  });

  it("a team day off in every sprint the person takes part in is a day off, not a hole", () => {
    const data = withHours(
      withHours(SHARED_DATA, "u3", "a", "42", { Development: 0 }),
      "u3",
      "b",
      "13",
      { Development: 0 },
    );
    const days = [{ start: "2026-12-16", end: "2026-12-16" }];
    const m = buildSharedModel({
      data: {
        ...data,
        teamDaysOff: [
          { teamId: "a", sprintId: "42", days },
          { teamId: "b", sprintId: "13", days },
        ],
      },
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
      releaseName: "R3",
      names: SHARED_NAMES,
      activities: SHARED_ACTIVITIES,
    });
    expect(person(m, "u3").days.find((b) => b.day === d("2026-12-16"))?.off).toBe(true);
  });

  it("counts the days over and under the target (FR-002)", () => {
    const m = model();
    expect(m.dailyTarget).toBe(8);
    expect(person(m, "you").over).toBe(0);
    expect(person(m, "you").under).toBe(5);
    expect(person(m, "u3").under).toBeGreaterThan(0);
    const busy = buildSharedModel({
      data: SHARED_BUSY,
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
      activities: SHARED_ACTIVITIES,
    });
    expect(person(busy, "u5").over).toBeGreaterThan(0);
    expect(person(busy, "u5").days.find((b) => b.day === d("2027-01-20"))?.total).toBe(18);
  });

  it("colours the activities in the process's order, all of them whatever is in use", () => {
    const m = model();
    expect(m.activities.map((a) => [a.key, a.colour])).toEqual(
      SHARED_ACTIVITIES.map((k, i) => [k, i]),
    );
  });

  it("draws a lane per team with a bar per team sprint (FR-003)", () => {
    const u2 = person(model(), "u2");
    expect(u2.lanes.map((l) => l.team)).toEqual(["Team A", "Team B"]);
    const a = u2.lanes[0];
    expect(a?.bars.map((b) => b.name)).toEqual([
      "Sprint 42",
      "Sprint 43",
      "Sprint 44",
      "Sprint 45",
      "Sprint 46",
    ]);
    expect(a?.bars[0]).toMatchObject({
      total: 5,
      segments: [
        { key: "Development", hours: 3 },
        { key: "Analysis", hours: 2 },
      ],
      edited: false,
      empty: false,
      past: false,
      end: d("2026-12-19"),
    });
    // Sprint 46 has no read capacity: "Set capacity…".
    expect(a?.bars[4]).toMatchObject({ empty: true, total: 0 });
  });

  it("marks past sprints and the typed ones (FR-003)", () => {
    const m = buildSharedModel({
      data: SHARED_DATA,
      today: d("2027-01-06"),
      releaseEnd: SHARED_RELEASE_END,
      activities: SHARED_ACTIVITIES,
      hoursEdits: { u2: { "a/44": { Development: 3, Analysis: 1, Testing: 1 } } },
    });
    const bars = person(m, "u2").lanes[0]?.bars ?? [];
    expect(bars.find((b) => b.sprintId === "44")).toMatchObject({ edited: true, total: 5 });
    expect(bars.find((b) => b.sprintId === "44")?.segments.map((g) => g.key)).toEqual([
      "Development",
      "Analysis",
      "Testing",
    ]);
    expect(bars.find((b) => b.sprintId === "43")?.past).toBe(true);
    expect(bars.find((b) => b.sprintId === "45")?.past).toBe(false);
    // The card marks the typed team and its activities.
    const day = person(m, "u2").days.find((b) => b.day === d("2027-01-14"));
    expect(day?.card.teams.find((r) => r.team === "Team A")?.edited).toBe(true);
    // Only the activities whose typed hours differ from the read ones (Development stays at 3).
    expect(day?.card.activities.filter((g) => g.edited).map((g) => g.key)).toEqual([
      "Analysis",
      "Testing",
    ]);
  });

  it("shows days off, warning when only some teams have them", () => {
    const off = person(model(), "you").off;
    expect(off.map((o) => o.range)).toEqual(["Dec 24 – Jan 1", "Jan 11 – 15"]);
    expect(off[0]?.warning).toBeUndefined();
    expect(off[0]?.title).toBe("Dec 24 – Jan 1 · days off");
    expect(off[1]?.warning).toBe(true);
    expect(off[1]?.problem).toBe("Off only in Team A. Saving adds it to Team B.");
    expect(off[1]?.cuts).toBe("Team A Sprint 44, Team B Iteration 15");
  });

  it("is empty with no sprint", () => {
    const m = buildSharedModel({
      data: { ...SHARED_DATA, sprints: [], capacities: [] },
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
    });
    expect(m.people).toEqual([]);
    expect(m.cadences).toEqual([]);
  });
});

describe("days off (T012)", () => {
  const withOff = (daysOff: Record<string, { start: string; end: string }[]>) =>
    buildSharedModel({
      data: SHARED_DATA,
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
      names: SHARED_NAMES,
      activities: SHARED_ACTIVITIES,
      daysOff,
    });

  it("lists the merged ranges read, the second in one team only", () => {
    const rows = person(model(), "you").daysOff;
    expect(rows.map((r) => [r.start, r.end])).toEqual([
      ["2026-12-24", "2027-01-01"],
      ["2027-01-11", "2027-01-15"],
    ]);
    expect(rows[0]?.warning).toBeUndefined();
    expect(rows[1]?.warning).toBe("only in Team A");
    expect(person(model(), "you").daysOffEdited).toBe(false);
  });

  it("a typed list replaces the ones read: no warning, bands follow, beyond named", () => {
    const list = addDaysOff([{ start: "2026-12-24", end: "2027-01-01" }], {
      start: "2027-02-08",
      end: "2027-02-16",
    });
    const you = person(withOff({ you: list }), "you");
    expect(you.daysOffEdited).toBe(true);
    expect(you.daysOff.map((r) => r.warning)).toEqual([undefined, undefined]);
    expect(you.off.filter((o) => o.status !== "removed")).toHaveLength(2);
    // Team A and Team B read nothing after Jan 29.
    expect(you.daysOffBeyond).toEqual([
      { team: "Team A", text: "Feb 8 – 16" },
      { team: "Team B", text: "Feb 8 – 16" },
    ]);
  });

  it("a typed list marks the bands added or changed, and the ones taken off", () => {
    const xmas = { start: "2026-12-24", end: "2027-01-01" };
    const off = person(
      withOff({ you: [xmas, { start: "2027-01-21", end: "2027-01-22" }] }),
      "you",
    ).off;
    expect(off.map((o) => [o.range, o.status, o.index])).toEqual([
      ["Dec 24 – Jan 1", undefined, 0],
      ["Jan 21 – 22", "edited", 1],
      ["Jan 11 – 15", "removed", undefined],
    ]);
    expect(off[2]?.title).toBe("Jan 11 – 15 · days off · removed, not saved");
  });

  it("names the part after a team's last sprint as the band's problem", () => {
    const off = person(withOff({ you: [{ start: "2027-02-08", end: "2027-02-16" }] }), "you").off;
    expect(off[0]?.warning).toBe(true);
    expect(off[0]?.problem).toContain("is after Team A's last sprint (Sprint 46): not written.");
  });

  it("changes a range by index; ranges that touch or overlap merge", () => {
    const a = { start: "2027-01-11", end: "2027-01-15" };
    const b = { start: "2027-01-20", end: "2027-01-22" };
    expect(changeDaysOff([a, b], 1, { start: "2027-01-16", end: "2027-01-22" })).toEqual([
      { start: "2027-01-11", end: "2027-01-22" },
    ]);
    expect(addDaysOff([a], { start: "2027-01-14", end: "2027-01-18" })).toEqual([
      { start: "2027-01-11", end: "2027-01-18" },
    ]);
  });

  it("adds in date order and removes by index", () => {
    const a = { start: "2027-01-11", end: "2027-01-15" };
    const b = { start: "2026-12-24", end: "2027-01-01" };
    expect(addDaysOff([a], b)).toEqual([b, a]);
    expect(removeDaysOff([b, a], 0)).toEqual([a]);
    expect(removeDaysOff([b], 0)).toEqual([]);
  });

  it("checks typed dates: end before start, parts beyond a team's last sprint", () => {
    expect(checkDaysOff(SHARED_DATA, "you", { start: "2027-01-06", end: "2026-12-22" }).error).toBe(
      "The end is before the start",
    );
    expect(checkDaysOff(SHARED_DATA, "you", { start: "", end: "" })).toEqual({ beyond: [] });
    expect(checkDaysOff(SHARED_DATA, "you", { start: "2026-12-22", end: "2027-01-06" })).toEqual({
      beyond: [],
    });
    expect(
      checkDaysOff(SHARED_DATA, "you", { start: "2027-02-08", end: "2027-02-16" }).beyond,
    ).toEqual([
      "Feb 8 – 16 is after Team A's last sprint: not written",
      "Feb 8 – 16 is after Team B's last sprint: not written",
    ]);
  });
});

describe("join and leave (FR-018)", () => {
  const edit = { teamId: "a", fromSprintId: "43" };
  it("withMembership shows a joined person at 0 h and takes a leaver off, from the sprint on", () => {
    const shown = withMembership(SHARED_DATA, {
      join: [{ personId: "new", onlyThis: true, ...edit }],
      leave: [{ personId: "u2", ...edit }],
    });
    const at = (id: string) => shown.capacities.find((c) => c.sprintId === id)!.people;
    expect(at("43")["new"]?.activities).toEqual({ "": 0 });
    expect(at("44")["new"]).toBeUndefined();
    expect(at("42")["u2"]).toBeDefined();
    expect(at("43")["u2"]).toBeUndefined();
    expect(at("44")["u2"]).toBeUndefined();
  });
});

describe("toggleDaysOff", () => {
  const list = [{ start: "2027-01-11", end: "2027-01-15" }];
  it("changes nothing with no toggles", () => {
    expect(toggleDaysOff(list, [])).toEqual(list);
  });
  it("splits a range at a day inside it", () => {
    expect(toggleDaysOff(list, ["2027-01-13"])).toEqual([
      { start: "2027-01-11", end: "2027-01-12" },
      { start: "2027-01-14", end: "2027-01-15" },
    ]);
  });
  it("shrinks a range at its first or last day", () => {
    expect(toggleDaysOff(list, ["2027-01-11", "2027-01-15"])).toEqual([
      { start: "2027-01-12", end: "2027-01-14" },
    ]);
  });
  it("extends a range with a free day next to it, and adds a lone one", () => {
    expect(toggleDaysOff(list, ["2027-01-16", "2027-01-20"])).toEqual([
      { start: "2027-01-11", end: "2027-01-16" },
      { start: "2027-01-20", end: "2027-01-20" },
    ]);
  });
  it("joins two ranges when the day between is toggled on", () => {
    const two = [
      { start: "2027-01-11", end: "2027-01-12" },
      { start: "2027-01-14", end: "2027-01-15" },
    ];
    expect(toggleDaysOff(two, ["2027-01-13"])).toEqual(list);
  });
  it("removes a range when all its days are toggled", () => {
    expect(
      toggleDaysOff(list, ["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15"]),
    ).toEqual([]);
  });
});

const build = (
  data: Parameters<typeof buildSharedModel>[0]["data"],
  work?: { personId: string; team: string }[],
) =>
  buildSharedModel({
    data,
    today: SHARED_TODAY,
    releaseEnd: SHARED_RELEASE_END,
    names: SHARED_NAMES,
    activities: SHARED_ACTIVITIES,
    ...(work ? { work } : {}),
  });

describe("release-long teams (060/FR-006)", () => {
  const long = SHARED_KANBAN.sprints.filter((s) => s.wholeRelease);
  const rest = SHARED_DATA.sprints;

  it("starts at the other teams' current sprint and cuts the earlier bar there", () => {
    const m = build(SHARED_KANBAN);
    expect(m.from).toBe(d("2026-12-07"));
    const bar = person(m, "u6").lanes[0]?.bars[0];
    // The bar keeps its own days; only where it is drawn from moves.
    expect(bar).toMatchObject({
      start: d("2026-10-05"),
      end: d("2027-01-30"),
      drawnFrom: d("2026-12-07"),
    });
    expect(person(m, "u2").lanes[0]?.bars[0]?.drawnFrom).toBeUndefined();
    expect(person(m, "u6").days[0]?.day).toBe(d("2026-12-07"));
  });

  it("cuts an empty bar too", () => {
    const bar = person(build(SHARED_KANBAN), "u7").lanes[0]?.bars[0];
    expect(bar).toMatchObject({ empty: true, drawnFrom: d("2026-12-07") });
  });

  it("starts today when only release-long sprints are current", () => {
    const m = build({ ...SHARED_KANBAN, sprints: long });
    expect(m.from).toBe(SHARED_TODAY);
    const later = build({
      ...SHARED_KANBAN,
      sprints: [...long, ...rest.filter((s) => s.start > SHARED_TODAY)],
    });
    expect(later.from).toBe(SHARED_TODAY);
  });

  it("with no release-long team, starts at the first upcoming sprint as before", () => {
    const m = build({ ...SHARED_DATA, sprints: rest.filter((s) => s.start > SHARED_TODAY) });
    expect(m.from).toBe(d("2026-12-21"));
    expect(person(m, "u2").lanes[0]?.bars[0]?.drawnFrom).toBeUndefined();
  });
});

describe("assignees (060/FR-007–FR-010)", () => {
  const laneTeams = (m: ReturnType<typeof model>, id: string) =>
    person(m, id).lanes.map((l) => [l.teamId, l.part?.notMember ?? false]);

  it("lists an assignee who is no member and has no hours, with Set capacity…", () => {
    const m = build(SHARED_DATA, [{ personId: "u9", team: "Team A" }]);
    expect(laneTeams(m, "u9")).toEqual([["a", true]]);
    const bars = person(m, "u9").lanes[0]?.bars ?? [];
    expect(bars.length).toBeGreaterThan(0);
    expect(bars.every((b) => b.empty)).toBe(true);
  });

  it("marks only the lane of the team the person is no member of", () => {
    const data = { ...SHARED_DATA, members: { a: ["m"], b: [] } };
    const m = build(data, [{ personId: "m", team: "Team B" }]);
    expect(laneTeams(m, "m")).toEqual([
      ["a", false],
      ["b", true],
    ]);
  });

  it("says nothing of membership when the team's members were not read", () => {
    const data = { ...SHARED_DATA, members: { b: [] } };
    const m = build(data, [{ personId: "u9", team: "Team A" }]);
    expect(laneTeams(m, "u9")).toEqual([["a", false]]);
  });

  it("keeps a person with hours listed without work, still marked", () => {
    const data = withHours(SHARED_DATA, "u9", "a", "44", { Development: 4 });
    expect(laneTeams(build(data), "u9")).toEqual([["a", true]]);
  });

  it("gives no lane for a team with no current or future sprint in the release", () => {
    const after = SHARED_DATA.sprints.map((s) =>
      s.teamId === "b" ? { ...s, afterRelease: true as const } : s,
    );
    const m = build({ ...SHARED_DATA, sprints: after }, [
      { personId: "u9", team: "Team B" },
      { personId: "u8", team: "Nobody" },
    ]);
    expect(m.people.map((p) => p.id)).not.toContain("u9");
    expect(m.people.map((p) => p.id)).not.toContain("u8");
    expect(person(m, "u2").lanes.map((l) => l.teamId)).toEqual(["a"]);
  });
});

describe("openWork", () => {
  const item = (over: object) => ({
    level: "requirement" as const,
    category: "InProgress" as const,
    lane: "Team A",
    assignee: { key: "u9", name: "User 9" },
    ...over,
  });

  it("takes the assignees of the open PBIs and Bugs of planner teams, once each", () => {
    expect(
      openWork([
        item({}),
        item({ level: "bug", category: "Proposed" }),
        item({ level: "card", assignee: { key: "f", name: "F" } }),
        item({ category: "Completed", assignee: { key: "d", name: "D" } }),
        item({ outside: true, assignee: { key: "o", name: "O" } }),
        item({ lane: undefined, assignee: { key: "n", name: "N" } }),
        item({ assignee: undefined }),
      ]),
    ).toEqual({ work: [{ personId: "u9", team: "Team A" }], names: { u9: "User 9" } });
  });
});

describe("ranges being added (061)", () => {
  it("shows them on the person's row as edited days off, beside the ones read", () => {
    const model = buildSharedModel({
      data: SHARED_DATA,
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
      adding: { you: [{ start: "2026-12-18", end: "2026-12-18" }] },
    });
    const you = model.people.find((p) => p.id === "you")!;
    expect(you.daysOff.map((r) => r.start)).toContain("2026-12-18");
    expect(you.daysOff.map((r) => r.start)).toContain("2026-12-24");
    expect(you.off.filter((o) => o.status === "edited").map((o) => o.from)).toEqual(["2026-12-18"]);
    expect(you.off.some((o) => o.status === "removed")).toBe(false);
  });
});
