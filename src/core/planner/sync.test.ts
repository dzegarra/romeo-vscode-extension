import { describe, expect, it } from "vitest";
import { dayStamp, parseDay } from "./dates";
import type { Derived } from "./derivedDates";
import { planSync, sameList, syncItems, type SyncSource } from "./sync";

const START = "Custom.Start";
const TARGET = "Custom.Target";
const fields = { start: START, target: TARGET };
const day = (iso: string): number => parseDay(iso)!;

const derivedOf = (id: number, start: string, target: string, old = {}): Derived =>
  ({ id, start: day(start), target: day(target), old }) as Derived;

const sources: SyncSource[] = [
  // matches, even stored as 23:00Z of the day before (nearest UTC midnight)
  {
    id: 2,
    rev: 4,
    title: "Feature two",
    type: "Feature",
    start: "2026-10-27T23:00:00Z",
    target: "2026-11-10T00:00:00Z",
  },
  // no dates
  { id: 3, rev: 2, title: "Feature three", type: "Feature" },
  // Epic: only the target differs
  {
    id: 1,
    rev: 7,
    title: "Epic one",
    type: "Epic",
    start: "2026-10-28T00:00:00Z",
    target: "2026-12-01T00:00:00Z",
  },
  // left alone
  { id: 5, rev: 1, title: "Feature five", type: "Feature" },
];
const derived: Derived[] = [
  derivedOf(2, "2026-10-28", "2026-11-10"),
  derivedOf(3, "2026-10-28", "2026-11-10"),
  derivedOf(1, "2026-10-28", "2026-12-08"),
  { id: 5, leftAlone: "childNotRead" },
];

describe("syncItems (FR-004)", () => {
  it("lists nothing while no date field is set", () => {
    expect(syncItems(sources, derived, {})).toEqual([]);
  });

  it("lists what differs by day, not what matches or is left alone", () => {
    expect(syncItems(sources, derived, fields).map((i) => [i.type, i.id, i.text])).toEqual([
      ["Feature", 3, "Start date – → Oct 28 · Target date – → Nov 10"],
      ["Epic", 1, "Target date Dec 1 → Dec 8"],
    ]);
  });

  it("writes only the named fields", () => {
    const items = syncItems(sources, derived, { target: TARGET });
    expect(items.map((i) => i.step.request.ops.map((o) => o.path))).toEqual([
      ["/rev", `/fields/${TARGET}`],
      ["/rev", `/fields/${TARGET}`],
    ]);
  });

  it("one plan, one patch each, with the values that put them back", () => {
    const plan = planSync(syncItems(sources, derived, fields));
    expect(plan.title).toBe("Synced the dates of 2 items");
    expect(plan.steps.map((s) => [s.request.id, s.request.ops, s.revert])).toEqual([
      [
        3,
        [
          { op: "test", path: "/rev", value: 2 },
          { op: "add", path: `/fields/${START}`, value: dayStamp(day("2026-10-28")) },
          { op: "add", path: `/fields/${TARGET}`, value: dayStamp(day("2026-11-10")) },
        ],
        [
          { op: "remove", path: `/fields/${START}` },
          { op: "remove", path: `/fields/${TARGET}` },
        ],
      ],
      [
        1,
        [
          { op: "test", path: "/rev", value: 7 },
          { op: "add", path: `/fields/${TARGET}`, value: "2026-12-08T00:00:00Z" },
        ],
        [{ op: "add", path: `/fields/${TARGET}`, value: "2026-12-01T00:00:00Z" }],
      ],
    ]);
    expect(syncItems(sources, derived, fields)[1]!.lines).toEqual([
      { id: 1, field: TARGET, old: "2026-12-01T00:00:00Z", new: "2026-12-08T00:00:00Z" },
    ]);
  });

  it("an item whose children were not all read has nothing to sync", () => {
    expect(syncItems(sources, [{ id: 3, leftAlone: "childNotRead" }], fields)).toEqual([]);
  });

  it("sameList: the same items and values, else not", () => {
    const a = syncItems(sources, derived, fields);
    expect(sameList(a, syncItems(sources, derived, fields))).toBe(true);
    expect(sameList(a, a.slice(1))).toBe(false);
    const moved = derived.map((d) => (d.id === 1 ? derivedOf(1, "2026-10-28", "2026-12-09") : d));
    expect(sameList(a, syncItems(sources, moved, fields))).toBe(false);
  });
});
