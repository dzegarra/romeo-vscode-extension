import type { PullRequestAnswer, PullRequestIteration } from "../answers";
import type { WorkItem, WorkItemCard, MyWorkList, TaskRow } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { isClosed, stateInfo } from "../process/stateCategory";
import type { PrStatus } from "../pullRequests/status";
import type { BranchFacts, PullRequestFacts, ReviewFacts } from "../sidebar/inputs";
import { NO_PULL_REQUEST_FACTS } from "../sidebar/inputs";
import { STATION_NAMES, buildTrack } from "../sidebar/track";
import type { Sprint, Team } from "../sprints/model";
import { buildAxis, isCurrent, unionWorkingDays, type AxisIteration } from "./axis";
import { asleepOf, markAsleep } from "./asleep";
import { buildSections, type SectionEntry, type SectionId } from "./sections";
import { codingStartOf, commitTimes, taskSpans, type CommitRef } from "./codingStart";
import { NEEDS_YOU_TEXT, prNeedsYou } from "./needsYou";
import { pullRequestPhases, type PhaseBuild, type PhaseThread } from "./phases";
import { stateSpans, taskTimes, type StateUpdate } from "./states";
import {
  DEFAULT_VIEW,
  NO_TEAM,
  type AxisDay,
  type IterationChoice,
  type RowLabel,
  type SideInfo,
  type TimelineModel,
  type TimelineRow,
  type TimelineView,
} from "./types";
import { axisPosition, shortDay } from "./axis";
import { sprintStatus } from "./sprintShort";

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
}

export interface ViewModelInput {
  /** 004's list for the chosen iterations (current sprints, plus other chosen ones); undefined while loading. */
  list?: MyWorkList;
  /** Every item read for the list: `System.StateChangeDate` and `System.CreatedDate` come from here. */
  items: ReadonlyMap<number, WorkItem>;
  process: ProcessModel;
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
  /** The user's expand and collapse choice per row id; unset: open when a child needs the user. */
  expanded?: ReadonlyMap<string, boolean>;
  showWeekends?: boolean;
  dimCompleted?: boolean;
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
  /** The user's fold choices per section. */
  folded?: Partial<Record<SectionId, boolean>>;
}

const hex = (c: string | undefined): string | undefined =>
  c ? (c.startsWith("#") ? c : `#${c}`) : undefined;

const BARE_STATIONS: ReadonlySet<string> = new Set(Object.values(STATION_NAMES));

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

interface Listed {
  card: WorkItemCard;
  teams: { id: string; name: string }[];
  sprint: Sprint;
}

/** The cards in 004's order, open then closed of each sprint (US1-1). */
function listed(list: MyWorkList, chosen: ReadonlySet<string>): Listed[] {
  return list.groups
    .filter((g) => chosen.has(g.sprint.id))
    .flatMap((group) =>
      [...group.cards.open, ...group.other.open, ...group.cards.closed, ...group.other.closed].map(
        (card) => ({ card, teams: group.teams, sprint: group.sprint }),
      ),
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

function refOf(card: WorkItemCard, process: ProcessModel): RowLabel["ref"] {
  const type = process.types.find((t) => t.name === card.type);
  const color = hex(stateInfo(process, card.type, card.state)?.color);
  return {
    kind: "item",
    id: card.id,
    type: {
      name: card.type,
      color: hex(type?.color) ?? "#888888",
      icon: type?.icon ?? "",
    },
    state: {
      name: card.state,
      category: card.category,
      ...(color && card.category !== "Unknown" ? { color } : {}),
    },
  };
}

const prKeyOf = (repoId: string, id: number): string => `${repoId.toLowerCase()}/${id}`;
const ms = (iso: string | undefined): number | undefined => {
  const t = Date.parse(iso ?? "");
  return Number.isNaN(t) ? undefined : t;
};
const TONE: Record<"ok" | "warn" | "bad" | "muted", SideInfo["tone"]> = {
  ok: undefined,
  warn: "warn",
  bad: "bad",
  muted: "muted",
};

interface Children {
  rows: TimelineRow[];
  needsYou: boolean;
  /** Publication of the first PR still alive (ms): the item is in review after it. */
  reviewSince?: number;
}

/** The pull request and task rows of an item: PRs first, then the tasks without a PR (TIMELINE-18). */
function childrenOf(card: WorkItemCard, input: ViewModelInput, days: readonly AxisDay[]): Children {
  const { process, now } = input;
  const nowMs = now.getTime();
  const pos = (t: number): number => axisPosition(t, days);
  const text = (id: number, field: string): string | undefined => {
    const v = input.items.get(id)?.fields[field];
    return typeof v === "string" ? v : undefined;
  };
  const tasks = new Map(card.rows.map((t) => [t.id, t]));
  const taskRef = (t: TaskRow): NonNullable<RowLabel["linkedRef"]> => {
    const type = process.types.find((x) => x.name === t.type);
    const color = hex(stateInfo(process, t.type, t.state)?.color);
    return {
      kind: "item",
      id: t.id,
      type: {
        name: t.type,
        color: hex(type?.color) ?? "#888888",
        icon: type?.icon ?? "",
      },
      state: {
        name: t.state,
        category: t.category,
        ...(color && t.category !== "Unknown" ? { color } : {}),
      },
    };
  };
  const taskStart = (t: TaskRow): { activatedAt?: number; closedAt?: number } => {
    const times = taskTimes(input.taskUpdates?.get(t.id), t.type, process);
    if (times.activatedAt === undefined && t.category !== "Proposed") {
      // No history: the state change date is the best guess.
      const changed = ms(text(t.id, "System.StateChangeDate"));
      if (changed !== undefined) times.activatedAt = changed;
    }
    if (t.category === "Completed" && times.closedAt === undefined) {
      const changed = ms(text(t.id, "System.StateChangeDate"));
      if (changed !== undefined) times.closedAt = changed;
    }
    return times;
  };

  const rows: TimelineRow[] = [];
  const linked = new Set<number>();
  let needsYou = false;
  let reviewSince: number | undefined;
  const seen = new Set<string>();
  for (const ref of card.pullRequestRefs) {
    const key = prKeyOf(ref.repoId, ref.id);
    if (seen.has(key)) continue;
    seen.add(key);
    const data = input.prData?.get(key);
    const fact =
      input.pullRequests?.linked.status === "known"
        ? (input.pullRequests.linked.value[key] ??
          Object.values(input.pullRequests.linked.value).find(
            (f) => f.repoId.toLowerCase() === ref.repoId.toLowerCase() && f.id === ref.id,
          ))
        : undefined;
    const answer = data?.answer;
    if (answer?.status === "abandoned") continue;
    const ids = data?.workItemIds ?? fact?.workItemIds ?? [];
    const task = ids.map((id) => tasks.get(id)).find((t) => t !== undefined);
    if (task) linked.add(task.id);
    const base = {
      id: `p${ref.id}`,
      kind: "pr" as const,
      dimmed: false,
      expandable: false,
    };
    if (!answer) {
      rows.push({
        ...base,
        label: {
          ref: { kind: "pr", id: ref.id, prState: "active" },
          title: fact?.title ?? `Pull request ${ref.id}`,
          ...(task ? { subtitle: task.title, linkedRef: taskRef(task) } : {}),
        },
        spans: [],
        marks: [],
        ...(data?.failed ? { error: "History could not be read" } : { busy: true }),
      });
      continue;
    }
    const status = data?.status ?? {
      ci: "unknown" as const,
      conflicts: false,
      changesRequested: false,
    };
    const reason = input.meId ? prNeedsYou(answer, input.meId, status) : undefined;
    if (reason) needsYou = true;
    const created = ms(answer.creationDate) ?? NaN;
    const published = answer.isDraft ? undefined : (ms(fact?.publishedAt) ?? created);
    if (published !== undefined && !Number.isNaN(published))
      reviewSince = Math.min(reviewSince ?? Infinity, published);
    const taskTimesOf = task ? taskStart(task) : {};
    const coding = codingStartOf({
      ...(Number.isNaN(created) ? {} : { prCreated: created }),
      ...(data?.commits ? { firstCommit: commitTimes(data.commits)[0] } : {}),
      ...(taskTimesOf.activatedAt !== undefined ? { taskActivated: taskTimesOf.activatedAt } : {}),
      ...(!task &&
      ms(text(card.id, "System.StateChangeDate")) !== undefined &&
      card.category === "InProgress"
        ? { workItemActivated: ms(text(card.id, "System.StateChangeDate"))! }
        : {}),
    });
    const phases = pullRequestPhases(
      {
        id: ref.id,
        status: answer.status,
        created,
        ...(published !== undefined && !Number.isNaN(published) ? { published } : {}),
        ...(ms(answer.closedDate) !== undefined ? { closed: ms(answer.closedDate)! } : {}),
        isDraft: answer.isDraft === true,
        author: answer.createdBy.displayName,
        reviewers: (answer.reviewers ?? []).map((r) => ({
          name: r.displayName,
          isRequired: r.isRequired === true,
          ...(r.isContainer ? { isContainer: true } : {}),
        })),
        conflicts: status.conflicts,
        ...(data?.threads ? { threads: data.threads } : {}),
        ...(data?.iterations ? { iterations: data.iterations } : {}),
        ...(data?.builds ? { builds: data.builds } : {}),
        ...(coding
          ? {
              implementation: {
                at: coding.at,
                approximate: coding.approximate,
              },
            }
          : {}),
        now: nowMs,
      },
      days,
    );
    const prState = answer.status === "completed" ? "merged" : answer.isDraft ? "draft" : "active";
    rows.push({
      ...base,
      label: {
        ref: {
          kind: "pr",
          id: ref.id,
          prState,
          ...(reason ? { needsYou: NEEDS_YOU_TEXT[reason] } : {}),
        },
        title: answer.title,
        ...(task ? { subtitle: task.title, linkedRef: taskRef(task) } : {}),
      },
      spans: phases.spans,
      marks: phases.marks,
      ...(phases.outcome
        ? {
            side: {
              text: phases.outcome.text,
              ...(TONE[phases.outcome.tone] ? { tone: TONE[phases.outcome.tone] } : {}),
            },
          }
        : {}),
      ...(data?.failed
        ? { error: "History could not be read" }
        : data?.threads
          ? {}
          : { busy: true }),
    });
  }

  for (const t of card.rows) {
    if (linked.has(t.id) || t.category === "Removed") continue;
    const { activatedAt, closedAt } = taskStart(t);
    const createdAt = ms(text(t.id, "System.CreatedDate"));
    const closed = t.category === "Completed";
    const until = closed ? (closedAt ?? nowMs) : nowMs;
    const row: TimelineRow = {
      id: `t${t.id}`,
      kind: "task",
      label: { ref: taskRef(t), title: t.title },
      spans: taskSpans({
        ...(createdAt !== undefined ? { createdAt } : {}),
        ...(activatedAt !== undefined ? { activatedAt } : {}),
        until,
        days,
      }),
      marks:
        closed && closedAt !== undefined
          ? [
              {
                at: pos(closedAt),
                kind: "finish",
                tone: "ok",
                count: 1,
                tooltip: [t.state],
              },
            ]
          : [],
      dimmed: false,
      expandable: false,
      ...(t.category === "InProgress" || t.category === "Resolved"
        ? {
            action: {
              kind: "createPr",
              label: "Create pull request",
              key: String(t.id),
            },
          }
        : {}),
    };
    rows.push(row);
  }
  return {
    rows,
    needsYou,
    ...(reviewSince !== undefined ? { reviewSince } : {}),
  };
}

/** One row per PR waiting for the user's review, from its publication to now (US3). */
function reviewRows(
  reviews: ReviewFacts | undefined,
  days: readonly AxisDay[],
  nowMs: number,
): TimelineRow[] {
  if (reviews?.waiting.status !== "known") return [];
  return [...reviews.waiting.value]
    .sort((a, b) => a.order - b.order)
    .map(({ pr, publishedAt }) => {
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
        spans: [
          {
            from: axisPosition(since, days),
            to: axisPosition(nowMs, days),
            kind: "phase",
            waiting: true,
            label: "Waiting for your vote",
          },
        ],
        marks: [],
        action: { kind: "checkout", label: "Checkout", key: pr.key },
        dimmed: false,
        expandable: false,
      } satisfies TimelineRow;
    });
}

export function buildTimelineModel(input: ViewModelInput): TimelineModel {
  const { list, teams, process, now } = input;
  const view: TimelineView = input.view ?? {
    ...DEFAULT_VIEW,
    groupCompleted: input.groupCompleted !== false,
    eventsAlwaysVisible: input.eventsAlwaysVisible === true,
    showWeekends: input.showWeekends === true,
    dimCompleted: input.dimCompleted === true,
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
        start: it.start,
        finish: it.finish,
      });
  }
  const drawnTeams = teams.filter((t) => t.sprints.some((s) => chosen.has(s.id)));
  const axis = buildAxis({
    iterations: dated,
    workingDays: unionWorkingDays(drawnTeams.map((t) => t.workingDays)),
    now,
    ...(input.showWeekends ? { showWeekends: true } : {}),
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

  const pullRequests = input.pullRequests ?? NO_PULL_REQUEST_FACTS;
  const current = input.branches.current;
  const here = (card: WorkItemCard): boolean =>
    current.status === "known" &&
    current.value !== null &&
    card.branchRefs.some(
      (b) =>
        b.repoId.toLowerCase() === current.value?.repoId.toLowerCase() &&
        b.branch === current.value.branch,
    );
  const twoTeams = drawnTeams.length >= 2;
  const showSprint = new Set(iterations.filter((i) => i.chosen).map((i) => i.id)).size >= 2;

  const seen = new Set<number>();
  const entries: SectionEntry[] = [];
  const sleeping: TimelineModel["footer"]["asleep"] = [];
  for (const { card, teams: owners, sprint } of listed(list, chosen)) {
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    const w = input.items.get(card.id);
    const text = (field: string): string | undefined => {
      const v = w?.fields[field];
      return typeof v === "string" ? v : undefined;
    };
    const updates = input.updates.get(card.id);
    const kids = childrenOf(card, input, axis.days);
    const states = stateSpans({
      type: card.type,
      state: card.state,
      ...(text("System.StateChangeDate")
        ? { stateChangedAt: text("System.StateChangeDate")! }
        : {}),
      ...(text("System.CreatedDate") ? { createdAt: text("System.CreatedDate")! } : {}),
      ...(updates ? { updates } : {}),
      model: process,
      days: axis.days,
      now,
      ...(kids.reviewSince !== undefined ? { reviewSince: kids.reviewSince } : {}),
    });

    const closed = isClosed(card.category);
    const asleep = asleepOf({
      afterDays: input.asleepAfterDays ?? input.view?.asleepAfterDays ?? 0,
      inProgress: card.category === "InProgress",
      changedDates: [
        text("System.ChangedDate"),
        ...card.rows.map((t) => {
          const v = input.items.get(t.id)?.fields["System.ChangedDate"];
          return typeof v === "string" ? v : undefined;
        }),
      ],
      now,
      days: axis.days,
    });
    if (asleep)
      sleeping.push({
        id: String(card.id),
        title: card.title,
        days: asleep.days,
        ref: refOf(card, process),
      });
    const track = buildTrack({
      card,
      process,
      pullRequests,
      branches: input.branches,
    });
    const lookAt = track.stations.find((s) => s.id === track.lookAt);
    const showNext = !closed && track.caption !== "" && !BARE_STATIONS.has(track.caption);
    const tone: NonNullable<RowLabel["next"]>["tone"] =
      lookAt?.state === "yourMove"
        ? "yourMove"
        : lookAt?.state === "notReached"
          ? "notReached"
          : "inFlight";

    const label: RowLabel = {
      ref: refOf(card, process),
      title: card.title,
      state: card.state,
      ...(showNext ? { next: { text: track.caption, tone } } : {}),
      ...(here(card) ? { here: true } : {}),
      ...(twoTeams ? { team: owners.map((t) => t.name).join(", ") } : {}),
      ...(showSprint
        ? {
            sprint: {
              name: sprint.name,
              ...(sprint.start ? { start: sprint.start } : {}),
              ...(sprint.finish ? { finish: sprint.finish } : {}),
              status: sprintStatus(
                sprint,
                now,
                teams.some((t) => t.current?.id === sprint.id),
              ),
            },
          }
        : {}),
    };
    const needsYou = (showNext && tone === "yourMove") || kids.needsYou;
    const expanded = input.expanded?.get(String(card.id)) ?? kids.needsYou;
    const row: TimelineRow = {
      id: String(card.id),
      kind: "item",
      label,
      spans: asleep ? markAsleep(states.spans, asleep.since, asleep.days) : states.spans,
      marks: states.marks,
      dimmed: closed && input.dimCompleted === true,
      expandable: kids.rows.length > 0,
      ...(kids.rows.length ? { expanded } : {}),
      ...(expanded && kids.rows.length ? { children: kids.rows } : {}),
      ...(updates ? {} : input.pending?.has(card.id) ? { busy: true } : {}),
    };
    entries.push({
      row,
      closed,
      needsYou,
      state: card.state,
    });
  }

  return {
    iterations,
    axis,
    sections: buildSections(
      entries,
      input.folded,
      reviewRows(input.reviews, axis.days, now.getTime()),
      input.groupCompleted !== false,
    ),
    footer: {
      ...footerOf(entries.map((e) => Number(e.row.id))),
      asleep: sleeping,
    },
    state: entries.length ? "ready" : "empty",
    view,
    ...NO_TEAM,
  };
}
