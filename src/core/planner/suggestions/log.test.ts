import { describe, expect, it } from "vitest";
import { LOG_DAYS } from "../changes";
import { dismiss, isDismissed, pruneLog, readLog, recordApplied, statsOf } from "./log";

const NOW = Date.parse("2026-11-06T10:00:00Z");
const DAY = 86_400_000;
const empty = readLog(undefined);
const card = (key: string, signature = "s") => ({ key, signature });

describe("dismissals (043/FR-016)", () => {
  it("hides a suggestion while its signature is the same", () => {
    const log = dismiss(empty, card("a", "s1"), "notNow", NOW);
    expect(isDismissed(log, card("a", "s1"))).toBe(true);
    expect(isDismissed(log, card("a", "s2"))).toBe(false);
    expect(isDismissed(log, card("b", "s1"))).toBe(false);
  });

  it("replaces the verdict of the same key", () => {
    const log = dismiss(dismiss(empty, card("a"), "notNow", NOW), card("a"), "wrong", NOW);
    expect(statsOf(log, NOW)).toEqual({ applied: 0, notNow: 0, wrong: 1 });
  });

  it("counts the last 30 days; an old dismissal still holds, an old apply is dropped", () => {
    let log = recordApplied(empty, NOW - (LOG_DAYS + 1) * DAY);
    for (let index = 0; index < 7; index++) log = recordApplied(log, NOW - index * DAY);
    for (const key of ["a", "b", "c"]) log = dismiss(log, card(key), "notNow", NOW);
    log = dismiss(log, card("d"), "wrong", NOW);
    log = dismiss(log, card("old"), "wrong", NOW - 40 * DAY);
    expect(statsOf(log, NOW)).toEqual({ applied: 7, notNow: 3, wrong: 1 });
    expect(pruneLog(log, NOW).applied).toHaveLength(7);
    expect(isDismissed(pruneLog(log, NOW), card("old"))).toBe(true);
  });

  it("leaves out what is not well formed", () => {
    for (const raw of [undefined, null, 3, "x", [], { dismissed: [], applied: {} }])
      expect(readLog(raw)).toEqual({ dismissed: {}, applied: [] });
    const good = { signature: "s", verdict: "wrong", at: 5 };
    expect(
      readLog({
        dismissed: { a: good, b: null, c: { ...good, verdict: "no" }, d: { ...good, at: "5" } },
        applied: [1, "2", null, Number.NaN],
      }),
    ).toEqual({ dismissed: { a: good }, applied: [1] });
  });
});
