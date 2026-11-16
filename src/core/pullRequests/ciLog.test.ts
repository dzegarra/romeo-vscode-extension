import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURES_DIR, loadFixture } from "../../../test/fixtures";
import type { PolicyEvaluation } from "../answers";
import {
  ciDocument,
  failedBuildId,
  failedTask,
  firstErrorLine,
  logWindow,
  type TimelineRecord,
} from "./ciLog";
import { BUILD_POLICY } from "./status";

// The failed build of the seed (PR "CI fails" of playground, Agile): timeline and the log of its
// failed step, recorded 2026-11-16 (API-BLD-5).
const timeline = loadFixture<{ records: TimelineRecord[] }>("agile/builds/timeline-failed.json");
const log = readFileSync(join(FIXTURES_DIR, "agile/builds/log-failed-task.txt"), "utf8");

const evaluation = (status: string, buildId?: number, type = BUILD_POLICY): PolicyEvaluation => ({
  evaluationId: "e",
  status,
  configuration: { isEnabled: true, isBlocking: true, type: { id: type } },
  ...(buildId !== undefined ? { context: { buildId } } : {}),
});

describe("failedBuildId", () => {
  it("takes the build of the first failed build evaluation", () => {
    expect(
      failedBuildId([
        evaluation("approved", 1),
        evaluation("queued"),
        evaluation("rejected", 13),
        evaluation("broken", 14),
      ]),
    ).toBe(13);
  });
  it("is undefined when no failed evaluation names a build", () => {
    expect(failedBuildId([evaluation("rejected"), evaluation("approved", 3)])).toBeUndefined();
    expect(failedBuildId([evaluation("rejected", 5, "other")])).toBeUndefined();
  });
});

describe("on the recorded failed build", () => {
  it("finds the failed step, not the failed phase, job or stage", () => {
    const t = failedTask(timeline.records);
    expect(t?.name).toBe("Seeded check");
    expect(t?.log?.id).toBe(6);
  });
  it("reads the line of its first error", () => {
    expect(firstErrorLine(failedTask(timeline.records)!)).toBe(16);
  });
  it("asks for the lines before the error, up to it", () => {
    expect(logWindow(16, undefined)).toEqual({ startLine: 1, endLine: 16 });
    expect(logWindow(200, undefined)).toEqual({ startLine: 150, endLine: 200 });
  });
  it("makes the document: no timestamps, the error named", () => {
    const task = failedTask(timeline.records)!;
    const doc = ciDocument({ prId: 14, buildId: 13, task, startLine: 1, text: log });
    expect(doc).toContain('Pull request !14: build 13 failed at the step "Seeded check".');
    expect(doc).toContain("Error: Bash exited with code '1'.");
    expect(doc).toContain("Log lines 1 to 17:");
    expect(doc).toContain("\nci-mode: fail\nSeeded failure\n");
    expect(doc).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });
});

describe("failedTask and logWindow edge cases", () => {
  const rec = (over: Partial<TimelineRecord>): TimelineRecord => ({
    id: "x",
    parentId: null,
    type: "Step",
    name: "t",
    order: 1,
    result: "failed",
    log: { id: 1 },
    ...over,
  });
  it("takes the first failed leaf by order and ignores one with no log", () => {
    const a = rec({ id: "a", name: "late", order: 5, log: { id: 2 } });
    const b = rec({ id: "b", name: "early", order: 2, log: { id: 3 } });
    const c = rec({ id: "c", name: "nolog", order: 1, log: null });
    expect(failedTask([a, b, c])?.name).toBe("early");
    expect(failedTask([rec({ result: "succeeded" })])).toBeUndefined();
  });
  it("skips a failed record that has a failed record under it", () => {
    const job = rec({ id: "job", name: "job", order: 1 });
    const step = rec({ id: "step", parentId: "job", name: "step", order: 3 });
    expect(failedTask([job, step])?.name).toBe("step");
  });
  it("has no error line without a numbered error issue", () => {
    expect(
      firstErrorLine({ issues: [{ type: "warning", data: { logFileLineNumber: "3" } }] }),
    ).toBe(undefined);
    expect(firstErrorLine({ issues: [{ type: "error", message: "x" }] })).toBeUndefined();
    expect(firstErrorLine({})).toBeUndefined();
  });
  it("falls back to the tail, then the head", () => {
    expect(logWindow(undefined, 300)).toEqual({ startLine: 201, endLine: 300 });
    expect(logWindow(undefined, 20)).toEqual({ startLine: 1, endLine: 20 });
    expect(logWindow(undefined, undefined)).toEqual({ startLine: 1, endLine: 100 });
  });
});
