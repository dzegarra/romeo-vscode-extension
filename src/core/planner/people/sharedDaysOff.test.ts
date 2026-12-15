import { describe, expect, it } from "vitest";
import { parseDay } from "../dates";
import {
  cutRange,
  daysOffBeyond,
  daysOffInSprint,
  mergeDays,
  mergedDaysOff,
  oneTeamWarnings,
} from "./sharedDaysOff";
import { capacityDiff, type EditSprint } from "./memberEdits";

const d = (iso: string) => parseDay(iso)!;
const sprint = (
  teamId: string,
  sprintId: string,
  start: string,
  end: string,
  daysOff: { start: string; end: string }[] = [],
  person = "juan",
): EditSprint => ({
  teamId,
  sprintId,
  start: d(start),
  end: d(end),
  people: { [person]: { activities: { Dev: 1 }, daysOff } },
});
const r = (start: string, end = start) => ({ start, end });

// Team A: 2-week sprints from Dec 14; team B: 3-week sprints from Dec 7 (two cadences).
const A1 = (off = [] as ReturnType<typeof r>[]) =>
  sprint("A", "A1", "2026-12-14", "2026-12-25", off);
const A2 = () => sprint("A", "A2", "2026-12-28", "2027-01-08");
const B1 = (off = [] as ReturnType<typeof r>[]) =>
  sprint("B", "B1", "2026-12-07", "2026-12-27", off);
const B2 = () => sprint("B", "B2", "2026-12-28", "2027-01-17");

describe("merged days off (FR-009)", () => {
  it("merges consecutive days and the same day in two teams", () => {
    const sprints = [A1([r("2026-12-16", "2026-12-17")]), B1([r("2026-12-17", "2026-12-18")])];
    expect(mergedDaysOff(sprints, "juan")).toEqual([r("2026-12-16", "2026-12-18")]);
  });

  it("cuts each range to its own sprint", () => {
    expect(mergedDaysOff([A1([r("2026-12-24", "2026-12-30")])], "juan")).toEqual([
      r("2026-12-24", "2026-12-25"),
    ]);
  });

  it("mergeDays keeps gaps apart", () => {
    expect(mergeDays([d("2026-12-16"), d("2026-12-18"), d("2026-12-17"), d("2026-12-22")])).toEqual(
      [r("2026-12-16", "2026-12-18"), r("2026-12-22")],
    );
  });
});

describe("one-team warnings (FR-009)", () => {
  it("names the team that has the day and those that lack it", () => {
    expect(oneTeamWarnings([A1([r("2026-12-15")]), B1()], "juan")).toEqual([
      { ...r("2026-12-15"), onlyIn: ["A"], missingIn: ["B"] },
    ]);
  });

  it("does not warn when the other team's sprint does not cover the day", () => {
    expect(
      oneTeamWarnings(
        [B1(), sprint("A", "A1", "2026-12-14", "2026-12-25", [r("2026-12-10")])],
        "juan",
      ),
    ).toEqual([]);
  });

  it("does not warn when every team has the day", () => {
    expect(oneTeamWarnings([A1([r("2026-12-15")]), B1([r("2026-12-15")])], "juan")).toEqual([]);
  });

  it("joins consecutive days with the same teams into one range", () => {
    const w = oneTeamWarnings([A1([r("2026-12-15", "2026-12-17")]), B1()], "juan");
    expect(w).toEqual([{ ...r("2026-12-15", "2026-12-17"), onlyIn: ["A"], missingIn: ["B"] }]);
  });
});

describe("cut a range per team sprint (FR-010)", () => {
  const sprints = [A1(), A2(), B1(), B2()];

  it("cuts a range crossing two sprints in two cadences", () => {
    const cut = cutRange(r("2026-12-24", "2026-12-30"), sprints, "juan");
    expect(cut.parts).toEqual([
      { teamId: "A", sprintId: "A1", range: r("2026-12-24", "2026-12-25") },
      { teamId: "A", sprintId: "A2", range: r("2026-12-28", "2026-12-30") },
      { teamId: "B", sprintId: "B1", range: r("2026-12-24", "2026-12-27") },
      { teamId: "B", sprintId: "B2", range: r("2026-12-28", "2026-12-30") },
    ]);
    expect(cut.beyond).toEqual([]);
  });

  it("names the part beyond a team's last sprint", () => {
    const cut = cutRange(r("2027-01-05", "2027-01-12"), sprints, "juan");
    expect(cut.beyond).toEqual([{ teamId: "A", range: r("2027-01-09", "2027-01-12") }]);
    expect(cut.parts.map((p) => p.sprintId)).toEqual(["A2", "B2"]);
    expect(daysOffBeyond(sprints, { juan: [r("2027-01-05", "2027-01-12")] })).toEqual([
      { personId: "juan", teamId: "A", range: r("2027-01-09", "2027-01-12") },
    ]);
  });
});

describe("days off in a sprint and in the diff", () => {
  it("copies another team's day off, cut to the sprint", () => {
    const sprints = [A1([r("2026-12-15")]), B1()];
    expect(daysOffInSprint({ sprint: sprints[1]!, sprints, personId: "juan" })).toEqual([
      r("2026-12-15"),
    ]);
    expect(daysOffInSprint({ sprint: sprints[0]!, sprints, personId: "juan" })).toBe(
      sprints[0]!.people.juan!.daysOff,
    );
  });

  it("copies only from today on: past days are left as read", () => {
    const sprints = [A1(), B1([r("2026-12-14"), r("2026-12-16")])];
    expect(
      daysOffInSprint({ sprint: sprints[0]!, sprints, personId: "juan", today: d("2026-12-15") }),
    ).toEqual([r("2026-12-16")]);
    const past = [A1(), B1([r("2026-12-08", "2026-12-09")])];
    expect(
      daysOffInSprint({
        sprint: past[1]!,
        sprints: past,
        personId: "juan",
        today: d("2026-12-15"),
      }),
    ).toBe(past[1]!.people.juan!.daysOff);
  });

  it("Copy to the other teams writes the whole range, past days and past sprints too (045/FR-011)", () => {
    const sprints = [A1([r("2026-12-16")]), B1([r("2026-12-08"), r("2026-12-14", "2026-12-16")])];
    // Only the copied range is added; the sprint's other days stay as read.
    expect(
      daysOffInSprint({
        sprint: sprints[0]!,
        sprints,
        personId: "juan",
        today: d("2026-12-20"),
        copy: [r("2026-12-14", "2026-12-16")],
      }),
    ).toEqual([r("2026-12-14", "2026-12-16")]);
    const out = capacityDiff({
      sprints,
      edits: { hours: {}, copyDaysOff: { juan: [r("2026-12-14", "2026-12-16")] } },
      today: d("2027-01-04"),
    });
    expect(out.map((x) => [x.teamId, x.new.daysOff])).toEqual([
      ["A", [r("2026-12-14", "2026-12-16")]],
    ]);
  });

  it("a typed list replaces the person's days off, a removed range goes", () => {
    const sprints = [A1([r("2026-12-15")]), B1([r("2026-12-15")])];
    expect(daysOffInSprint({ sprint: sprints[0]!, sprints, personId: "juan", edit: [] })).toEqual(
      [],
    );
  });

  const diffOf = (daysOff?: Record<string, ReturnType<typeof r>[]>) =>
    capacityDiff({
      sprints: [A1(), A2(), B1(), B2()],
      edits: { hours: {}, ...(daysOff ? { daysOff } : {}) },
      today: d("2026-12-14"),
    });

  it("a range crossing two sprints in two cadences is one diff per sprint", () => {
    const out = diffOf({ juan: [r("2026-12-24", "2026-12-30")] });
    expect(out.map((x) => [x.teamId, x.sprintId, x.new.daysOff])).toEqual([
      ["A", "A1", [r("2026-12-24", "2026-12-25")]],
      ["A", "A2", [r("2026-12-28", "2026-12-30")]],
      ["B", "B1", [r("2026-12-24", "2026-12-27")]],
      ["B", "B2", [r("2026-12-28", "2026-12-30")]],
    ]);
    expect(out[0]!.old.daysOff).toEqual([]);
  });

  it("no change gives no diff, and a past sprint is left alone", () => {
    expect(diffOf()).toEqual([]);
    const out = capacityDiff({
      sprints: [A1(), B1()],
      edits: { hours: {}, daysOff: { juan: [r("2026-12-15")] } },
      today: d("2027-01-04"),
    });
    expect(out).toEqual([]);
  });
});
