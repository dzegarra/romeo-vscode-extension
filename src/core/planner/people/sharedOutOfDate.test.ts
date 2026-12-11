import { describe, expect, it } from "vitest";
import { parseDay } from "../dates";
import { sharedOutOfDate } from "./sharedOutOfDate";
import type { SplitSprint } from "./sharedSplit";

const d = (iso: string) => parseDay(iso)!;
const sprint = (
  teamId: string,
  people: SplitSprint["people"],
  items: SplitSprint["items"] = [],
): SplitSprint => ({
  teamId,
  sprintId: `${teamId}1`,
  start: d("2026-12-14"),
  end: d("2026-12-25"),
  people,
  items,
});
const entry = (hours: number, daysOff: { start: string; end: string }[] = []) => ({
  activities: { Dev: hours },
  daysOff,
});
const TODAY = d("2026-12-14");

describe("sharedOutOfDate (045/FR-014)", () => {
  it("is 0 when the split equals what is written", () => {
    const sprints = [sprint("A", { juan: entry(4) }), sprint("B", { juan: entry(4) })];
    expect(sharedOutOfDate({ sprints, today: TODAY })).toBe(0);
  });

  it("counts a shared person whose work moved the split by more than 0.1 h", () => {
    const work = (assignee: string, amount: number) => ({
      id: 1,
      category: "InProgress" as const,
      assignee,
      activity: "Dev",
      amount,
    });
    const sprints = [
      sprint("A", { juan: entry(4) }, [work("juan", 30)]),
      sprint("B", { juan: entry(4) }, [{ ...work("juan", 10), id: 2 }]),
    ];
    expect(sharedOutOfDate({ sprints, today: TODAY })).toBe(1);
  });

  it("counts a day off in one team only", () => {
    const off = [{ start: "2026-12-16", end: "2026-12-16" }];
    const sprints = [sprint("A", { juan: entry(4, off) }), sprint("B", { juan: entry(4) })];
    expect(sharedOutOfDate({ sprints, today: TODAY })).toBe(1);
  });

  it("ignores people in one team only", () => {
    const off = [{ start: "2026-12-16", end: "2026-12-16" }];
    const sprints = [sprint("A", { juan: entry(4, off) }), sprint("B", { pedro: entry(4) })];
    expect(sharedOutOfDate({ sprints, today: TODAY })).toBe(0);
  });

  it("shows nothing while capacity is Off", () => {
    const off = [{ start: "2026-12-16", end: "2026-12-16" }];
    const sprints = [sprint("A", { juan: entry(4, off) }), sprint("B", { juan: entry(4) })];
    expect(sharedOutOfDate({ sprints, today: TODAY, off: true })).toBe(0);
  });
});
