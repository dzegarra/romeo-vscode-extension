// Branch areas for the stories: built with the real model (`branchStatus`) from generic runs, so
// the stories draw what the host will send.
import { branchHealth, type Run } from "../../../core/branches/branchHealth.ts";
import type { BranchAreaView } from "../../../core/branches/branchArea.ts";
import type { BranchMerge } from "../../../core/branches/branchMerges.ts";
import { branchStatus, type BranchStatusModel } from "../../../core/branches/branchStatus.ts";
import type { CoverageThresholds } from "../../../core/cards/coverage.ts";
import type { CoverageSummary, RunModel, RunState } from "../../../core/ci/pipelines.ts";

/** The time every story is drawn at. */
export const NOW = new Date("2026-11-03T16:00:00Z");
export const THRESHOLDS: CoverageThresholds = { minimum: 50, target: 70, excellent: 90 };

const MINUTE = 60 * 1000;
const at = (minutesAgo: number) => new Date(NOW.getTime() - minutesAgo * MINUTE).toISOString();

/** Run n, queued `ago` minutes before NOW, `wait` minutes waiting and `took` minutes long. */
function run(id: number, ago: number, overrides: Partial<Run> = {}, wait = 2, took = 40): Run {
  return {
    id,
    pipeline: { id: 1, name: "Web-CI" },
    branch: "main",
    reason: "batchedCI",
    status: "completed",
    result: "succeeded",
    queueTime: at(ago),
    startTime: at(ago - wait),
    finishTime: at(ago - wait - took),
    sourceVersion: `c${String(id)}`,
    requestedFor: { displayName: "Ana Ruiz", id: "ana" },
    webUrl: `https://dev.azure.com/org/project/_build/results?buildId=${String(id)}`,
    ...overrides,
  };
}
const going = { status: "inProgress", result: undefined, finishTime: undefined } as const;
const queued = {
  status: "notStarted",
  result: undefined,
  startTime: undefined,
  finishTime: undefined,
} as const;
const failed = { result: "failed" } as const;

const merge = (id: number, commit: string, title?: string): BranchMerge => ({
  pullRequestId: id,
  at: NOW.toISOString(),
  commit,
  ...(title ? { title } : {}),
});

interface Setup {
  runs: Run[];
  merges?: BranchMerge[];
  mine?: number[];
  details?: ReadonlyMap<number, RunModel>;
  coverage?: ReadonlyMap<number, CoverageSummary>;
  known?: ReadonlyMap<number, RunState>;
  progress?: boolean;
  now?: Date;
  branch?: string;
}

function model(setup: Setup): BranchStatusModel {
  const now = setup.now ?? NOW;
  const merges = setup.merges ?? [];
  return branchStatus({
    branch: setup.branch ?? "main",
    runs: setup.runs,
    health: branchHealth(setup.runs, setup.branch ?? "main", [], now, new Map(), merges),
    known: setup.known ?? new Map(),
    details: setup.details ?? new Map(),
    merges,
    coverage: setup.coverage,
    progress: setup.progress
      ? { step: "Run tests", index: 20, total: 43, waiting: false }
      : undefined,
    userId: "me",
    isMine: (id) => setup.mine?.includes(id) ?? false,
    now,
  });
}

const cover = (percent: number): CoverageSummary => ({
  percent,
  covered: Math.round(percent * 430),
  total: 43000,
});

/** Eight green runs over the last day, one failed in the middle and one long wait; coverage on the green ones. */
const calmRuns: Run[] = [
  run(101, 1500, {}, 3, 41),
  run(102, 1260, {}, 8, 34),
  run(103, 1080, {}, 2, 46),
  run(104, 900, failed, 5, 38),
  run(105, 780, {}, 4, 47),
  run(106, 600, {}, 134, 54),
  run(107, 420, {}, 6, 52),
  run(108, 240, {}, 3, 49),
];
const calmMerges = [
  merge(14001, "c101"),
  merge(14010, "c102"),
  merge(14022, "c103"),
  merge(14031, "c105"),
  merge(14040, "c106"),
  merge(14046, "c107"),
  merge(14052, "c108", "Saved cards"),
];
const calmCoverage = new Map(
  [101, 102, 103, 105, 106, 107, 108].map((id, index) => [id, cover(62 + index * 0.9)]),
);

export const calm = model({
  runs: calmRuns,
  merges: calmMerges,
  coverage: calmCoverage,
  details: new Map([
    [104, { id: 104, pipeline: "Web-CI", state: "failed", url: "", failedStep: "Run tests" }],
  ]),
});

export const noRuns = model({ runs: [] });

export const running = model({
  runs: [
    ...calmRuns,
    run(109, 45, { ...going, startTime: at(30) }, 15, 0),
    run(110, 20, { ...queued, queueTime: at(20) }),
  ],
  merges: [...calmMerges, merge(14060, "c109", "Retry the payment")],
  coverage: calmCoverage,
  mine: [14060],
  progress: true,
});

const brokenRuns = [...calmRuns, run(109, 150, failed, 4, 37), run(110, 60, failed, 3, 36)];
const brokenDetails = new Map<number, RunModel>([
  [109, { id: 109, pipeline: "Web-CI", state: "failed", url: "", failedStep: "Run tests" }],
  [110, { id: 110, pipeline: "Web-CI", state: "failed", url: "", failedStep: "Run tests" }],
]);
const brokenMerges = [
  ...calmMerges,
  merge(13989, "c109", "Modbus polling"),
  merge(13995, "c110", "Sensor labels"),
];

export const broken = model({
  runs: brokenRuns,
  merges: brokenMerges,
  details: brokenDetails,
  coverage: calmCoverage,
});

export const brokenByMe = model({
  runs: brokenRuns,
  merges: brokenMerges,
  details: brokenDetails,
  coverage: calmCoverage,
  mine: [13989],
});

/** The fixed story is drawn a few minutes after the green run that fixed the branch. */
export const FIXED_NOW = new Date(NOW.getTime() - 40 * MINUTE);
export const fixed = model({
  runs: [...calmRuns.slice(4), run(109, 210, failed, 4, 37), run(110, 90, {}, 3, 41)],
  merges: [...calmMerges, merge(13989, "c109", "Modbus polling")],
  details: brokenDetails,
  coverage: calmCoverage,
  now: FIXED_NOW,
});

const area = (
  repositoryId: string,
  repository: string,
  status: BranchStatusModel,
): BranchAreaView => ({
  repositoryId,
  repository,
  branch: status.branch,
  status,
  thresholds: THRESHOLDS,
});

const release = model({
  branch: "release/2.4",
  runs: calmRuns.map((r) => ({
    ...r,
    branch: "release/2.4",
    pipeline: { id: 2, name: "Release-CI" },
  })),
  merges: calmMerges,
});

export const stacked: BranchAreaView[] = [
  area("repo-web", "example-web", running),
  area("repo-web", "example-web", release),
];

export const stackedEmpty: BranchAreaView[] = [
  area("repo-web", "example-web", calm),
  area("repo-web", "example-web", { ...noRuns, branch: "release/2.5" }),
];

export const twoRepositories: BranchAreaView[] = [
  area("repo-web", "example-web", broken),
  area("repo-api", "example-api", calm),
];
