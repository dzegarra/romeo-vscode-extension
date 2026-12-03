/** The text of the notification of a finished CI run (024 US2, OLD `finishedRunMessage`). Pure */
import { describeRun, hasFailedTests, type CoverageSummary, type RunModel } from "./pipelines";
import type { FinishedRun } from "./runsPolling";

const SEPARATOR = " · ";
const MAX_NAMED_TESTS = 3;
/** The command that opens a work item's Details panel (commands/details.ts). */
export const OPEN_DETAILS_COMMAND = "romeo-azdo.details.open";

export interface LinkedWorkItem {
  id: number;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** "PR 13713: Title", "Merge of PR 13837 into main", "Branch exp/x" */
export function finishedRunSubject(finished: FinishedRun, title?: string): string {
  switch (finished.kind) {
    case "pullRequest":
      return `PR ${finished.pullRequestId}${title ? `: ${title}` : ""}`;
    case "merge":
      return `Merge of PR ${finished.pullRequestId} into ${finished.targetBranch}`;
    case "branch":
      return `Branch ${finished.branch}`;
  }
}

/** "[#1234](command:…)": opens the work item's Details panel. */
export function openDetailsLink(id: number): string {
  const args = encodeURIComponent(JSON.stringify([id]));
  return `[#${id}](command:${OPEN_DETAILS_COMMAND}?${args})`;
}

/** "WIs #1234, #5678"; empty without work items. */
export function workItemLinks(items: readonly LinkedWorkItem[]): string {
  return items.length ? `WIs ${items.map((item) => openDetailsLink(item.id)).join(", ")}` : "";
}

export interface FinishedRunContext {
  subject: string;
  /** The coverage of this run is the best of the user. */
  newBest?: boolean;
  /** PRs of the user in a row at or above the target. */
  streak?: number;
  /** `coverage.target`; the streak is only said with one. */
  target?: number;
  excellent?: boolean;
  workItems?: readonly LinkedWorkItem[];
}

export interface FinishedRunMessage {
  text: string;
  warning: boolean;
  /** "Show Tests" is offered. */
  hasFailedTests: boolean;
}

const HEADS: Partial<Record<RunModel["state"], string>> = {
  succeeded: "✅ CI run {id} PASSED",
  failed: "❌ CI run {id} FAILED",
  partial: "⚠️ CI run {id} PARTIALLY SUCCEEDED",
  canceled: "⏹️ CI run {id} CANCELED",
};

/** "2 tests failed (A, B, +1 more)", the cause or "at Linting", "". */
function failureReason(run: RunModel): string {
  if (hasFailedTests(run) && run.tests) {
    const titles = run.tests.failedTests.map((t) => t.title);
    const listed = titles.slice(0, MAX_NAMED_TESTS).join(", ");
    const rest = run.tests.failed - Math.min(titles.length, MAX_NAMED_TESTS);
    const names = listed ? ` (${listed}${rest > 0 ? `, +${rest} more` : ""})` : "";
    return `${plural(run.tests.failed, "test")} failed${names}`;
  }
  const step = run.failedStep ? `at ${run.failedStep}` : "";
  const cause = run.failureCauses?.[0];
  return [step, cause].filter(Boolean).join(": ");
}

/** "coverage 87% 🔺 +3.2%": the arrows of the tooltips are too small in a notification. */
function coverageText(coverage: CoverageSummary): string {
  const d = coverage.delta;
  const change =
    d === undefined || !Number.isFinite(d) || Math.abs(d) < 0.05
      ? undefined
      : d > 0
        ? `🔺 +${d.toFixed(1)}%`
        : `🔻 ${Math.abs(d).toFixed(1)}%`;
  return ["coverage", `${Math.floor(coverage.percent)}%`, change].filter(Boolean).join(" ");
}

function resultsOf(run: RunModel, context: FinishedRunContext, now: Date): string {
  switch (run.state) {
    case "succeeded":
      return [
        run.tests ? plural(run.tests.total, "test") : undefined,
        run.coverage ? `${coverageText(run.coverage)}${context.excellent ? " 🏆" : ""}` : undefined,
      ]
        .filter(Boolean)
        .join(", ");
    case "failed":
      return failureReason(run);
    default:
      return `${run.pipeline} — ${describeRun(run, now)}`;
  }
}

/** The personal best and the streak sentences (succeeded runs only). */
function recordsOf(run: RunModel, context: FinishedRunContext): string {
  if (run.state !== "succeeded") return "";
  return [
    context.newBest ? "New personal best!" : undefined,
    context.target !== undefined && context.streak && context.streak >= 2
      ? `${context.streak} PRs in a row above ${Math.round(context.target)}%.`
      : undefined,
  ]
    .filter(Boolean)
    .join(" ");
}

/** The notification of a finished run: result, tests, coverage, subject, work items, records. */
export function finishedRunMessage(
  run: RunModel,
  context: FinishedRunContext,
  now = new Date(),
): FinishedRunMessage {
  const head = (HEADS[run.state] ?? "CI run {id}").replace("{id}", String(run.id));
  const text = [
    head,
    resultsOf(run, context, now),
    context.subject,
    workItemLinks(context.workItems ?? []),
    recordsOf(run, context),
  ]
    .filter(Boolean)
    .join(SEPARATOR);
  return {
    text,
    warning: run.state === "failed" || run.state === "partial",
    hasFailedTests: hasFailedTests(run),
  };
}
