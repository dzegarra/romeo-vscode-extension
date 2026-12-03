import { describe, expect, it } from "vitest";
import { loadFixture } from "../../../test/fixtures";
import type { PolicyEvaluation } from "../answers";
import type { TimelineRecord } from "../pullRequests/ciLog";
import { BUILD_POLICY } from "../pullRequests/status";
import { failedTaskOf, failureOf, finishedRunOf, firstMessageLine } from "./failure";

const task = (name: string, order: number, result: string, issues?: TimelineRecord["issues"]) =>
  ({
    id: name,
    parentId: "j",
    type: "Task",
    name,
    order,
    result,
    log: null,
    ...(issues ? { issues } : {}),
  }) satisfies TimelineRecord;

describe("failedTaskOf (port of the old one)", () => {
  it("the first failed task by order", () => {
    const records = [task("B", 3, "failed"), task("A", 2, "failed"), task("ok", 1, "succeeded")];
    expect(failedTaskOf(records)?.name).toBe("A");
  });

  it("skips Publish steps unless only those failed", () => {
    expect(
      failedTaskOf([task("Publish results", 1, "failed"), task("Lint", 2, "failed")])?.name,
    ).toBe("Lint");
    expect(failedTaskOf([task("Publish results", 1, "failed")])?.name).toBe("Publish results");
  });

  it("only tasks count, not the phase named like one (API-BLD-5)", () => {
    const records = loadFixture<{ records: TimelineRecord[] }>("agile/builds/timeline-failed.json");
    expect(failedTaskOf(records.records)).toMatchObject({ type: "Task", name: "Seeded check" });
  });

  it("none failed: undefined", () => {
    expect(failedTaskOf([task("a", 1, "succeeded")])).toBeUndefined();
  });
});

describe("failureOf", () => {
  it("text is the step, the tip its first error line without colour codes", () => {
    const issues = [
      { type: "warning", message: "careful" },
      { type: "error", message: "\u001b[31m  boom   here\u001b[0m\nsecond line" },
    ];
    expect(failureOf([task("Lint", 1, "failed", issues)])).toEqual({
      text: "Failed at Lint",
      tip: "boom here",
    });
  });

  it("without an error issue the tip repeats the text; none failed gives undefined", () => {
    expect(failureOf([task("Lint", 1, "failed")])).toEqual({
      text: "Failed at Lint",
      tip: "Failed at Lint",
    });
    expect(failureOf([])).toBeUndefined();
  });

  it("cuts a long line", () => {
    expect(firstMessageLine("x".repeat(300))).toHaveLength(140);
  });
});

describe("finishedRunOf", () => {
  const build = (status: string, buildId?: number, type = BUILD_POLICY): PolicyEvaluation => ({
    evaluationId: `${status}${buildId}`,
    status,
    configuration: { isEnabled: true, isBlocking: true, type: { id: type } },
    ...(buildId === undefined ? {} : { context: { buildId } }),
  });

  it("the newest build that ended, failed or not", () => {
    expect(finishedRunOf([build("approved", 5), build("rejected", 7)])).toEqual({
      buildId: 7,
      failed: true,
    });
    expect(finishedRunOf([build("approved", 5)])).toEqual({ buildId: 5, failed: false });
  });

  it("running, queued, no build id or another policy: none", () => {
    expect(
      finishedRunOf([
        build("running", 9),
        build("queued"),
        build("approved", 3, "other-policy"),
        build("notApplicable", 4),
      ]),
    ).toBeUndefined();
  });
});
