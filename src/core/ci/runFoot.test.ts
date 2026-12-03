import { describe, expect, it } from "vitest";
import type { RunModel } from "./pipelines";
import { cardCiRun, prRunFoot } from "./runFoot";

const MINUTE = 60 * 1000;
const start = Date.parse("2026-11-10T09:00:00Z");

const run = (overrides: Partial<RunModel> = {}): RunModel => ({
  id: 72088,
  pipeline: "User-Interface-PR-Pipeline",
  definitionId: 5,
  state: "running",
  url: "",
  startTime: new Date(start).toISOString(),
  ...overrides,
});

describe("cardCiRun (PRCARD-8)", () => {
  it("shows the share of the usual duration used, the step and the time left", () => {
    const ci = cardCiRun(
      run({
        usualMs: 40 * MINUTE,
        progress: { step: "Run tests", index: 20, total: 43, waiting: false },
      }),
      start + 28 * MINUTE,
    );
    expect(ci).toMatchObject({ state: "running", runId: 72088, pct: 70, late: false });
    expect(ci.text).toBe("Run tests · 20/43 · ≈ 12m left");
    expect(ci.tip).toMatch(
      /^CI running · run 72088 · At Run tests · step 20 of 43 · ends ≈ \d\d:\d\d$/,
    );
  });

  it("turns full and late past the usual duration", () => {
    const ci = cardCiRun(run({ usualMs: 40 * MINUTE }), start + 52 * MINUTE);
    expect(ci).toMatchObject({ pct: 100, late: true, text: "longer than usual (~40m)" });
  });

  it("keeps a multi-part usual duration unbreakable", () => {
    const ci = cardCiRun(run({ usualMs: 65 * MINUTE }), start + 90 * MINUTE);
    expect(ci?.text).toContain("(~1h\u00a005m)");
  });

  it("has no bar without a usual duration, and says how long it runs", () => {
    const ci = cardCiRun(run(), start + 12 * MINUTE);
    expect(ci.pct).toBeUndefined();
    expect(ci.text).toBe("running 12m");
  });

  it("says a queued run, or a running one whose job has no agent, waits for one", () => {
    expect(cardCiRun(run({ state: "queued" }), start)).toMatchObject({
      state: "queued",
      text: "waiting for an agent",
      tip: "CI queued · run 72088",
    });
    const waiting = cardCiRun(
      run({ progress: { step: "", index: 0, total: 0, waiting: true } }),
      start + MINUTE,
    );
    expect(waiting.text).toBe("waiting for an agent · running 1m");
  });
});

describe("prRunFoot", () => {
  const coverage = { percent: 82.4, covered: 824, total: 1000, delta: 0.6, files: [] };

  it("gives the tests of every green pipeline and the first coverage when all passed (PRCARD-7)", () => {
    const foot = prRunFoot(
      [
        run({
          id: 1,
          state: "succeeded",
          tests: { total: 400, failed: 0, failedTests: [] },
          coverage,
        }),
        run({
          id: 2,
          state: "succeeded",
          pipeline: "Lint",
          tests: { total: 12, failed: 0, failedTests: [] },
        }),
      ],
      { now: start, coverage: { minimum: 60, target: 80, excellent: 95 } },
    );
    expect(foot.ci).toBeUndefined();
    expect(foot.tests).toEqual({ count: 412, tip: "412 tests passed in 2 runs" });
    expect(foot.coverage).toEqual({
      percent: 82.4,
      delta: 0.6,
      level: "good",
      tip: "Lines covered by run 1 of User-Interface-PR-Pipeline: 824 of 1,000 · +0.6 points since the previous run of this PR",
    });
  });

  it("colours the coverage with the thresholds given", () => {
    const foot = prRunFoot([run({ state: "succeeded", coverage })], {
      coverage: { minimum: 85, target: 90, excellent: 95 },
    });
    expect(foot.coverage?.level).toBe("low");
  });

  it("shows the run going first, a running one before a queued one", () => {
    const foot = prRunFoot(
      [
        run({ id: 1, state: "queued" }),
        run({ id: 2 }),
        run({ id: 3, state: "succeeded", coverage }),
      ],
      {
        now: start,
      },
    );
    expect(foot).toEqual({ ci: expect.objectContaining({ runId: 2 }) });
  });

  it("shows nothing when nothing is known of a failed run, a run was canceled, or without runs", () => {
    expect(
      prRunFoot([run({ state: "failed" }), run({ id: 2, state: "succeeded", coverage })], {}),
    ).toEqual({});
    expect(prRunFoot([run({ state: "canceled" })], {})).toEqual({});
    expect(prRunFoot([], {})).toEqual({});
  });
});

describe("prRunFoot of a failed run (PRCARD-9)", () => {
  it("gives the causes read from the log of the failed step, and the run to open", () => {
    const foot = prRunFoot(
      [
        run({ id: 1, state: "succeeded" }),
        run({
          id: 74521,
          state: "failed",
          failedStep: "Build UI bundles (PRs)",
          failureCauses: ["TS2307 A.tsx:5 Cannot find module", "@acme/fui:tsc failed"],
        }),
      ],
      {},
    );
    expect(foot).toEqual({
      failure: {
        runId: 74521,
        text: "TS2307 A.tsx:5 Cannot find module",
        more: 1,
        tip: [
          "User-Interface-PR-Pipeline · run 74521 failed at Build UI bundles (PRs)",
          "• TS2307 A.tsx:5 Cannot find module",
          "• @acme/fui:tsc failed",
          "Click to open the run",
        ].join("\n"),
      },
    });
  });

  it("gives the failed tests when tests failed, counting the ones not listed", () => {
    const failure = prRunFoot(
      [
        run({
          state: "failed",
          tests: {
            total: 188,
            failed: 4,
            failedTests: [
              { title: "opens the run", file: "a.test.ts", error: "expected 1 to be 2" },
              { title: "closes it", file: "a.test.ts", error: "" },
            ],
          },
        }),
      ],
      {},
    ).failure;
    expect(failure).toMatchObject({ runId: 72088, text: "opens the run failed", more: 3 });
    expect(failure?.tip.split("\n")).toEqual([
      "User-Interface-PR-Pipeline · run 72088 failed",
      "• opens the run failed · expected 1 to be 2",
      "• closes it failed",
      "… and 2 more",
      "Click to open the run",
    ]);
  });

  it("names the same run as the status line: a failed one before a partly succeeded one", () => {
    const foot = prRunFoot(
      [
        run({ id: 1, state: "partial", failureCauses: ["a"] }),
        run({ id: 2, state: "failed", failureCauses: ["b"] }),
      ],
      {},
    );
    expect(foot.failure).toMatchObject({ runId: 2, text: "b" });
  });
});
