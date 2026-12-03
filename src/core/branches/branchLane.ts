// The lane of a watched branch on the Sprint timeline (024 US3, OLD sprintTimelineModel's
// developSpans / developMerges for any branch; rule TIMELINE-38): green and red spans from its
// runs, a tick per merged PR, and above each red span the PR(s) merged before it. Positions are in
// days of the axis (1.5: the middle of the second day). Pure.
import { formatAge } from "../cards/pullRequestCard";
import { runState } from "../ci/pipelines";
import { axisPosition, shortDay } from "../timeline/axis";
import type { AxisDay } from "../timeline/types";
import { brokenSince, isRed, singleCulprit, type BranchHealth, type Run } from "./branchHealth";
import { mergesBetween, type BranchMerge } from "./branchMerges";

export interface BranchLaneSpan {
  start: number;
  end: number;
  red: boolean;
  tip: string;
}

/** What the page draws for one watched branch; `id` is repository id and branch. */
export interface BranchLaneView {
  id: string;
  /** "Pipelines on main", or "Pipelines on web: main" when several repositories are watched. */
  label: string;
  spans: BranchLaneSpan[];
  /** A tick per merged PR. */
  merges: { at: number; pr: number; tip: string }[];
  /** Above each red span: "PR 14002 +2 → red". */
  culprits: { at: number; text: string }[];
  /** After the last span: "broken 3 h · after PR 14002" while the branch is broken. */
  tag?: { text: string; at: number };
  note?: string;
}

interface Span {
  start: number;
  end: number;
  red: boolean;
  startedBy?: Run;
}

const finishedAt = (run: Run): number => Date.parse(run.finishTime ?? "");

/** "Pipelines on <branch>", with the repository when several are watched. */
export function laneLabel(branch: string, repository: string | undefined): string {
  return repository ? `Pipelines on ${repository}: ${branch}` : `Pipelines on ${branch}`;
}

/**
 * Red while the latest finished run of any pipeline is red (a canceled run says nothing). The strip
 * starts at the first run known and ends at `now`. `startedBy` is the run that turned the branch to
 * the colour of the span (none for the first span).
 */
export function branchSpans(runs: readonly Run[], now: number): Span[] {
  const finished = runs
    .filter((run) => run.finishTime && !Number.isNaN(finishedAt(run)))
    .filter((run) => runState(run) !== "canceled" && runState(run) !== "running")
    .sort((a, b) => finishedAt(a) - finishedAt(b));
  const first = finished[0];
  if (!first) return [];
  const latest = new Map<number, boolean>();
  const spans: Span[] = [];
  let cursor = finishedAt(first);
  let startedBy: Run | undefined;
  let red = false;
  for (const run of finished) {
    const at = finishedAt(run);
    latest.set(run.pipeline.id, isRed(runState(run)));
    const next = [...latest.values()].some(Boolean);
    if (next === red) continue;
    if (at > cursor)
      spans.push({ start: cursor, end: at, red, ...(startedBy ? { startedBy } : {}) });
    cursor = at;
    startedBy = run;
    red = next;
  }
  if (now > cursor)
    spans.push({ start: cursor, end: now, red, ...(startedBy ? { startedBy } : {}) });
  return spans;
}

/** The merges between the commit the previous run of the same pipeline built and the one `run` built. */
function breakingMerges(
  run: Run | undefined,
  runs: readonly Run[],
  merges: readonly BranchMerge[],
): readonly BranchMerge[] | undefined {
  if (!run?.sourceVersion) return undefined;
  const at = finishedAt(run);
  const previous = runs
    .filter(
      (other) =>
        other.pipeline.id === run.pipeline.id && other.sourceVersion && finishedAt(other) < at,
    )
    .sort((a, b) => finishedAt(b) - finishedAt(a))[0];
  if (!previous?.sourceVersion) return undefined;
  return mergesBetween(merges, previous.sourceVersion, run.sourceVersion);
}

export interface BranchLaneInput {
  id: string;
  label: string;
  runs: readonly Run[];
  /** Newest first. */
  merges: readonly BranchMerge[];
  days: readonly Pick<AxisDay, "startMs" | "endMs">[];
  now: number;
  /** Only the current sprint says that the branch is broken now. */
  health?: BranchHealth;
}

export function branchLane(input: BranchLaneInput): BranchLaneView {
  const { id, label, runs, merges, days, now, health } = input;
  const first = days[0];
  const last = days[days.length - 1];
  const spans = branchSpans(runs, now).flatMap((span) => {
    const start = axisPosition(span.start, days);
    const end = axisPosition(span.end, days);
    return end > start
      ? [
          {
            span,
            view: {
              start,
              end,
              red: span.red,
              tip: `${span.red ? "red" : "green"} · ${shortDay(span.start)} – ${shortDay(span.end)}`,
            },
          },
        ]
      : [];
  });
  if (!spans.length || !first || !last) {
    return {
      id,
      label,
      spans: [],
      merges: [],
      culprits: [],
      note: "No finished run on this branch yet",
    };
  }
  const inAxis = (ms: number) => ms >= first.startMs && ms < last.endMs;
  const ticks = merges
    .map((merge) => ({ merge, ms: Date.parse(merge.at) }))
    .filter(({ ms }) => !Number.isNaN(ms) && inAxis(ms))
    .sort((a, b) => a.ms - b.ms);
  const culprits = spans.flatMap(({ span }) => {
    if (!span.red || !inAxis(span.start)) return [];
    const at = axisPosition(span.start, days);
    const batch = breakingMerges(span.startedBy, runs, merges);
    const head = batch?.[0];
    if (head) {
      const others = batch.length > 1 ? ` +${String(batch.length - 1)}` : "";
      return [{ at, text: `PR ${String(head.pullRequestId)}${others} → red` }];
    }
    const before = merges
      .map((merge) => ({ merge, ms: Date.parse(merge.at) }))
      .filter(({ ms }) => ms <= span.start)
      .sort((a, b) => b.ms - a.ms)[0];
    return before ? [{ at, text: `PR ${String(before.merge.pullRequestId)} → red` }] : [];
  });
  const since = health && brokenSince(health);
  const culprit = health && singleCulprit(health);
  const tag =
    since && health?.broken.length
      ? {
          text: `broken ${formatAge(now - Date.parse(since))}${
            culprit === undefined ? "" : ` · after PR ${String(culprit)}`
          }`,
          at: spans.at(-1)?.view.end ?? 0,
        }
      : undefined;
  return {
    id,
    label,
    spans: spans.map(({ view }) => view),
    merges: ticks.map(({ merge, ms }) => ({
      at: axisPosition(ms, days),
      pr: merge.pullRequestId,
      tip: `PR ${String(merge.pullRequestId)} merged · ${shortDay(ms)}`,
    })),
    culprits,
    ...(tag ? { tag } : {}),
  };
}
