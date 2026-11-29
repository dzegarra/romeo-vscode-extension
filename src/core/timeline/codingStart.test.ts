import { describe, expect, it } from "vitest";
import { buildAxis } from "./axis";
import { codingStartOf, commitTimes, taskSpans } from "./codingStart";

const at = (d: number, h = 12): number => new Date(2026, 10, d, h).getTime();
const axis = buildAxis({
  iterations: [{ id: "a", name: "S", start: "2026-11-09", finish: "2026-11-20" }],
  workingDays: [1, 2, 3, 4, 5],
  now: new Date(2026, 10, 18, 12),
  showWeekends: false,
})!;

describe("codingStartOf (TIMELINE-20, TIMELINE-39)", () => {
  const both = {
    prCreated: at(21, 9),
    firstCommit: at(20, 10),
    taskActivated: at(14, 9),
  };

  it("takes the earlier of the first commit and the task activation", () => {
    expect(codingStartOf(both)).toEqual({
      at: at(14, 9),
      source: "task",
      approximate: false,
    });
    expect(codingStartOf({ ...both, firstCommit: at(13, 15) })).toEqual({
      at: at(13, 15),
      source: "firstCommit",
      approximate: false,
    });
  });

  it("uses the only source it has", () => {
    expect(codingStartOf({ ...both, taskActivated: undefined })?.source).toBe("firstCommit");
    expect(codingStartOf({ ...both, firstCommit: undefined })?.source).toBe("task");
  });

  it("ignores a source later than the PR creation", () => {
    expect(codingStartOf({ ...both, taskActivated: at(22, 9) })?.source).toBe("firstCommit");
  });

  it("falls back to the item activation (approximate), then to nothing", () => {
    expect(codingStartOf({ prCreated: at(21, 9), workItemActivated: at(13, 9) })).toEqual({
      at: at(13, 9),
      source: "workItem",
      approximate: true,
    });
    expect(codingStartOf({ prCreated: at(21, 9) })).toBeUndefined();
  });
});

describe("commitTimes", () => {
  it("is oldest first, committer date before author date, skipping bad dates", () => {
    const iso = (d: number): string => new Date(at(d)).toISOString();
    expect(
      commitTimes([
        { author: { date: iso(12) } },
        { author: { date: iso(1) }, committer: { date: iso(10) } },
        { author: { date: "nope" } },
        {},
      ]),
    ).toEqual([at(10), at(12)]);
  });
});

describe("taskSpans (TIMELINE-15)", () => {
  const to = at(18, 12);

  it("hatches 'to do' from creation, then 'in progress' from activation", () => {
    const spans = taskSpans({
      createdAt: at(10, 9),
      activatedAt: at(12, 9),
      until: to,
      days: axis.days,
    });
    expect(spans).toHaveLength(2);
    expect(spans[0]).toMatchObject({ kind: "state", notStarted: "light" });
    expect(spans[1]?.notStarted).toBeUndefined();
    expect(spans[0]?.to).toBe(spans[1]?.from);
    expect(spans[1]?.to).toBeGreaterThan(spans[1]!.from);
  });

  it("is 'to do' to the end when never activated", () => {
    const spans = taskSpans({
      createdAt: at(10, 9),
      until: to,
      days: axis.days,
    });
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ notStarted: "light" });
  });

  it("starts 'in progress' alone when the creation is unknown", () => {
    const spans = taskSpans({
      activatedAt: at(12, 9),
      until: to,
      days: axis.days,
    });
    expect(spans).toHaveLength(1);
    expect(spans[0]?.notStarted).toBeUndefined();
  });

  it("takes the Proposed look and color it is given", () => {
    const spans = taskSpans({
      createdAt: at(10, 9),
      until: to,
      days: axis.days,
      notStarted: { notStarted: "custom", colour: "#123456" },
    });
    expect(spans[0]).toMatchObject({ notStarted: "custom", colour: "#123456" });
  });

  it("returns nothing without dates", () => {
    expect(taskSpans({ until: to, days: axis.days })).toEqual([]);
  });
});
