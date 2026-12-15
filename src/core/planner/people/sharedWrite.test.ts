import { describe, expect, it } from "vitest";
import { parseDay } from "../dates";
import type { EditSprint, SharedEdits } from "./memberEdits";
import { baseConflicts, touchedSprints, type SharedBase } from "./sharedWrite";

const d = (iso: string) => parseDay(iso)!;
const sprint = (
  teamId: string,
  sprintId: string,
  start: string,
  end: string,
  people: EditSprint["people"] = { ana: { activities: { Dev: 6 }, daysOff: [] } },
): EditSprint => ({ teamId, sprintId, start: d(start), end: d(end), people });

const S1 = sprint("t1", "s1", "2026-12-14", "2026-12-25");
const S2 = sprint("t1", "s2", "2026-12-28", "2027-01-08");
const S3 = sprint("t1", "s3", "2027-01-11", "2027-01-22");
const O1 = sprint("t2", "s1", "2026-12-14", "2026-12-25");
const all = [S1, S2, S3, O1];
const none: SharedEdits = { hours: {}, daysOff: {}, join: [], leave: [] };
const ids = (r: EditSprint[]) => r.map((s) => `${s.teamId}/${s.sprintId}`);

describe("touchedSprints", () => {
  it("returns the sprints of the hour keys, in the order given", () => {
    const edits = { ...none, hours: { ana: { "t1/s2": { Dev: 4 }, "t2/s1": { Dev: 2 } } } };
    expect(ids(touchedSprints(edits, all, {}))).toEqual(["t1/s2", "t2/s1"]);
  });

  it("returns nothing for no edits", () => {
    expect(touchedSprints(none, all, {})).toEqual([]);
  });

  it("days off crossing two sprints touch both, in each team the person is in", () => {
    const edits = { ...none, daysOff: { ana: [{ start: "2026-12-24", end: "2026-12-29" }] } };
    expect(ids(touchedSprints(edits, all, {}))).toEqual(["t1/s1", "t1/s2", "t2/s1"]);
  });

  it("a copied range touches the sprints that lack one of its days, past ones too", () => {
    const has = { activities: { Dev: 6 }, daysOff: [{ start: "2026-12-15", end: "2026-12-15" }] };
    const lacks = { activities: { Dev: 6 }, daysOff: [] };
    const base: SharedBase = { ana: { "t1/s1": has, "t2/s1": lacks } };
    const edits = { ...none, copyDaysOff: { ana: [{ start: "2026-12-15", end: "2026-12-15" }] } };
    expect(ids(touchedSprints(edits, all, base))).toEqual(["t2/s1"]);
  });

  it("a days-off edit that changes nothing in a sprint leaves it out", () => {
    const held = { activities: { Dev: 6 }, daysOff: [{ start: "2026-12-24", end: "2026-12-24" }] };
    const base: SharedBase = { ana: { "t1/s1": held, "t2/s1": held } };
    const edits = { ...none, daysOff: { ana: [{ start: "2026-12-24", end: "2026-12-24" }] } };
    expect(touchedSprints(edits, all, base)).toEqual([]);
  });

  it("days off reach the sprints the held base has the person in when the sprints carry no people", () => {
    const empty = all.map((s) => ({ ...s, people: {} }));
    const held = { activities: { Dev: 6 }, daysOff: [] };
    const base: SharedBase = { ana: { "t1/s1": held, "t1/s2": held } };
    const edits = { ...none, daysOff: { ana: [{ start: "2026-12-24", end: "2026-12-29" }] } };
    expect(ids(touchedSprints(edits, empty, base))).toEqual(["t1/s1", "t1/s2"]);
  });

  it("a removed day touches the sprint it was in", () => {
    const held = { activities: { Dev: 6 }, daysOff: [{ start: "2026-12-24", end: "2026-12-24" }] };
    const edits = { ...none, daysOff: { ana: [] } };
    expect(ids(touchedSprints(edits, all, { ana: { "t1/s1": held } }))).toEqual(["t1/s1"]);
  });

  it("join from a sprint on reaches the later sprints of that team only", () => {
    const edits = {
      ...none,
      join: [{ personId: "bo", teamId: "t1", fromSprintId: "s2", onlyThis: false }],
    };
    expect(ids(touchedSprints(edits, all, {}))).toEqual(["t1/s2", "t1/s3"]);
  });

  it("join or leave for this sprint only touches one sprint", () => {
    const edits = {
      ...none,
      join: [{ personId: "bo", teamId: "t1", fromSprintId: "s2", onlyThis: true }],
      leave: [{ personId: "ana", teamId: "t1", fromSprintId: "s3", onlyThis: true }],
    };
    expect(ids(touchedSprints(edits, all, {}))).toEqual(["t1/s2", "t1/s3"]);
  });

  it("leave from a sprint on, without base, touches it and the later ones", () => {
    const edits = { ...none, leave: [{ personId: "ana", teamId: "t1", fromSprintId: "s2" }] };
    expect(ids(touchedSprints(edits, all, {}))).toEqual(["t1/s2", "t1/s3"]);
  });

  it("an unknown sprint in a join gives nothing", () => {
    const edits = {
      ...none,
      join: [{ personId: "bo", teamId: "t1", fromSprintId: "zz", onlyThis: false }],
    };
    expect(touchedSprints(edits, all, {})).toEqual([]);
  });
});

describe("baseConflicts", () => {
  const held = { activities: { Dev: 6 }, daysOff: [{ start: "2026-12-24", end: "2026-12-24" }] };
  const base: SharedBase = { ana: { "t1/s1": held }, bo: { "t1/s1": held } };

  it("is empty when the fresh values equal the base", () => {
    const fresh = { ana: structuredClone(held), bo: structuredClone(held) };
    expect(baseConflicts(fresh, base, "t1/s1")).toEqual([]);
  });

  it("names the people whose hours differ", () => {
    const fresh = { ana: { ...held, activities: { Dev: 5 } }, bo: structuredClone(held) };
    expect(baseConflicts(fresh, base, "t1/s1")).toEqual(["ana"]);
  });

  it("names the people whose days off differ, not a same set of days in other ranges", () => {
    const split = [
      { start: "2026-12-23", end: "2026-12-23" },
      { start: "2026-12-24", end: "2026-12-24" },
    ];
    const b: SharedBase = {
      ana: { "t1/s1": { activities: {}, daysOff: [{ start: "2026-12-23", end: "2026-12-24" }] } },
      bo: { "t1/s1": held },
    };
    const fresh = { ana: { activities: {}, daysOff: split }, bo: { ...held, daysOff: [] } };
    expect(baseConflicts(fresh, b, "t1/s1")).toEqual(["bo"]);
  });

  it("counts a person missing from the fresh read as changed", () => {
    expect(baseConflicts({ bo: structuredClone(held) }, base, "t1/s1")).toEqual(["ana"]);
  });

  it("ignores people with no base in that sprint (join/leave are idempotent)", () => {
    const fresh = { ana: { ...held, activities: { Dev: 1 } }, cy: held };
    expect(baseConflicts(fresh, base, "t1/s2")).toEqual([]);
    expect(baseConflicts(fresh, { ana: {} }, "t1/s1")).toEqual([]);
  });
});
