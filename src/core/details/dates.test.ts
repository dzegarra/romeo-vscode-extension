import { describe, expect, it } from "vitest";
import { fullDate, shortDate } from "./dates";

// Local-time dates built from parts, so the tests hold in any time zone.
const local = (y: number, m: number, d: number, hh = 0, mm = 0, ss = 0) =>
  new Date(y, m - 1, d, hh, mm, ss);
const iso = (d: Date) => d.toISOString();

// Friday 27 November 2026, 15:00 local.
const NOW = local(2026, 11, 27, 15, 0, 0).getTime();

describe("shortDate (012/FR-021)", () => {
  it("just now under a minute", () => {
    expect(shortDate(iso(new Date(NOW - 59_000)), NOW)).toBe("just now");
    expect(shortDate(iso(new Date(NOW)), NOW)).toBe("just now");
  });

  it("minutes under an hour", () => {
    expect(shortDate(iso(new Date(NOW - 60_000)), NOW)).toBe("1 min ago");
    expect(shortDate(iso(new Date(NOW - 12 * 60_000)), NOW)).toBe("12 min ago");
    expect(shortDate(iso(new Date(NOW - 59 * 60_000 - 59_000)), NOW)).toBe("59 min ago");
  });

  it("hours on the same day", () => {
    expect(shortDate(iso(local(2026, 11, 27, 14, 0, 0)), NOW)).toBe("1 h ago");
    expect(shortDate(iso(local(2026, 11, 27, 12, 10)), NOW)).toBe("2 h ago");
    expect(shortDate(iso(local(2026, 11, 27, 0, 5)), NOW)).toBe("14 h ago");
  });

  it("minutes win over yesterday when the hour has not passed", () => {
    const justAfterMidnight = local(2026, 11, 27, 0, 10).getTime();
    expect(shortDate(iso(local(2026, 11, 26, 23, 50)), justAfterMidnight)).toBe("20 min ago");
  });

  it("yesterday with the time", () => {
    expect(shortDate(iso(local(2026, 11, 26, 14, 20)), NOW)).toBe("yesterday, 14:20");
    expect(shortDate(iso(local(2026, 11, 26, 9, 5)), NOW)).toBe("yesterday, 09:05");
  });

  it("the weekday with the time under 7 days", () => {
    expect(shortDate(iso(local(2026, 11, 23, 14, 20)), NOW)).toBe("Mon, 14:20");
    expect(shortDate(iso(local(2026, 11, 21, 8, 0)), NOW)).toBe("Sat, 08:00");
  });

  it("the plain date from 7 days on, with the year only for another year", () => {
    expect(shortDate(iso(local(2026, 11, 20, 14, 20)), NOW)).toBe("20 Nov");
    expect(shortDate(iso(local(2026, 11, 16, 9, 0)), NOW)).toBe("16 Nov");
    expect(shortDate(iso(local(2025, 12, 18, 9, 0)), NOW)).toBe("18 Dec 2025");
  });

  it("the year boundary: yesterday and the weekday cross it, the plain date names the year", () => {
    const now = local(2027, 1, 2, 10, 0).getTime();
    expect(shortDate(iso(local(2027, 1, 1, 23, 0)), now)).toBe("yesterday, 23:00");
    expect(shortDate(iso(local(2026, 12, 30, 9, 15)), now)).toBe("Wed, 09:15");
    expect(shortDate(iso(local(2026, 12, 26, 9, 15)), now)).toBe("26 Dec 2026");
    const early = local(2027, 1, 1, 0, 30).getTime();
    expect(shortDate(iso(local(2026, 12, 31, 22, 0)), early)).toBe("yesterday, 22:00");
  });

  it("a date in the future is the plain date", () => {
    expect(shortDate(iso(local(2026, 11, 28, 9, 0)), NOW)).toBe("28 Nov");
    expect(shortDate(iso(new Date(NOW + 5_000)), NOW)).toBe("27 Nov");
    expect(shortDate(iso(local(2027, 3, 4, 9, 0)), NOW)).toBe("4 Mar 2027");
  });

  it("a date-only value never shows a time or a relative form", () => {
    expect(shortDate("2026-12-04T00:00:00Z", NOW, { dateOnly: true })).toBe("4 Dec");
    expect(shortDate("2026-11-27T00:00:00Z", NOW, { dateOnly: true })).toBe("27 Nov");
    expect(shortDate("2025-12-18T00:00:00Z", NOW, { dateOnly: true })).toBe("18 Dec 2025");
    expect(shortDate("2027-01-04T00:00:00Z", NOW, { dateOnly: true })).toBe("4 Jan 2027");
  });

  it("an unreadable value stays as it is", () => {
    expect(shortDate("not a date", NOW)).toBe("not a date");
  });
});

describe("fullDate (012/FR-021)", () => {
  it("the weekday, the date and the time with seconds, in local time", () => {
    expect(fullDate(iso(local(2026, 11, 26, 14, 20, 7)))).toBe(
      "Thursday 26 November 2026, 14:20:07",
    );
    expect(fullDate(iso(local(2025, 1, 5, 0, 0, 0)))).toBe("Sunday 5 January 2025, 00:00:00");
  });

  it("a date-only value has no time", () => {
    expect(fullDate("2026-11-26T00:00:00Z", { dateOnly: true })).toBe("Thursday 26 November 2026");
  });

  it("an unreadable value stays as it is", () => {
    expect(fullDate("nope")).toBe("nope");
  });
});
