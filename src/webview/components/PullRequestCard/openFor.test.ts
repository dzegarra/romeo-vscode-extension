import { describe, expect, it } from "vitest";
import { openFor } from "./openFor.ts";

const NOW = Date.parse("2026-12-03T12:00:00Z");
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

describe("openFor", () => {
  it("says calendar days and hours", () => {
    expect(openFor(ago(76), NOW)).toBe("Open for 3 days 4 hours");
    expect(openFor(ago(72), NOW)).toBe("Open for 3 days");
    expect(openFor(ago(25), NOW)).toBe("Open for 1 day 1 hour");
    expect(openFor(ago(5), NOW)).toBe("Open for 5 hours");
    expect(openFor(ago(0.2), NOW)).toBe("Open for less than an hour");
  });
  it("says nothing when it is not known", () => {
    expect(openFor(undefined, NOW)).toBeUndefined();
    expect(openFor("not a date", NOW)).toBeUndefined();
  });
});
