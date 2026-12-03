import { describe, expect, it } from "vitest";
import { isErrorAnswer, projectFixture, teamAnswer } from "../../../test/fixtures";
import {
  countLate,
  dueAt,
  formatDueMoment,
  reviewClock,
  reviewUrgency,
  splitOptional,
  timeLeftMs,
  waitingMs,
} from "./clock";

const WEEK = ["monday", "tuesday", "wednesday", "thursday", "friday"];
// Local times, so the tests do not depend on the machine's zone. Nov 2026: 13 is a Friday.
const at = (day: number, h = 0, m = 0) => new Date(2026, 10, day, h, m).getTime();
const rules = { overdueAfterDays: 2, workingDays: WEEK };
const clock = (published: number, now: number, extra: object = {}) =>
  reviewClock({
    publishedAt: new Date(published).toISOString(),
    required: true,
    now,
    ...rules,
    ...extra,
  });

describe("splitOptional (020 FR-005)", () => {
  const list = [{ required: true }, { required: false }, { required: false }];
  it("required only: the optional ones are counted", () => {
    expect(splitOptional(list, false)).toEqual({ shown: [list[0]], hiddenOptional: 2 });
  });
  it("all, nothing hidden", () => {
    expect(splitOptional(list, true)).toEqual({ shown: list, hiddenOptional: 0 });
  });
});

describe("working time and urgency (020 FR-006)", () => {
  it("the weekend does not count", () => {
    expect(waitingMs(at(13, 16), at(16, 16), WEEK)).toBe(24 * 3_600_000);
  });
  it("time left, due soon in the last dueSoonHours (6 by default), overdue at the due moment", () => {
    const p = at(9, 10); // Monday 10:00, due Wednesday 10:00
    expect(timeLeftMs(p, at(9, 10), rules)).toBe(48 * 3_600_000);
    expect(reviewUrgency(p, at(10, 10), rules)).toBe("fresh");
    expect(reviewUrgency(p, at(11, 3, 59), rules)).toBe("fresh");
    expect(reviewUrgency(p, at(11, 4), rules)).toBe("dueSoon");
    expect(reviewUrgency(p, at(11, 9, 59), rules)).toBe("dueSoon");
    expect(reviewUrgency(p, at(11, 10), rules)).toBe("overdue");
  });
  it("the threshold is the setting: 24 hours gives the old one-day window, 0 never soon", () => {
    const p = at(9, 10);
    expect(reviewUrgency(p, at(10, 10), { ...rules, dueSoonHours: 24 })).toBe("dueSoon");
    expect(reviewUrgency(p, at(10, 9), { ...rules, dueSoonHours: 24 })).toBe("fresh");
    expect(reviewUrgency(p, at(11, 9, 59), { ...rules, dueSoonHours: 0 })).toBe("fresh");
    expect(
      reviewClock({ publishedAt: p, required: true, now: at(10, 10), ...rules, dueSoonHours: 24 })
        ?.tone,
    ).toBe("soon");
  });
  it("countLate counts the required ones only", () => {
    expect(
      countLate([
        { required: true, urgency: "overdue" },
        { required: false, urgency: "overdue" },
        { required: true, urgency: "dueSoon" },
        { required: true, urgency: "fresh" },
      ]),
    ).toEqual({ overdue: 1, dueSoon: 1 });
  });
});

describe("review clock short text (021 FR-009, OLD describeTimeLeft)", () => {
  const p = at(9, 10); // due Wednesday 10:00
  it("time left or overdue by, in OLD's units", () => {
    expect(clock(p, at(10, 10))?.short).toBe("1 d left");
    expect(clock(p, at(10, 16))?.short).toBe("18 h left");
    expect(clock(p, at(11, 9, 30))?.short).toBe("30 min left");
    expect(clock(p, at(11, 13))?.short).toBe("overdue by 3 h");
  });
});

describe("formatDueMoment", () => {
  const now = Date.UTC(2026, 10, 16, 12, 0);
  const f = (due: number) => formatDueMoment(due, now, "UTC");
  it("today, tomorrow, yesterday, weekday, date", () => {
    expect(f(Date.UTC(2026, 10, 16, 14, 30))).toBe("today 14:30");
    expect(f(Date.UTC(2026, 10, 17, 9, 10))).toBe("tomorrow 09:10");
    expect(f(Date.UTC(2026, 10, 15, 10, 0))).toBe("yesterday 10:00");
    expect(f(Date.UTC(2026, 10, 19, 14, 30))).toBe("Thu 14:30");
    expect(f(Date.UTC(2026, 11, 1, 9, 10))).toBe("Dec 1, 09:10");
  });
});

describe("reviewClock (020 FR-006)", () => {
  it("fresh: due moment text, bar share", () => {
    expect(clock(at(9, 10), at(9, 22))).toMatchObject({
      pct: 25,
      tone: "fresh",
      at: "due Wed 10:00",
    });
  });
  it("due soon: 6 working hours or fewer left", () => {
    expect(clock(at(9, 14, 30), at(11, 9))).toMatchObject({
      pct: 88,
      tone: "soon",
      at: "due today 14:30",
    });
    expect(clock(at(9, 14, 30), at(10, 15))).toMatchObject({ tone: "fresh" });
  });
  it("overdue: bar full, since the due moment", () => {
    // Published Monday 9th 10:00, due Wednesday 11th 10:00.
    expect(clock(at(9, 10), at(11, 10))).toMatchObject({
      pct: 100,
      tone: "overdue",
      at: "overdue since today 10:00",
    });
    expect(clock(at(9, 10), at(12, 9))!.at).toBe("overdue since yesterday 10:00");
    expect(clock(at(9, 10), at(13, 9))!.at).toBe("overdue since Wed 10:00");
  });
  it("0 days, optional review, CI queued or running: no clock", () => {
    expect(clock(at(9, 10), at(10, 10), { overdueAfterDays: 0 })).toBeUndefined();
    expect(clock(at(9, 10), at(12, 10), { required: false })).toBeUndefined();
    expect(clock(at(9, 10), at(12, 10), { ci: "queued" })).toBeUndefined();
    expect(clock(at(9, 10), at(12, 10), { ci: "running" })).toBeUndefined();
    expect(clock(at(9, 10), at(12, 10), { ci: "failed" })!.tone).toBe("overdue");
  });
  it("published 3 working days ago with 2 days: overdue", () => {
    // Published Tuesday 10th, seen Friday 13th: 3 working days.
    const c = clock(at(10, 10), at(13, 10));
    expect(c).toMatchObject({ pct: 100, tone: "overdue" });
    expect(c!.at).toBe("overdue since yesterday 10:00");
  });
});

// SC-004: the clock does not depend on a process; each recorded project gives its default team's working days.
const SLUGS = ["basic", "agile", "scrum", "cmmi"] as const;
describe.each(SLUGS)("SC-004 weekend on the %s fixture", (slug) => {
  const team = projectFixture(slug).teams.find((t) => t.isDefault)!.name;
  const settings = teamAnswer<{ workingDays?: string[] }>(slug, team, "teamsettings.json");
  const workingDays = isErrorAnswer(settings) ? [] : (settings.workingDays ?? []);
  const published = at(13, 16); // Friday 16:00, 2 days: due Tuesday 16:00
  const c = (now: number) => clock(published, now, { workingDays });
  it("the weekend does not count", () => {
    expect(c(at(16, 15, 59))).toMatchObject({ tone: "fresh", pct: 49 });
    expect(c(at(16, 16))).toMatchObject({ tone: "fresh", pct: 50, at: "due tomorrow 16:00" });
    expect(c(at(17, 9, 59))).toMatchObject({ tone: "fresh" });
    expect(c(at(17, 10))).toMatchObject({ tone: "soon", at: "due today 16:00" });
    expect(c(at(17, 16))).toMatchObject({
      pct: 100,
      tone: "overdue",
      at: "overdue since today 16:00",
    });
  });
});

describe("due moment at the end of the last working day (020 FR-006)", () => {
  it("5 working days from Sunday: due exactly Sat 00:00, overdue during the weekend", () => {
    const r = { overdueAfterDays: 5, workingDays: WEEK };
    const published = at(15, 10); // Sunday
    const now = at(21, 12); // Saturday
    expect(dueAt(published, r)).toBe(at(21, 0));
    expect(reviewUrgency(published, now, r)).toBe("overdue");
    expect(clock(published, now, { overdueAfterDays: 5 })?.at).toBe("overdue since today 00:00");
  });
});
