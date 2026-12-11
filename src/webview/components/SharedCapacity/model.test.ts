import { describe, expect, it } from "vitest";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { calendarMonths, orderedDays, sprintRunsText, type OffBand } from "./model.ts";

describe("sprintRunsText", () => {
  const names = ["Sprint 4", "Sprint 5", "Sprint 6", "Sprint 7"];
  it("joins consecutive sprints named alike", () => {
    expect(sprintRunsText(names, [[1, 2]])).toBe("Sprint 5–6");
  });
  it("names a single sprint and separates runs", () => {
    expect(sprintRunsText(names, [[0], [2, 3]])).toBe("Sprint 4, Sprint 6–7");
  });
  it("falls back to A – B for other names", () => {
    expect(sprintRunsText(["Alpha", "Beta"], [[0, 1]])).toBe("Alpha – Beta");
  });
});

describe("calendarMonths", () => {
  const d = (iso: string): Day => parseDay(iso) as Day;
  const band = (from: string, to: string, extra: Partial<OffBand> = {}): OffBand => ({
    start: d(from),
    end: d(to) + 1,
    range: "",
    from,
    to,
    cuts: "",
    title: "",
    ...extra,
  });
  const months = calendarMonths({
    from: d("2026-12-07"),
    to: d("2027-01-29"),
    today: d("2026-12-10"),
    bands: [
      band("2026-12-24", "2026-12-25", { index: 0 }),
      band("2027-01-11", "2027-01-12", { index: 1, status: "edited", warning: true }),
      band("2027-01-20", "2027-01-20", { status: "removed" }),
    ],
  });

  it("runs from the month of the first day to the month of the last, Monday first", () => {
    expect(months.map((m) => m.title)).toEqual(["December 2026", "January 2027"]);
    // Dec 1 2026 is a Tuesday; Jan 1 2027 a Friday.
    expect(months.map((m) => m.lead)).toEqual([1, 4]);
    expect(months[0]?.days).toHaveLength(31);
  });

  it("dims the days before today and after the last day, and marks the weekends", () => {
    const dec = months[0]?.days ?? [];
    expect(dec[8]?.outside).toBe(true);
    expect(dec[9]).toMatchObject({ date: 10, today: true, outside: false });
    expect(dec[11]?.weekend).toBe(true);
    expect(months[1]?.days[29]?.outside).toBe(true);
  });

  it("gives each day the status of its band", () => {
    const dec = months[0]?.days ?? [];
    expect(dec[23]).toMatchObject({ status: "off", index: 0 });
    expect(dec[22]?.status).toBeUndefined();
    const jan = months[1]?.days ?? [];
    expect(jan[10]).toMatchObject({ status: "edited", warning: true, index: 1 });
    expect(jan[19]).toMatchObject({ status: "removed" });
    expect(jan[19]?.index).toBeUndefined();
  });
});

describe("orderedDays", () => {
  it("puts the first day first, whichever way the drag went", () => {
    expect(orderedDays(9, 4)).toEqual({ first: 4, last: 9 });
    expect(orderedDays(4, 9)).toEqual({ first: 4, last: 9 });
  });
});
