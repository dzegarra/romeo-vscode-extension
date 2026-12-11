import type { PullRequestAnswer, PullRequestIteration } from "../answers";
import type { WorkItem, WorkItemCard, MyWorkList } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import type { PrStatus } from "../pullRequests/status";
import type { BranchFacts, PullRequestFacts, ReviewFacts } from "../sidebar/inputs";
import type { Team } from "../sprints/model";
import type { DaysOff } from "../team/daysOff";
import { offModel } from "./daysOffSpans";
import { uniqueSprintLabels } from "../sprints/sprintLabels";
import { buildAxis, isCurrent, unionWorkingDays, type AxisIteration } from "./axis";
import { buildSections } from "./sections";
import type { CommitRef } from "./codingStart";
import { NEEDS_YOU_TEXT } from "./needsYou";
import { reviewedRows, waitingNote, waitingSpans } from "./reviewRows";
import { REVIEW_OVERDUE_DAYS } from "../sidebar/prs";
import { splitOptional, type ReviewRules } from "../reviews/clock";
import type { PhaseBuild, PhaseThread } from "./phases";
import { listed, ms, rowEntries, type EntryContext } from "./rows";
import type { StateUpdate } from "./states";
import {
  DEFAULT_VIEW,
  NO_TEAM,
  type AxisDay,
  type ReviewedPr,
  type IterationChoice,
  type TimelineModel,
  type TimelineRow,
  type TimelineView,
} from "./types";
import type { TeamPalette } from "../cards/teamColors";
import { shortDay } from "./axis";
import { buildPersonSections, type Folds, type TeamViewInput } from "./teamSections";

// The view model of the Sprint timeline (014 US1; FR-002..FR-004): plain data the host already
// has in, a `TimelineModel` out. No process name is written here (constitution I).

/** What is read of one pull request (T026 feeds it); a missing entry is a PR not read yet. */
export interface PrData {
  /** The PR itself (API-PR-1); undefined while it is being read. */
  answer?: PullRequestAnswer;
  /** CI, conflicts and changes requested (008's status); default: nothing wrong. */
  status?: Pick<PrStatus, "ci" | "conflicts" | "changesRequested">;
  /** The work items it links; default: those of 010's linked fact. */
  workItemIds?: readonly number[];
  threads?: readonly PhaseThread[];
  iterations?: readonly Pick<PullRequestIteration, "createdDate" | "reason">[];
  builds?: readonly PhaseBuild[];
  /** Commits (API-PR-16): read on hover only. */
  commits?: readonly CommitRef[];
  /** The read of the history failed: the row says so. */
  failed?: boolean;
  /** The history is being read (the row of another person, expanded): the row is busy. */
  loading?: boolean;
}

export interface ViewModelInput {
  /** 004's list for the chosen iterations (current sprints, plus other chosen ones); undefined while loading. */
  list?: MyWorkList;
  /** Every item read for the list: the state change date (`STATE_CHANGE_DATE`) and `System.CreatedDate` come from here. */
  items: ReadonlyMap<number, WorkItem>;
  process: ProcessModel;
  /** `romeo-azdo.resolvedCountsAsDone`: Resolved counts as Completed. */
  resolvedCountsAsDone?: boolean;
  /** The followed teams with their sprints; undefined while loading. */
  teams?: readonly Team[];
  /** Chosen iteration ids; undefined: the current sprint of each team. */
  chosenIds?: readonly string[];
  /** Updates read per item id (API-WI-6); a missing id is unread, so its bar is approximate. */
  updates: ReadonlyMap<number, readonly StateUpdate[]>;
  /** Ids whose history is being read now (footer text). */
  pending?: ReadonlySet<number>;
  pullRequests?: PullRequestFacts;
  branches: Pick<BranchFacts, "current" | "worktrees">;
  now: Date;
  /** Per pull request, key `<repoId>/<id>` lower-cased repo id as in 010's facts. */
  prData?: ReadonlyMap<string, PrData>;
  /** Updates of the tasks (activation and closing), read on hover; a missing id is unread. */
  taskUpdates?: ReadonlyMap<number, readonly StateUpdate[]>;
  /** The signed-in user (for the PRs that need them). */
  meId?: string;
  /** Their sign-in name: their days off are matched by id, else by it (US4). */
  meUniqueName?: string;
  /** The days off of the current sprint of the teams read (015 US4); unset: none known. */
  daysOff?: DaysOff;
  /** The user's expand and collapse choice per row id; unset: open when a child needs the user. */
  expanded?: ReadonlyMap<string, boolean>;
  showWeekends?: boolean;
  /** false: finished items stay in IN PROGRESS and DONE is left out (default true). */
  groupCompleted?: boolean;
  /** The PR events are drawn without hover: the host reads them for the rows drawn. */
  eventsAlwaysVisible?: boolean;
  /** The view options the page starts from; unset: the defaults with the flags above. */
  view?: TimelineView;
  /** 009's reviews; WAITING FOR REVIEW draws `waiting` when it is known. */
  reviews?: ReviewFacts;
  /** Working days without an update after which an InProgress item is asleep; unset or 0: off. */
  asleepAfterDays?: number;
  /** `romeo-azdo.timeline.mergeSprints` (022); unset: true. */
  mergeSprints?: boolean;
  /** `romeo-azdo.timeline.showReviews` (022); unset: true. */
  showReviews?: boolean;
  /** `romeo-azdo.reviews.includeOptional` (022 FR-015): optional reviews in WAITING FOR REVIEW; unset: off. */
  includeOptional?: boolean;
  /** `romeo-azdo.reviews.overdueAfterDays` (default 2; 0: no clock) and `dueSoonHours` (default 6) for the time notes. */
  reviewOverdueDays?: number;
  reviewDueSoonHours?: number;
  /** 022: the PRs the user reviewed with their vote moment; absent: not read (option off, unknown or failed). */
  reviewedByMe?: readonly ReviewedPr[];
  /** `romeo-azdo.teams.colors` parsed (018 FR-006): the colour of a team badge in the hover card. */
  teamColors?: TeamPalette;
  /** The user's fold choices per section, and per person in Whole team (`romeo-azdo.timeline.folds`). */
  folded?: Folds;
  /** Whole team (015 US2): the scope and the people's snapshot; absent: Mine's model, unchanged. */
  team?: TeamViewInput;
}

/** The ids of the iterations drawn. */
export function chosenIterationIds(
  teams: readonly Team[],
  chosenIds: readonly string[] | undefined,
): Set<string> {
  if (chosenIds) return new Set(chosenIds);
  return new Set(teams.flatMap((t) => (t.current ? [t.current.id] : [])));
}

/** The iterations of the picker: every sprint of every team, by team. */
export function iterationChoices(
  teams: readonly Team[],
  chosenIds: readonly string[] | undefined,
  now: Date,
): IterationChoice[] {
  const chosen = chosenIterationIds(teams, chosenIds);
  return teams.flatMap((team) =>
    team.sprints.map((s) => ({
      id: s.id,
      name: s.name,
      path: s.path,
      team: team.name,
      ...(s.start ? { start: s.start } : {}),
      ...(s.finish ? { finish: s.finish } : {}),
      current:
        team.current?.id === s.id ||
        s.timeFrame === "current" ||
        (s.start !== undefined &&
          s.finish !== undefined &&
          isCurrent({ start: s.start, finish: s.finish }, now)),
      chosen: chosen.has(s.id),
    })),
  );
}

/** The ids whose history should be read: the rows now drawn that have no history yet. */
export function historyIds(input: ViewModelInput): number[] {
  if (!input.list || !input.teams) return [];
  const chosen = chosenIterationIds(input.teams, input.chosenIds);
  return [...new Set(listed(input.list, chosen).map((l) => l.card.id))].filter(
    (id) => !input.updates.has(id),
  );
}

/** One row per PR waiting for the user's review, from its publication to now (US3). */
function reviewRows(
  reviews: ReviewFacts | undefined,
  days: readonly AxisDay[],
  nowMs: number,
  rules: ReviewRules,
  includeOptional: boolean,
): TimelineRow[] {
  if (reviews?.waiting.status !== "known") return [];
  return [...splitOptional(reviews.waiting.value, includeOptional).shown]
    .sort((a, b) => a.order - b.order)
    .map((fact) => {
      const { pr, publishedAt } = fact;
      const note = waitingNote(fact, nowMs, rules);
      const since = ms(publishedAt) ?? nowMs;
      const meta = [pr.author, `published ${shortDay(since)}`].filter(Boolean).join(" · ");
      return {
        id: `r${pr.key}`,
        kind: "review",
        label: {
          ref: {
            kind: "pr",
            id: pr.id,
            prState: pr.isDraft ? "draft" : "active",
            needsYou: NEEDS_YOU_TEXT.review,
          },
          title: pr.title,
          meta,
        },
        spans: waitingSpans(fact, days, nowMs, rules),
        marks: [],
        ...(note ? { note } : {}),
        expandable: false,
      } satisfies TimelineRow;
    });
}

export function buildTimelineModel(input: ViewModelInput): TimelineModel {
  const model = buildModel(input);
  return input.teamColors ? { ...model, teamPalette: input.teamColors } : model;
}

function buildModel(input: ViewModelInput): TimelineModel {
  const { list, teams, now } = input;
  const view: TimelineView = input.view ?? {
    ...DEFAULT_VIEW,
    groupCompleted: input.groupCompleted !== false,
    eventsAlwaysVisible: input.eventsAlwaysVisible === true,
    showWeekends: input.showWeekends === true,
  };
  const footerOf = (rows: readonly number[]): TimelineModel["footer"] => {
    const n = rows.filter((id) => input.pending?.has(id)).length;
    return {
      loading: n ? `Loading the state history of ${n} work item${n === 1 ? "" : "s"}` : "",
      asleep: [],
    };
  };
  if (!list || !teams)
    return {
      iterations: [],
      sections: [],
      footer: { loading: "", asleep: [] },
      state: "loading",
      view,
      ...NO_TEAM,
    };

  const iterations = iterationChoices(teams, input.chosenIds, now);
  const chosen = chosenIterationIds(teams, input.chosenIds);
  const dated: AxisIteration[] = [];
  for (const it of iterations) {
    if (it.chosen && it.start && it.finish && !dated.some((d) => d.id === it.id))
      dated.push({
        id: it.id,
        name: it.name,
        ...(it.path ? { path: it.path } : {}),
        start: it.start,
        finish: it.finish,
      });
  }
  const labels = uniqueSprintLabels(
    dated.flatMap((d) => (d.path ? [{ path: d.path, name: d.name }] : [])),
  );
  const labelled = dated.map((d) => {
    const label = d.path ? labels.get(d.path.toLowerCase()) : undefined;
    return label && label !== d.name ? { ...d, label } : d;
  });
  const drawnTeams = teams.filter((t) => t.sprints.some((s) => chosen.has(s.id)));
  const axis = buildAxis({
    iterations: labelled,
    workingDays: unionWorkingDays(drawnTeams.map((t) => t.workingDays)),
    now,
    ...(input.daysOff?.axisDaysOff.length ? { daysOff: input.daysOff.axisDaysOff } : {}),
    ...(input.showWeekends ? { showWeekends: true } : {}),
    mergeSprints: input.mergeSprints !== false,
  });
  if (!axis)
    return {
      iterations,
      sections: [],
      footer: { loading: "", asleep: [] },
      state: "noDates",
      view,
      ...NO_TEAM,
    };

  const current = input.branches.current;
  const here = (card: WorkItemCard): boolean =>
    current.status === "known" &&
    current.value !== null &&
    card.branchRefs.some(
      (b) =>
        b.repoId.toLowerCase() === current.value?.repoId.toLowerCase() &&
        b.branch === current.value.branch,
    );
  const showSprint = new Set(iterations.filter((i) => i.chosen).map((i) => i.id)).size >= 2;

  const ctx: EntryContext = {
    input,
    days: axis.days,
    teams,
    drawnTeams,
    showSprint,
    here,
  };
  const { entries, sleeping } = rowEntries(listed(list, chosen), ctx);

  const rules: ReviewRules = {
    overdueAfterDays: input.reviewOverdueDays ?? REVIEW_OVERDUE_DAYS,
    workingDays: [...new Set(drawnTeams.flatMap((t) => t.workingDays.map((d) => d.toLowerCase())))],
    ...(input.reviewDueSoonHours !== undefined ? { dueSoonHours: input.reviewDueSoonHours } : {}),
  };
  const showReviews = input.showReviews !== false;
  const sections = buildSections(
    entries,
    input.folded,
    showReviews
      ? reviewRows(input.reviews, axis.days, now.getTime(), rules, input.includeOptional === true)
      : [],
    input.groupCompleted !== false,
    showReviews && input.reviewedByMe
      ? reviewedRows({ reviewed: input.reviewedByMe, days: axis.days, now: now.getTime() })
      : undefined,
  ).filter((s) => showReviews || s.id !== "waiting");
  const footer = { ...footerOf(entries.map((e) => Number(e.row.id))), asleep: sleeping };
  const mine = {
    iterations,
    axis,
    sections,
    footer,
    state: entries.length ? ("ready" as const) : ("empty" as const),
    view,
  };
  const axisDaysOff = [...(input.daysOff?.axisDaysOff ?? [])];
  // Mine, or no team input: the model is what 014 built, with the team fields at their defaults;
  // the user's own days off are striped over all rows and marked "OFF" at the top (TIMELINE-62).
  if (input.team?.scope !== "team") {
    const own = offModel(
      axis.days,
      input.daysOff,
      input.meId
        ? [
            {
              id: input.meId,
              name: "You",
              you: true,
              person: {
                id: input.meId,
                ...(input.meUniqueName ? { uniqueName: input.meUniqueName } : {}),
              },
            },
          ]
        : [],
    );
    return {
      ...mine,
      axis: { ...axis, days: own.days },
      ...NO_TEAM,
      daysOff: { byPerson: own.byPerson, axisDaysOff },
    };
  }

  const team = buildPersonSections({
    team: input.team,
    ctx,
    folds: input.folded ?? {},
    groupCompleted: input.groupCompleted !== false,
    you: { sections, needYou: entries.filter((e) => e.needsYou).length, sleeping },
    cards: listed(list, chosen).map((l) => l.card),
    ...(input.daysOff ? { daysOff: input.daysOff } : {}),
  });
  return {
    ...mine,
    axis: { ...axis, days: team.off.days },
    // The user may have no item while others do: the sections say "No work item", not the page.
    state: "ready",
    footer: { ...footer, asleep: [...team.asleep], team: team.footer },
    ...NO_TEAM,
    scope: "team",
    personSections: team.sections,
    daysOff: { byPerson: team.off.byPerson, axisDaysOff },
  };
}
