import { describe, expect, it } from "vitest";
import type { CadenceSprint } from "./cadences";
import { parseDay, type Day } from "./dates";
import { cadenceSlots } from "./slots";

const d = (iso: string): Day => parseDay(iso) as Day;
const sprint = (from: string, to: string, projected?: true): CadenceSprint => ({
  label: from,
  start: d(from),
  end: d(to),
  members: [],
  ...(projected ? { projected } : {}),
});

describe("cadenceSlots", () => {
  it("a sprint runs over the weekend to the next sprint's start: no gap", () => {
    const { slots, gaps } = cadenceSlots([
      sprint("2026-11-16", "2026-11-27"),
      sprint("2026-11-30", "2026-12-11"),
    ]);
    expect(slots.map((s) => [s.from, s.to])).toEqual([
      [d("2026-11-16"), d("2026-11-30")],
      [d("2026-11-30"), d("2026-12-14")],
    ]);
    expect(gaps).toEqual([]);
  });

  it("a working day with no sprint is a gap, from the Monday to the next start", () => {
    const { slots, gaps } = cadenceSlots([
      sprint("2026-12-21", "2027-01-08"),
      sprint("2027-01-18", "2027-02-05"),
    ]);
    expect(slots[0]).toMatchObject({ from: d("2026-12-21"), to: d("2027-01-11") });
    expect(gaps).toEqual([{ from: d("2027-01-11"), to: d("2027-01-18") }]);
  });

  it("slots and gaps are contiguous", () => {
    const { slots, gaps } = cadenceSlots([
      sprint("2026-11-30", "2026-12-18"),
      sprint("2026-12-21", "2027-01-08"),
      sprint("2027-01-18", "2027-02-05"),
    ]);
    expect(slots[1]?.to).toBe(gaps[0]?.from);
    expect(gaps[0]?.to).toBe(slots[2]?.from);
  });

  it("a sprint ending mid-week with the next starting the day after has no gap", () => {
    const { gaps } = cadenceSlots([
      sprint("2026-12-01", "2026-12-02"),
      sprint("2026-12-03", "2026-12-04"),
    ]);
    expect(gaps).toEqual([]);
  });

  it("keeps projected and handles none", () => {
    expect(cadenceSlots([]).slots).toEqual([]);
    expect(cadenceSlots([sprint("2026-11-16", "2026-11-27", true)]).slots[0]?.projected).toBe(true);
  });
});
