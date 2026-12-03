import { describe, expect, it } from "vitest";
import type { Run } from "./branchHealth";
import { branchLane, branchSpans, laneLabel } from "./branchLane";
import type { BranchMerge } from "./branchMerges";

const DAY = 86_400_000;
const T0 = Date.parse("2026-11-02T00:00:00Z");
const days = Array.from({ length: 5 }, (_, i) => ({
  startMs: T0 + i * DAY,
  endMs: T0 + (i + 1) * DAY,
}));
const at = (day: number) => new Date(T0 + day * DAY).toISOString();

/** Run n of the CI pipeline finishing at day `day`, building commit cN. */
const run = (id: number, day: number, overrides: Partial<Run> = {}): Run => ({
  id,
  pipeline: { id: 1, name: "CI" },
  branch: "refs/heads/main",
  reason: "individualCI",
  status: "completed",
  result: "succeeded",
  queueTime: at(day - 0.1),
  finishTime: at(day),
  sourceVersion: `c${id}`,
  webUrl: `https://build/${id}`,
  ...overrides,
});
const merge = (pr: number, commit: string, day: number): BranchMerge => ({
  pullRequestId: pr,
  commit,
  at: at(day - 0.05),
});

describe("branchSpans", () => {
  it("is red from the failed run until a green run of the pipeline", () => {
    const spans = branchSpans(
      [run(1, 0.5), run(2, 1.5, { result: "failed" }), run(3, 2.5)],
      T0 + 4 * DAY,
    );
    expect(spans.map((s) => [s.red, s.start, s.end])).toEqual([
      [false, T0 + 0.5 * DAY, T0 + 1.5 * DAY],
      [true, T0 + 1.5 * DAY, T0 + 2.5 * DAY],
      [false, T0 + 2.5 * DAY, T0 + 4 * DAY],
    ]);
    expect(spans[1]?.startedBy?.id).toBe(2);
  });

  it("ignores canceled runs and runs going, and gives nothing without a finished run", () => {
    expect(branchSpans([], T0)).toEqual([]);
    const going = run(1, 1, { status: "inProgress", result: undefined, finishTime: undefined });
    expect(branchSpans([going, run(2, 1, { result: "canceled" })], T0 + DAY)).toEqual([]);
  });

  it("stays red while another pipeline is green", () => {
    const other = { pipeline: { id: 2, name: "Lint" } };
    const spans = branchSpans(
      [run(1, 0.2), run(2, 0.4, { ...other }), run(3, 1, { result: "failed" }), run(4, 1.5, other)],
      T0 + 3 * DAY,
    );
    expect(spans.at(-1)?.red).toBe(true);
  });
});

describe("branchLane", () => {
  const runs = [run(1, 0.5), run(2, 1.5, { result: "failed" }), run(3, 2.5)];
  const merges = [merge(14003, "c3", 2.5), merge(14002, "c2", 1.5), merge(14001, "c1", 0.5)];

  it("draws spans in days, a tick per merge and the PR that broke it", () => {
    const lane = branchLane({ id: "r|main", label: "L", runs, merges, days, now: T0 + 4 * DAY });
    expect(lane.spans.map((s) => [s.red, s.start, s.end])).toEqual([
      [false, 0.5, 1.5],
      [true, 1.5, 2.5],
      [false, 2.5, 4],
    ]);
    expect(lane.merges.map((m) => m.pr)).toEqual([14001, 14002, 14003]);
    expect(lane.culprits).toEqual([{ at: 1.5, text: "PR 14002 → red" }]);
    expect(lane.note).toBeUndefined();
  });

  it("names a batch of merges, and falls back to the merge before the span", () => {
    const batch = branchLane({
      id: "r|main",
      label: "L",
      runs: [run(1, 0.5), run(2, 1.5, { result: "failed", sourceVersion: "c9" })],
      merges: [merge(14010, "c9", 1.4), merge(14009, "cx", 1.2), merge(14001, "c1", 0.5)],
      days,
      now: T0 + 3 * DAY,
    });
    expect(batch.culprits[0]?.text).toBe("PR 14010 +1 → red");
    const unknown = branchLane({
      id: "r|main",
      label: "L",
      runs: [run(1, 0.5, { sourceVersion: undefined }), run(2, 1.5, { result: "failed" })],
      merges: [merge(14001, "c1", 1)],
      days,
      now: T0 + 3 * DAY,
    });
    expect(unknown.culprits).toEqual([{ at: 1.5, text: "PR 14001 → red" }]);
  });

  it("says it has no run instead of drawing nothing", () => {
    const lane = branchLane({ id: "r|main", label: "L", runs: [], merges: [], days, now: T0 });
    expect(lane.spans).toEqual([]);
    expect(lane.note).toMatch(/No finished run/);
  });

  it("leaves out merges outside the axis", () => {
    const lane = branchLane({
      id: "r|main",
      label: "L",
      runs,
      merges: [merge(1, "z", -3), merge(2, "y", 9)],
      days,
      now: T0 + 4 * DAY,
    });
    expect(lane.merges).toEqual([]);
  });
});

describe("laneLabel", () => {
  it("names the repository only when there are several", () => {
    expect(laneLabel("main", undefined)).toBe("Pipelines on main");
    expect(laneLabel("main", "web")).toBe("Pipelines on web: main");
  });
});
