import {
  dueAt,
  formatDueMoment,
  reviewClock,
  reviewUrgency,
  type ReviewRules,
} from "../reviews/clock";
import type { ReviewFact } from "../sidebar/inputs";
import { axisPosition, shortDay } from "./axis";
import type { AxisDay, Mark, ReviewedPr, Span, TimelineRow } from "./types";

// The review rows of the Sprint timeline (022 FR-003, FR-004), ported from the old project's
// reviewedTimeline and reviewDue on 021's review clock. Pure. A moment that is not known is not
// drawn (constitution II): a missing vote moment draws the span from publication to now with no vote mark.

type Note = NonNullable<TimelineRow["note"]>;

/** The time note of a PR waiting for my vote: "due Mon 10:00 · 5 h left", "overdue 3 h"; none without a clock. */
export function waitingNote(
  fact: Pick<ReviewFact, "publishedAt" | "required" | "pr">,
  now: number,
  rules: ReviewRules,
  timeZone?: string,
): Note | undefined {
  const clock = reviewClock({
    ...rules,
    publishedAt: fact.publishedAt,
    required: fact.required,
    ci: fact.pr.ci,
    now,
    ...(timeZone ? { timeZone } : {}),
  });
  if (!clock) return undefined;
  if (clock.tone === "overdue")
    return { text: clock.short.replace("overdue by", "overdue"), tone: "overdue" };
  return {
    text: `due ${formatDueMoment(dueAt(fact.publishedAt, rules), now, timeZone)} · ${clock.short}`,
    tone: clock.tone === "soon" ? "soon" : "fresh",
  };
}

/**
 * 022 FR-021, ported from the old `reviewRow`: the bars of a PR waiting for the user's vote.
 * `wait` (`dueSoon` when late) from publication to min(now, due); then `overdue` from the due
 * moment to now, else a dashed `wait` from now to the due moment (the forecast). Without a clock
 * (optional review or no limit) one `wait` bar to now.
 */
export function waitingSpans(
  fact: Pick<ReviewFact, "publishedAt" | "required">,
  days: readonly AxisDay[],
  now: number,
  rules: ReviewRules,
): Span[] {
  const published = Math.min(instant(fact.publishedAt) ?? now, now);
  const at = (ms: number): number => axisPosition(ms, days);
  const span = (from: number, to: number, label: string, extra: Partial<Span> = {}): Span[] =>
    at(to) > at(from)
      ? [
          {
            from: at(from),
            to: at(to),
            kind: "phase",
            waiting: true,
            label,
            start: from,
            end: to,
            ...extra,
          },
        ]
      : [];
  if (!fact.required || rules.overdueAfterDays <= 0)
    return span(published, now, "Waiting for your vote");
  const due = dueAt(fact.publishedAt, rules);
  const overdue = now > due;
  const late = reviewUrgency(fact.publishedAt, now, rules) !== "fresh";
  return [
    ...span(
      published,
      Math.min(now, due),
      "Waiting for your vote",
      late && !overdue ? { waitTone: "dueSoon" } : {},
    ),
    ...(overdue
      ? span(due, now, "Overdue", { waitTone: "overdue" })
      : span(now, due, `Due ${shortDay(due)}`, { dashed: true })),
  ];
}

/** "Mon 3" for the close label. */
function closeDay(ms: number): string {
  const d = new Date(ms);
  return `${d.toLocaleDateString("en-US", { weekday: "short" })} ${String(d.getDate())}`;
}

const instant = (value: string | undefined): number | undefined => {
  const ms = Date.parse(value ?? "");
  return Number.isNaN(ms) ? undefined : ms;
};

type VoteKind = "approve" | "reject" | "wait";
const voteKind = (vote: number): VoteKind =>
  vote >= 5 ? "approve" : vote <= -10 ? "reject" : "wait";
const VOTE_TEXT: Record<VoteKind, string> = {
  approve: "You approved",
  reject: "You rejected",
  wait: "You are waiting for the author",
};

export interface ReviewedRowsInput {
  reviewed: readonly ReviewedPr[];
  days: readonly AxisDay[];
  now: number;
}

/**
 * One row per PR the user voted on: publication → vote (vote mark), a thin line to the close or now,
 * "✓ merged Mon 3" / "abandoned Mon 3" as the note. PRs whose vote (or, unknown, close) falls before
 * the axis are left out. Oldest vote first.
 */
export function reviewedRows(input: ReviewedRowsInput): TimelineRow[] {
  const { days, now } = input;
  if (!days.length) return [];
  const axisStart = days[0]!.startMs;
  const axisEnd = days[days.length - 1]!.endMs;
  const at = (ms: number): number => axisPosition(ms, days);
  const rows: { row: TimelineRow; sort: number }[] = [];
  for (const { pr, vote, votedAt } of input.reviewed) {
    if (pr.mine || vote === 0) continue;
    const published = instant(pr.publishedAt) ?? instant(pr.createdAt);
    if (published === undefined) continue;
    const closed = pr.status === "active" ? undefined : instant(pr.closedAt);
    const votedMs = instant(votedAt);
    if (
      votedMs !== undefined
        ? votedMs < axisStart || votedMs >= axisEnd
        : closed !== undefined && closed < axisStart
    )
      continue;
    const end = Math.min(closed ?? now, now);
    const waitedTo = votedMs ?? end;
    const spans: Span[] = [];
    if (at(waitedTo) > at(published))
      spans.push({
        from: at(published),
        to: at(waitedTo),
        kind: "phase",
        label: votedMs !== undefined ? "Waited for your review" : "Published",
        start: published,
        end: waitedTo,
        ...(votedMs === undefined ? { approximate: true } : {}),
      });
    if (votedMs !== undefined && at(end) > at(votedMs))
      spans.push({
        from: at(votedMs),
        to: at(end),
        kind: "phase",
        label: "After your vote",
        afterVote: true,
        start: votedMs,
        end,
      });
    const marks: Mark[] = [];
    if (votedMs !== undefined) {
      const kind = voteKind(vote);
      marks.push({
        at: at(votedMs),
        kind: "vote",
        tone: kind === "approve" ? "ok" : kind === "reject" ? "bad" : "warn",
        count: 1,
        tooltip: [`${VOTE_TEXT[kind]} · ${shortDay(votedMs)}`],
      });
    }
    const note: Note | undefined =
      closed === undefined
        ? undefined
        : {
            text: `${pr.status === "completed" ? "✓ merged" : "abandoned"} ${closeDay(closed)}`,
            tone: "closed",
          };
    const first = pr.author?.split(" ")[0];
    rows.push({
      sort: votedMs ?? end,
      row: {
        id: `v${pr.key}`,
        kind: "review",
        label: {
          ref: {
            kind: "pr",
            id: pr.id,
            prState:
              pr.status === "completed"
                ? "merged"
                : pr.status === "abandoned"
                  ? "abandoned"
                  : pr.isDraft
                    ? "draft"
                    : "active",
          },
          title: pr.title,
          ...(first ? { meta: first } : {}),
        },
        spans,
        marks,
        faded: true,
        ...(note ? { note } : {}),
        expandable: false,
      },
    });
  }
  return rows.sort((a, b) => a.sort - b.sort).map((r) => r.row);
}

/** "5 reviewed". */
export function reviewedSummary(count: number): string {
  return `${count} reviewed`;
}
