import { describe, expect, it } from "vitest";
import type { BuildLite } from "../team/pullRequests";
import type { PolicyEvaluation } from "../answers";
import { policyRunToOpen, runToOpen } from "./lastRun";

const run = (id: number, queueTime: string, extra: Partial<BuildLite> = {}): BuildLite => ({
  id,
  queueTime,
  sourceVersion: "c1",
  ...extra,
});

describe("runToOpen", () => {
  it("has none without runs", () => {
    expect(runToOpen([])).toBeUndefined();
  });

  it("takes the latest run", () => {
    const runs = [
      run(1, "2026-01-01T10:00:00Z", { result: "succeeded" }),
      run(2, "2026-01-01T11:00:00Z", { result: "succeeded" }),
    ];
    expect(runToOpen(runs)?.id).toBe(2);
  });

  it("takes a failed run first among the runs of one push", () => {
    const runs = [
      run(1, "2026-01-01T10:00:00Z", { result: "failed" }),
      run(2, "2026-01-01T10:05:00Z", { result: "succeeded" }),
      run(3, "2026-01-01T10:06:00Z", { result: "failed" }),
      run(4, "2026-01-01T10:07:00Z", { result: "succeeded" }),
    ];
    expect(runToOpen(runs)?.id).toBe(3);
  });

  it("ignores a failed run of an older push", () => {
    const runs = [
      run(1, "2026-01-01T10:00:00Z", { result: "failed", sourceVersion: "c0" }),
      run(2, "2026-01-01T11:00:00Z", { result: "succeeded", sourceVersion: "c1" }),
    ];
    expect(runToOpen(runs)?.id).toBe(2);
  });

  it("breaks a tie of time by the higher id, and copes with no time", () => {
    expect(runToOpen([run(5, "2026-01-01T10:00:00Z"), run(6, "2026-01-01T10:00:00Z")])?.id).toBe(6);
    expect(runToOpen([{ id: 7 }, { id: 8 }])?.id).toBe(8);
  });
});

describe("policyRunToOpen (019b US3)", () => {
  const ev = (status: string, buildId?: number, typeId = "t"): PolicyEvaluation => ({
    evaluationId: `e${buildId ?? 0}${status}`,
    status,
    configuration: { isEnabled: true, isBlocking: true, type: { id: typeId } },
    ...(buildId !== undefined ? { context: { buildId } } : {}),
  });

  it("opens the build a policy names", () => {
    expect(policyRunToOpen([ev("approved", 7)])).toBe(7);
  });

  it("takes the rejected one's build among two policies", () => {
    expect(policyRunToOpen([ev("rejected", 5), ev("approved", 9)])).toBe(5);
  });

  it("takes the highest build among equals", () => {
    expect(policyRunToOpen([ev("approved", 5), ev("approved", 9)])).toBe(9);
    expect(policyRunToOpen([ev("rejected", 5), ev("rejected", 6)])).toBe(6);
  });

  it("has none without a build (no policy, or a draft without build)", () => {
    expect(policyRunToOpen([])).toBeUndefined();
    expect(policyRunToOpen([ev("queued", undefined)])).toBeUndefined();
  });

  it("goes by the build id, not by the policy type", () => {
    expect(
      policyRunToOpen([ev("approved", undefined, "0609b952-1397-4640-95ec-e00a01b2c241")]),
    ).toBeUndefined();
  });
});
