import { describe, expect, it } from "vitest";
import { personMeter, type MeterData } from "./personMeter";

const sprint = { name: "Sprint 7", start: 20_000, end: 20_013 };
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
  it("matches the sprint by name, whatever the case, and any of the person's keys", () => {
    const r = personMeter(data(), "taskHours", ["id-1", "bo@x"], "A", {
      ...sprint,
      name: "sprint 7",
    });
    expect(r.capacity).toEqual({ value: 40, full: 40 });
    expect(r.items).toHaveLength(1);
  });
  it("has no capacity for someone with no hours", () => {
    const r = personMeter(data(), "taskHours", ["cy@x"], "A", sprint);
    expect(r.meter.capacity).toBeUndefined();
    expect(r.availability).toBeUndefined();
  });
  it("has no capacity in estimates without a conversion", () => {
    expect(personMeter(data(), "pbiEstimates", ["bo@x"], "A", sprint).capacity).toBeUndefined();
  });
});
