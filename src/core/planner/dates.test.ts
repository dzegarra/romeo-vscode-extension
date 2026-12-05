import { describe, expect, it } from "vitest";
import {
  addDays,
  dayOfDate,
  dayStamp,
  dayToIso,
  daysInRange,
  isWeekday,
  nearestDay,
  parseDay,
  weekdayOf,
  workingDaysBetween,
} from "./dates";

describe("days", () => {
  it("round trips an iso day", () => {
    const d = parseDay("2026-12-05");
    expect(d).toBeDefined();
    expect(dayToIso(d as number)).toBe("2026-12-05");
    expect(dayToIso(addDays(d as number, 30))).toBe("2027-01-04");
    expect(parseDay("2026-12-05T00:00:00Z")).toBe(d);
    expect(parseDay("nope")).toBeUndefined();
    expect(parseDay(undefined)).toBeUndefined();
    expect(parseDay("2026-13-45")).toBeUndefined();
  });
  it("stamps the UTC midnight", () => {
    expect(dayStamp(parseDay("2026-12-22") as number)).toBe("2026-12-22T00:00:00Z");
  });
  it("nearest midnight (PLANNER-76)", () => {
    const warsaw = nearestDay("2025-03-23T23:00:00Z");
    expect(dayToIso(warsaw as number)).toBe("2025-03-24");
    expect(dayToIso(nearestDay("2025-04-02T05:00:00Z") as number)).toBe("2025-04-02");
    expect(dayToIso(nearestDay("2025-04-02T00:00:00Z") as number)).toBe("2025-04-02");
    expect(dayToIso(nearestDay("2025-04-02") as number)).toBe("2025-04-02");
    expect(nearestDay(undefined)).toBeUndefined();
    expect(nearestDay("x")).toBeUndefined();
  });
  it("local day of a date", () => {
    expect(dayToIso(dayOfDate(new Date(2026, 11, 5, 23, 59)))).toBe("2026-12-05");
  });
  it("weekdays", () => {
    const sat = parseDay("2026-12-05") as number;
    expect(weekdayOf(sat)).toBe(6);
    expect(isWeekday(sat)).toBe(false);
    expect(isWeekday(sat + 1)).toBe(false);
    expect(isWeekday(sat + 2)).toBe(true);
    expect(weekdayOf(0)).toBe(4);
    expect(weekdayOf(-1)).toBe(3);
  });
  it("counts days", () => {
    expect(daysInRange(10, 12)).toBe(3);
    expect(daysInRange(12, 10)).toBe(0);
  });
  it("working days", () => {
    const a = parseDay("2026-11-16") as number;
    const b = parseDay("2026-11-27") as number;
    expect(workingDaysBetween(a, b)).toBe(10);
    expect(workingDaysBetween(a, b, ["monday", "tuesday"])).toBe(4);
    expect(workingDaysBetween(a, b, undefined, [{ start: "2026-11-18", end: "2026-11-19" }])).toBe(
      8,
    );
    expect(workingDaysBetween(b, a)).toBe(0);
  });
});
