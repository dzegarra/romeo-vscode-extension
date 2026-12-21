import { describe, expect, it } from "vitest";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { dateToDay, dayToDate } from "./dayDate.ts";

describe("dayDate", () => {
  it("round-trips every day of a year, DST changes included", () => {
    const first = parseDay("2027-01-01") as Day;
    for (let i = 0; i < 366; i++) expect(dateToDay(dayToDate(first + i))).toBe(first + i);
  });

  it("keeps the calendar day across the spring and autumn clock changes", () => {
    for (const iso of ["2027-03-14", "2027-03-28", "2027-10-31", "2027-11-07"]) {
      const day = parseDay(iso) as Day;
      const date = dayToDate(day);
      const local = `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      expect(local).toBe(iso);
      expect(dateToDay(new Date(date.getFullYear(), date.getMonth(), date.getDate()))).toBe(day);
    }
  });
});
