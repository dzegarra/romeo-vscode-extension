import { describe, expect, it } from "vitest";
import { personMeter, type MeterData } from "./personMeter";

const sprint = { path: "P\\R\\Sprint 7", start: 20_000, end: 20_013 };
const data = (extra: Partial<MeterData> = {}): MeterData => ({
  availability: [
    { person: "bo@x", team: "A", sprint: "P\\R\\Sprint 7", hours: { BE: 40 }, daysOff: [] },
  ] as MeterData["availability"],
  loads: [
    {
      team: "A",
      sprint: "P\\R\\Sprint 7",
      item: { id: 9, category: "Proposed", amount: 12, assignee: "bo@x" },
    },
  ] as MeterData["loads"],
  velocity: [],
  ...extra,
});

describe("personMeter", () => {
  it("is the person's capacity and open load in the sprint", () => {
    expect(personMeter(data(), "taskHours", ["bo@x"], "A", sprint).meter).toMatchObject({
      capacity: 40,
      notStarted: 12,
      unit: "h",
    });
  });
  it("matches the sprint by path, whatever the case, and any of the person's keys", () => {
    const r = personMeter(data(), "taskHours", ["id-1", "bo@x"], "A", {
      ...sprint,
      path: "p\\r\\sprint 7",
    });
    expect(r.capacity).toEqual({ value: 40, full: 40 });
    expect(r.items).toHaveLength(1);
  });
  it("counts capacity only for its own sprint when two share a leaf name", () => {
    const two = data({
      availability: [
        { person: "bo@x", team: "A", sprint: "R1\\Sprint 6", hours: { BE: 40 }, daysOff: [] },
        { person: "bo@x", team: "A", sprint: "R2\\Sprint 6", hours: { BE: 10 }, daysOff: [] },
      ] as MeterData["availability"],
    });
    const of = (path: string) => personMeter(two, "taskHours", ["bo@x"], "A", { path });
    expect(of("R1\\Sprint 6").capacity?.value).toBe(40);
    expect(of("R2\\Sprint 6").capacity?.value).toBe(10);
    expect(of("R3\\Sprint 6").capacity).toBeUndefined();
  });
  it("has no capacity for someone with no hours", () => {
    const r = personMeter(data(), "taskHours", ["cy@x"], "A", sprint);
    expect(r.meter.capacity).toBeUndefined();
    expect(r.availability).toBeUndefined();
  });
  it("has no capacity in estimates without a conversion", () => {
    expect(personMeter(data(), "pbiEstimates", ["bo@x"], "A", sprint).capacity).toBeUndefined();
  });
  it("takes the own days off out of the capacity and hatches them (6 h/day, 10 days, 2 off)", () => {
    const d = data({
      availability: [
        {
          person: "bo@x",
          team: "A",
          sprint: "P\\R\\Sprint 7",
          hours: { BE: 48 },
          perDay: { BE: 6 },
          days: { sprint: 10, teamOff: 0, ownOff: 2, worked: 8 },
          daysOff: [],
        },
      ] as MeterData["availability"],
    });
    const r = personMeter(d, "taskHours", ["bo@x"], "A", sprint);
    expect(r.capacity).toEqual({ value: 48, full: 60 });
    expect(r.meter.capacity).toBe(48);
  });
  it("never hatches the team days off, only the own ones", () => {
    const d = data({
      availability: [
        {
          person: "bo@x",
          team: "A",
          sprint: "P\\R\\Sprint 7",
          hours: { BE: 42 },
          perDay: { BE: 6 },
          // 10 days, 1 team day off, 2 own days off (not team days): 7 worked.
          days: { sprint: 10, teamOff: 1, ownOff: 2, worked: 7 },
          daysOff: [],
        },
      ] as MeterData["availability"],
    });
    const r = personMeter(d, "taskHours", ["bo@x"], "A", sprint);
    expect(r.capacity).toEqual({ value: 42, full: 54 });
  });
});
