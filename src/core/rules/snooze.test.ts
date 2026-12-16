import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  endOf,
  parseCustom,
  prune,
  snoozeKey,
  splitSnoozed,
  untilText,
  validateCustom,
  type Snooze,
} from "./snooze";

// Snoozing team rule alerts (054, FR-002, FR-003, FR-007, FR-009, SC-004): fixed clocks, local time.

const WEEK = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const ALL = [...WEEK, "saturday", "sunday"];
const HOUR = 3_600_000;
const oldTZ = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "Europe/Madrid";
});
afterAll(() => {
  if (oldTZ === undefined) delete process.env.TZ;
  else process.env.TZ = oldTZ;
});

const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();
const ymdh = (ms: number) => {
  const d = new Date(ms);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];
};

describe("endOf", () => {
  // 2026-12-16 is a Wednesday.
  const wed = at(2026, 12, 16, 15, 10);
  it("1 hour, 4 hours and custom hours are exact", () => {
    expect(endOf("1h", wed, WEEK)).toBe(wed + HOUR);
    expect(endOf("4h", wed, WEEK)).toBe(wed + 4 * HOUR);
    expect(endOf({ hours: 30 }, wed, WEEK)).toBe(wed + 30 * HOUR);
  });
  it("tomorrow is 00:00 of the next working day", () => {
    expect(ymdh(endOf("tomorrow", wed, WEEK))).toEqual([2026, 12, 17, 0, 0]);
  });
  it("tomorrow from Friday, Saturday and Sunday is Monday", () => {
    for (const day of [18, 19, 20]) {
      expect(ymdh(endOf("tomorrow", at(2026, 12, day, 9), WEEK))).toEqual([2026, 12, 21, 0, 0]);
    }
  });
  it("next week is the first working day of next ISO week", () => {
    for (const day of [16, 18, 19, 20]) {
      expect(ymdh(endOf("nextWeek", at(2026, 12, day, 9), WEEK))).toEqual([2026, 12, 21, 0, 0]);
    }
    // Monday itself: the following Monday.
    expect(ymdh(endOf("nextWeek", at(2026, 12, 14, 9), WEEK))).toEqual([2026, 12, 21, 0, 0]);
  });
  it("uses the team's working days", () => {
    const sunThu = ["sunday", "monday", "tuesday", "wednesday", "thursday"];
    // Thursday 17: tomorrow (Friday) is off, Saturday off, Sunday works.
    expect(ymdh(endOf("tomorrow", at(2026, 12, 17, 9), sunThu))).toEqual([2026, 12, 20, 0, 0]);
    // Next week starts on the first working day on or after next Monday.
    const tueThu = ["tuesday", "wednesday", "thursday"];
    expect(ymdh(endOf("nextWeek", wed, tueThu))).toEqual([2026, 12, 22, 0, 0]);
    expect(ymdh(endOf("tomorrow", at(2026, 12, 15, 9), tueThu))).toEqual([2026, 12, 16, 0, 0]);
    expect(ymdh(endOf("tomorrow", at(2026, 12, 17, 9), ["thursday", "saturday"]))).toEqual([
      2026, 12, 19, 0, 0,
    ]);
  });
  it("falls back to Monday to Friday without working days", () => {
    expect(ymdh(endOf("tomorrow", at(2026, 12, 18, 9), []))).toEqual([2026, 12, 21, 0, 0]);
  });
  it("keeps local midnight across the daylight saving changes", () => {
    // 2026-10-25: clocks go back (25-hour day).
    const sat = at(2026, 10, 24, 12);
    expect(ymdh(endOf("tomorrow", sat, ALL))).toEqual([2026, 10, 25, 0, 0]);
    const sun = at(2026, 10, 25, 1);
    const mon = endOf("tomorrow", sun, ALL);
    expect(ymdh(mon)).toEqual([2026, 10, 26, 0, 0]);
    expect(mon - sun).toBe(24 * HOUR); // a 25-hour day, 1 hour in
    // 2026-03-29: clocks go forward (23-hour day).
    const spring = at(2026, 3, 29, 1);
    const next = endOf("tomorrow", spring, ALL);
    expect(ymdh(next)).toEqual([2026, 3, 30, 0, 0]);
    expect(next - spring).toBe(22 * HOUR); // a 23-hour day, 1 hour in
    expect(ymdh(endOf("tomorrow", at(2026, 3, 28, 12), ALL))).toEqual([2026, 3, 29, 0, 0]);
  });
});

describe("custom duration", () => {
  it("parses hours and days", () => {
    expect(parseCustom("3h")).toEqual({ hours: 3 });
    expect(parseCustom(" 2 d ")).toEqual({ hours: 48 });
    expect(parseCustom("30d")).toEqual({ hours: 720 });
    expect(parseCustom("720h")).toEqual({ hours: 720 });
    expect(parseCustom("1h")).toEqual({ hours: 1 });
  });
  it("refuses anything else", () => {
    for (const bad of ["", "0h", "0d", "31d", "721h", "1.5h", "-1h", "3", "h", "3 days", "3w"]) {
      expect(parseCustom(bad), bad).toBeUndefined();
      expect(validateCustom(bad), bad).toEqual(expect.any(String));
    }
    expect(validateCustom("5h")).toBeUndefined();
  });
});

const base = { project: "P", kind: "wi", id: 7, rule: "noTasksWhenStarted" } as const;

describe("snoozeKey", () => {
  it("joins project, kind, id, rule and subject", () => {
    expect(snoozeKey({ ...base, subject: "12" })).toBe("P|wi|7|noTasksWhenStarted|12");
    expect(snoozeKey(base)).toBe("P|wi|7|noTasksWhenStarted|");
  });
  it("tells subjects apart", () => {
    expect(snoozeKey({ ...base, subject: "1" })).not.toBe(snoozeKey({ ...base, subject: "2" }));
  });
});

describe("splitSnoozed", () => {
  const now = 1_000_000;
  const snoozes: Snooze[] = [
    { ...base, subject: "12", end: now + 5 },
    { ...base, rule: "other", end: now - 1 },
  ];
  const keyOf = (a: { rule: string; subject?: string }) =>
    snoozeKey({ ...base, rule: a.rule, ...(a.subject ? { subject: a.subject } : {}) });
  it("separates snoozed from active, keeping order and the end", () => {
    const items = [
      { rule: "noTasksWhenStarted", subject: "12" },
      { rule: "noTasksWhenStarted", subject: "13" },
      { rule: "other" },
    ];
    const r = splitSnoozed(items, keyOf, snoozes, now);
    expect(r.active).toEqual([items[1], items[2]]);
    expect(r.snoozed).toEqual([{ item: items[0], end: now + 5 }]);
  });
  it("an ended snooze snoozes nothing", () => {
    expect(splitSnoozed([{ rule: "other" }], keyOf, snoozes, now).snoozed).toEqual([]);
  });
  it("takes the latest end when a key repeats", () => {
    const r = splitSnoozed(
      [{ rule: "x" }],
      keyOf,
      [
        { ...base, rule: "x", end: now + 1 },
        { ...base, rule: "x", end: now + 9 },
      ],
      now,
    );
    expect(r.snoozed[0]?.end).toBe(now + 9);
  });
});

describe("prune", () => {
  it("drops the ended ones, keeping the others (same list when none ended)", () => {
    const a: Snooze = { ...base, end: 10 };
    const b: Snooze = { ...base, id: 8, end: 20 };
    expect(prune([a, b], 10)).toEqual([b]);
    const list = [a, b];
    expect(prune(list, 5)).toBe(list);
  });
});

describe("untilText", () => {
  const now = at(2026, 12, 16, 9);
  it("shows the time when it ends today", () => {
    expect(untilText(at(2026, 12, 16, 15, 30), now, "en-GB")).toBe("until 15:30");
  });
  it("shows the weekday and date otherwise", () => {
    expect(untilText(at(2026, 12, 18), now, "en-GB")).toMatch(/^until Fri,? 18 Dec$/);
  });
  it("follows the locale", () => {
    expect(untilText(at(2026, 12, 18), now, "es-ES")).toMatch(/^until vie/i);
  });
});
