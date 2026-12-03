import { describe, expect, it } from "vitest";
import { branchHealth } from "./branchHealth";
import type { BranchMerge } from "./branchMerges";
import {
  branchStatus,
  branchTexts,
  chartRuns,
  coverageTooltip,
  goingCardTexts,
  goingPercent,
  runDay,
  runPerson,
  runRowTexts,
  runTimes,
  runTimesLabel,
  timeScale,
  waitingCardTexts,
  type BranchStatusInput,
} from "./branchStatus";
import type { Run } from "./branchHealth";
import type { RunState } from "../ci/pipelines";

const NOW = new Date("2026-11-03T16:00:00Z");
const MINUTE = 60 * 1000;
const clock = (iso: string) => iso.slice(11, 16);

/** Run n of the pipeline on main: queued at hh:00, 40 minutes long, built commit cN */
const run = (id: number, hour: number, overrides: Partial<Run> = {}): Run => ({
  id,
  pipeline: { id: 1, name: "UI-PR-Pipeline" },
  branch: "main",
  reason: "batchedCI",
  status: "completed",
  result: "succeeded",
  queueTime: `2026-11-03T${String(hour).padStart(2, "0")}:00:00Z`,
  startTime: `2026-11-03T${String(hour).padStart(2, "0")}:05:00Z`,
  finishTime: `2026-11-03T${String(hour).padStart(2, "0")}:45:00Z`,
  sourceVersion: `c${id}`,
  requestedFor: { displayName: "Ana", id: "ana" },
  webUrl: `https://dev.azure.com/o/p/_build/results?buildId=${id}`,
  ...overrides,
});
const running = { status: "inProgress", result: undefined, finishTime: undefined } as const;
const queued = {
  status: "notStarted",
  result: undefined,
  startTime: undefined,
  finishTime: undefined,
} as const;

/** The merge commits of the runs: run n built PR n*10 (and 51 as well for run 5), newest first */
const MERGES: BranchMerge[] = [
  { pullRequestId: 60, at: "2026-11-03T14:50:00Z", commit: "c6" },
  { pullRequestId: 51, at: "2026-11-03T13:50:00Z", commit: "x51" },
  { pullRequestId: 50, at: "2026-11-03T13:40:00Z", commit: "c5" },
  { pullRequestId: 40, at: "2026-11-03T12:50:00Z", commit: "c4" },
  { pullRequestId: 30, at: "2026-11-03T11:50:00Z", commit: "c3" },
  { pullRequestId: 20, at: "2026-11-03T10:50:00Z", commit: "c2" },
  { pullRequestId: 10, at: "2026-11-03T09:50:00Z", commit: "c1" },
];

function input(runs: Run[], overrides: Partial<BranchStatusInput> = {}): BranchStatusInput {
  const merges = "merges" in overrides ? overrides.merges : MERGES;
  return {
    branch: "main",
    runs,
    health: branchHealth(runs, "main", [], NOW, new Map(), merges ?? []),
    known: new Map<number, RunState>(),
    details: new Map(),
    merges,
    isMine: () => false,
    now: NOW,
    ...overrides,
  };
}

describe("branchStatus", () => {
  it("is calm while green with nothing going, with the last runs newest first and the merges each built", () => {
    const model = branchStatus(input([run(1, 10), run(2, 11), run(3, 12), run(4, 13)]));
    expect(model.tone).toBe("calm");
    expect(model.history[0]?.requestedBy).toEqual({
      name: "Ana",
      initials: "AN",
      colour: expect.any(Number),
      you: false,
    });
    expect(model.history.map((r) => [r.id, r.merges])).toEqual([
      [4, [40]],
      [3, [30]],
      [2, [20]],
      // No run before it, but its own commit is a squash commit
      [1, [10]],
    ]);
    expect(branchTexts(model, NOW, clock)).toEqual({
      state: "✓ green",
      run: undefined,
      line: "Last run 4 · 13:45 · 40m",
    });
  });

  it("names no merge for a run whose commit is not a squash commit", () => {
    const model = branchStatus(input([run(1, 10), run(7, 11)], { merges: MERGES }));
    expect(model.history.find((r) => r.id === 7)?.merges).toBeUndefined();
  });

  it("is running with the run going and the one waiting behind it", () => {
    const model = branchStatus(
      input(
        [
          run(4, 12),
          run(5, 13),
          run(6, 15, { ...running, startTime: "2026-11-03T15:30:00Z" }),
          run(7, 15, { ...queued, queueTime: "2026-11-03T15:40:00Z" }),
        ],
        {
          progress: { step: "Run tests", index: 20, total: 43, waiting: false },
          isMine: (id) => id === 51,
        },
      ),
    );
    expect(model.tone).toBe("running");
    expect(model.going).toMatchObject({
      id: 6,
      rerun: false,
      usualMs: 40 * MINUTE,
      merges: [60, 51],
      mine: [51],
    });
    expect(model.waiting).toMatchObject({ id: 7, after: 6 });
    expect(model.history[0]).toMatchObject({ id: 5, merges: [50] });
    expect(branchTexts(model, NOW, clock)).toEqual({
      state: "⟳ running",
      run: "Run 6 at Run tests · step 20 of 43 · ends ≈ 16:10",
      line: "Last run ✓ 13:45 · +1 waiting",
    });
    expect(goingPercent(model.going, NOW)).toBe(75);
    expect(goingCardTexts(model.going!, NOW, clock)).toEqual({
      title: "Run 6 · since 15:30",
      detail: "At Run tests · step 20 of 43 · ends ≈ 16:10",
      mergesLabel: "Builds 2 merges:",
      merges: [
        { id: 60, mine: false },
        { id: 51, mine: true },
      ],
    });
    expect(waitingCardTexts(model.waiting!, clock)).toMatchObject({
      title: "Run 7 · queued 15:40",
      detail: "Starts after run 6",
      merges: [],
    });
    expect(runRowTexts(model.history[0]!, clock)).toEqual({
      title: "5 · 40m",
      merges: [{ id: 50, mine: false }],
      more: 0,
      note: undefined,
      when: "13:45",
    });
    expect(runTimes(model.going!, NOW)).toEqual({
      id: 6,
      state: "running",
      waitMs: 30 * MINUTE,
      runMs: 30 * MINUTE,
      restMs: 10 * MINUTE,
    });
    expect(chartRuns(model, NOW).map((r) => r.id)).toEqual([4, 5, 6]);
  });

  it("is broken by the merges of the run that turned it red, and 'mine' when one of them is the user's", () => {
    const other = branchStatus(
      input([run(4, 12), run(5, 13, { result: "failed" }), run(6, 14, { result: "failed" })]),
    );
    expect(other.tone).toBe("broken");
    expect(other.broken).toEqual({
      since: "2026-11-03T13:45:00Z",
      failure: "UI-PR-Pipeline · Failed in 40m",
      by: {
        text: "Broken by PR 50",
        pullRequest: { id: 50, mine: false },
        more: 0,
        who: runPerson("Ana"),
      },
    });
    expect(branchTexts(other, NOW, clock)).toMatchObject({
      state: "✗ broken · 2h 15m",
      line: "Last run ✗ 14:45 · nothing going",
    });
    const batch = [run(4, 12), run(5, 13), run(6, 14, { result: "failed" })];
    const mine = branchStatus(input(batch, { isMine: (id) => id === 51 }));
    expect(mine.tone).toBe("mine");
    expect(mine.broken?.by).toEqual({
      text: "Broken by your PR 51 +1",
      pullRequest: { id: 51, mine: true },
      more: 1,
    });
  });

  it("names the PR of a squash commit with its title, and the first failed run otherwise", () => {
    const merges: BranchMerge[] = [
      { pullRequestId: 13989, at: "2026-11-03T13:00:00Z", commit: "c5", title: "Modbus polling" },
    ];
    const failed = run(5, 13, { result: "failed" });
    expect(branchStatus(input([run(4, 12), failed], { merges })).broken?.by).toMatchObject({
      text: "Broken by PR 13989 Modbus polling",
      pullRequest: { id: 13989, mine: false },
      title: "Modbus polling",
      who: { name: "Ana" },
    });
    const mine = branchStatus(
      input([run(4, 12), failed], { merges, isMine: (id) => id === 13989 }),
    );
    expect(mine.broken?.by).toMatchObject({
      text: "Broken by your PR 13989 Modbus polling",
      pullRequest: { mine: true },
    });
    expect(mine.broken?.by.who).toBeUndefined();
    // Scheduled run: no squash commit, no PR named
    const scheduled = run(5, 13, { result: "failed", reason: "schedule", sourceVersion: "zz" });
    expect(branchStatus(input([scheduled], { merges })).broken?.by).toMatchObject({
      text: "First failed run: scheduled",
      who: { name: "Ana" },
    });
  });

  it("describes the failure of red runs with their details, and the run that fixed it", () => {
    const red = run(5, 13, { result: "failed" });
    const details = new Map([
      [
        5,
        {
          id: 5,
          pipeline: "P",
          definitionId: 1,
          state: "failed" as const,
          url: "",
          failedStep: "Run tests",
        },
      ],
    ]);
    const soon = new Date("2026-11-03T15:50:00Z");
    const model = branchStatus(input([run(4, 12), red, run(6, 15)], { details, now: soon }));
    expect(model.tone).toBe("fixed");
    expect(model.fixed).toEqual({ runId: 6, at: "2026-11-03T15:45:00Z", redMs: 2 * 60 * MINUTE });
    expect(branchTexts(model, soon, clock)).toMatchObject({
      state: "✓ green again",
      run: "Fixed by run 6 at 15:45, after 2h 00m red",
    });
    expect(runRowTexts(model.history[0]!, clock).title).toBe("6 · 40m · green again");
    expect(runRowTexts(model.history[1]!, clock).title).toBe("5 · 40m · failed at Run tests");
    expect(branchStatus(input([run(4, 12), red, run(6, 15)], { details })).tone).toBe("calm");
  });

  it("marks a re-run of the failed jobs, which gets no estimate", () => {
    const model = branchStatus(
      input([run(4, 12), run(5, 13, running)], { known: new Map([[5, "failed"]]) }),
    );
    expect(model.going).toMatchObject({ id: 5, rerun: true });
    expect(goingPercent(model.going, NOW)).toBeUndefined();
    expect(branchTexts(model, NOW, clock).run).toBe("Failed jobs re-running");
  });

  it("says a long wait for an agent in the row of the run", () => {
    const waited = run(5, 13, { startTime: "2026-11-03T13:30:00Z" });
    const row = runRowTexts(branchStatus(input([run(4, 12), waited])).history[0]!, clock);
    expect(row.note).toBe("waited 30m for an agent");
  });

  it("shows the user's merge first with the others as +n, and the user's runs in their colour", () => {
    const model = branchStatus(
      input([run(3, 11), run(4, 12)], { isMine: (id) => id === 30, userId: "ana" }),
    );
    const r = { ...model.history[0]!, merges: [40, 41, 30], mine: [30] };
    expect(runRowTexts(r, clock)).toMatchObject({ merges: [{ id: 30, mine: true }], more: 2 });
    expect(model.history[0]?.requestedBy?.you).toBe(true);
  });
});

describe("coverage of the branch", () => {
  const summary = (percent: number) => ({ percent, covered: percent * 10, total: 1000 });

  it("takes the newest green run with coverage and its change since the previous green run of the same pipeline", () => {
    const other = { pipeline: { id: 2, name: "RMC" } };
    const runs = [run(2, 10), run(3, 11, other), run(4, 12, { result: "failed" }), run(5, 13)];
    const coverage = new Map([
      [2, summary(65.2)],
      [3, summary(30)],
      [5, summary(65.6)],
    ]);
    const model = branchStatus(input(runs, { coverage }));
    expect(model.coverage).toEqual({
      runId: 5,
      pipeline: "UI-PR-Pipeline",
      percent: 65.6,
      covered: 656,
      total: 1000,
      delta: 0.4,
      previousRunId: 2,
    });
    expect(model.history.find((r) => r.id === 4)?.coverage).toBeUndefined();
    expect(model.history.find((r) => r.id === 3)?.coverage?.delta).toBeUndefined();
    expect(coverageTooltip(model.coverage!)).toBe(
      "Lines covered by run 5 of UI-PR-Pipeline: 656 of 1,000 · +0.4 points since run 2",
    );
  });
});

describe("waited vs ran", () => {
  it("measures the wait for an agent and the run, a queued run waiting until now", () => {
    const waited = branchStatus(input([run(4, 12, { startTime: "2026-11-03T12:30:00Z" })]))
      .history[0]!;
    expect(runTimes(waited, NOW)).toMatchObject({
      waitMs: 30 * MINUTE,
      runMs: 15 * MINUTE,
      restMs: 0,
    });
    const q = branchStatus(
      input([run(7, 15, { ...queued, queueTime: "2026-11-03T15:40:00Z" })]),
    ).waiting!;
    expect(runTimes(q, NOW)).toMatchObject({ waitMs: 20 * MINUTE, runMs: 0 });
    expect(runTimesLabel(runTimes(q, NOW))).toBe("Waited 20m for an agent");
    expect(runTimesLabel(runTimes(waited, NOW))).toBe("Waited 30m for an agent · ran 15m");
  });

  it("scales to twice the median run, so one long wait does not flatten the others", () => {
    const times = (total: number) => ({
      id: 1,
      state: "succeeded" as const,
      waitMs: 0,
      runMs: total * MINUTE,
      restMs: 0,
    });
    expect(timeScale([times(40), times(50), times(300)])).toBe(100 * MINUTE);
    expect(timeScale([])).toBe(MINUTE);
  });
});

describe("runDay", () => {
  it("groups by today, yesterday, then the date", () => {
    const format = () => "Fri 30 Oct";
    expect(runDay("2026-11-03T09:00:00", new Date("2026-11-03T16:00:00"), format)).toBe("Today");
    expect(runDay("2026-11-02T09:00:00", new Date("2026-11-03T16:00:00"), format)).toBe(
      "Yesterday",
    );
    expect(runDay("2026-10-30T09:00:00", new Date("2026-11-03T16:00:00"), format)).toBe(
      "Fri 30 Oct",
    );
  });
});
