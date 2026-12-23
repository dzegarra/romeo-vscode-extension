import { describe, expect, it } from "vitest";
import { parseDay, type Day } from "../planner/dates";
import { monthDay, rangeText } from "./dateText";

const d = (iso: string): Day => parseDay(iso) as Day;

describe("dateText", () => {
  it("writes a day", () => {
    expect(monthDay(d("2026-12-02"))).toBe("Dec 2");
  });
  it("writes a range, with the month once when it is the same", () => {
    expect(rangeText(d("2026-11-16"), d("2026-11-27"))).toBe("Nov 16 – 27");
    expect(rangeText(d("2026-11-30"), d("2026-12-11"))).toBe("Nov 30 – Dec 11");
  });
});
