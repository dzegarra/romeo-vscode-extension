import { describe, expect, it } from "vitest";
import { parseDay, type Day } from "../../core/planner/dates.ts";
import type { PeriodEdit } from "../../core/planner/people/sharedSplit.ts";
import { selectionOf } from "../components/SharedCapacity/model.ts";
import type { CapacityDiff } from "../../core/planner/people/sharedSplit.ts";
import {
  addDaysOff,
  applyEditsOf,
  applyLabelsOf,
  buildSharedModel,
  checkDaysOff,
  demandNote,
  removeDaysOff,
  sortedPreview,
  withMembership,
} from "./sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_DATA,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
} from "./sharedFixtures.ts";

const d = (iso: string): Day => parseDay(iso) as Day;
const model = (edits: Record<string, PeriodEdit[]> = {}) =>
  buildSharedModel({
    data: SHARED_DATA,
    today: SHARED_TODAY,
    releaseEnd: SHARED_RELEASE_END,
    releaseName: "R3",
    names: SHARED_NAMES,
    activities: SHARED_ACTIVITIES,
    edits,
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

  it("counts the people with holes and names the sprints (FR-020)", () => {
    const m = model();
    expect(m.unplanned).toBe(3);
    expect(person(m, "u3").holes.map((h) => h.text)).toEqual([
      "no hours · Iteration 15, Sprint 45",
    ]);
    expect(person(m, "u4").holes.map((h) => h.text)).toEqual([
      "no hours planned in R3 · select sprints to add hours",
    ]);
    expect(person(m, "you").holes).toEqual([]);
  });

  it("draws read hours solid with the teams' parts, proposals dashed", () => {
    const m = model();
    const you = person(m, "you");
    expect(you.blocks).toHaveLength(1);
    expect(you.blocks[0]).toMatchObject({ hours: 8, status: "ado" });
    expect(you.blocks[0]?.strip).toEqual([
      { team: "Team A", hours: 6 },
      { team: "Team B", hours: 2 },
    ]);
    expect(person(m, "u3").blocks.map((b) => b.status)).toEqual(["ado", "ado", "proposed"]);
  });

  it("shows days off, warning when only some teams have them", () => {
    const off = person(model(), "you").off;
    expect(off.map((o) => o.label)).toEqual(["Off", expect.stringContaining("off only in Team A")]);
    expect(off[1]?.warning).toBe(true);
  });

  it("an added period is an edited block inside the one it cuts, and a team sprint crossing it gets the average", () => {
    const edit: PeriodEdit = {
      kind: "add",
      start: "2027-01-04",
      end: "2027-01-15",
      hours: { Development: 3, Analysis: 1 },
    };
    const m = model({ u2: [edit] });
    const u2 = person(m, "u2");
    expect(u2.blocks.map((b) => [b.hours, b.status])).toEqual([
      [8, "ado"],
      [4, "edited"],
      [8, "ado"],
    ]);
    expect(m.periods["u2"]?.map((p) => p.edited ?? false)).toEqual([false, true, false]);
    const crossed = u2.gets.flatMap((g) => g.boxes).filter((b) => b.avg);
    expect(crossed.length).toBeGreaterThan(0);
    expect(crossed[0]?.title).toMatch(/crosses .*days at .* h, so .* h\/day is written/);
  });

  it("a change edits the period's hours and a remove gives its days back", () => {
    const add: PeriodEdit = {
      kind: "add",
      start: "2027-01-04",
      end: "2027-01-15",
      hours: { Development: 3, Analysis: 1 },
    };
    const changed = person(
      model({ u2: [add, { kind: "change", start: "2027-01-04", hours: { Development: 2 } }] }),
      "u2",
    );
    expect(changed.blocks.map((b) => [b.hours, b.status])).toEqual([
      [8, "ado"],
      [2, "edited"],
      [8, "ado"],
    ]);
    const removed = person(model({ u2: [add, { kind: "remove", start: "2027-01-04" }] }), "u2");
    expect(removed.blocks.map((b) => [b.hours, b.status])).toEqual([[8, "ado"]]);
  });

  it("lists the activities of an opened person and counts the others", () => {
    const u2 = person(model(), "u2");
    expect(u2.activities.map((a) => a.label)).toEqual(["Development", "Analysis"]);
    expect(u2.moreActivities).toBe(3);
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

describe("selectionOf", () => {
  const snap = () => person(model(), "u2").snap;

  it("a click takes the sprint of the first team and says what the others do", () => {
    const sel = selectionOf(snap(), d("2027-01-20"), d("2027-01-20"));
    expect(sel).toMatchObject({ start: d("2027-01-18"), end: d("2027-01-29"), name: "Sprint 45" });
    expect(sel?.dates).toBe("Team A · Jan 18 – 29");
    expect(sel?.notes).toEqual(["Team B: Iteration 15 from Jan 18 (gets the average of its days)"]);
  });

  it("a drag across sprints, in either direction, snaps to their starts and ends", () => {
    const sel = selectionOf(snap(), d("2027-01-20"), d("2027-01-05"));
    expect(sel).toMatchObject({ start: d("2027-01-04"), end: d("2027-01-29") });
    expect(sel?.name).toBe("Sprint 44 – Sprint 45");
  });

  it("nothing before today", () => {
    expect(selectionOf(snap(), d("2026-12-08"), d("2026-12-08"), d("2027-01-04"))).toBeUndefined();
  });
});

describe("Apply dialog helpers", () => {
  const sprints = [
    {
      teamId: "A",
      teamName: "Team A",
      sprintId: "s2",
      name: "Sprint 2",
      start: 20 as Day,
      end: 30 as Day,
      workingDays: [],
    },
    {
      teamId: "A",
      teamName: "Team A",
      sprintId: "s1",
      name: "Sprint 1",
      start: 5 as Day,
      end: 15 as Day,
      workingDays: [],
    },
  ];
  const diff = (sprintId: string): CapacityDiff =>
    ({
      teamId: "A",
      sprintId,
      personId: "ana",
      old: { activities: {}, daysOff: [] },
      new: { activities: {}, daysOff: [] },
    }) as unknown as CapacityDiff;

  it("sorts the diffs by sprint date and names the ids", () => {
    const p = sortedPreview({ diffs: [diff("s2"), diff("s1")], leftOut: [], upToDate: 0 }, sprints);
    expect(p.diffs.map((d) => d.sprintId)).toEqual(["s1", "s2"]);
    const l = applyLabelsOf(sprints, { ana: "Ana" });
    expect([l.team("A"), l.sprint("A", "s1"), l.person("ana"), l.person("zed")]).toEqual([
      "Team A",
      "Sprint 1",
      "Ana",
      "zed",
    ]);
  });

  it("names what the demand was split by", () => {
    expect(demandNote("taskHours")).toContain("Task hours");
    expect(demandNote(undefined)).toBeUndefined();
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
    expect(you.off).toHaveLength(2);
    // Team A and Team B read nothing after Jan 29.
    expect(you.daysOffBeyond).toEqual([
      { team: "Team A", text: "Feb 8 – 16" },
      { team: "Team B", text: "Feb 8 – 16" },
    ]);
  });

  it("adds in date order and removes by index", () => {
    const a = { start: "2027-01-11", end: "2027-01-15" };
    const b = { start: "2026-12-24", end: "2027-01-01" };
    expect(addDaysOff([a], b)).toEqual([b, a]);
    expect(removeDaysOff([b, a], 0)).toEqual([a]);
    expect(removeDaysOff([b], 0)).toEqual([]);
  });

  it("sends the whole list of each edited person", () => {
    const m = model();
    expect(applyEditsOf(m).daysOff).toEqual({});
    expect(
      applyEditsOf(m, { you: [], u2: [{ start: "2027-01-04", end: "2027-01-05" }] }).daysOff,
    ).toEqual({
      you: [],
      u2: [{ start: "2027-01-04", end: "2027-01-05" }],
    });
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
  it("applyEditsOf carries the edits to the host", () => {
    const join = { personId: "new", onlyThis: false, ...edit };
    const leave = { personId: "u2", ...edit };
    const edits = applyEditsOf(model(), {}, { join: [join], leave: [leave] });
    expect(edits.join).toEqual([join]);
    expect(edits.leave).toEqual([leave]);
  });
});
