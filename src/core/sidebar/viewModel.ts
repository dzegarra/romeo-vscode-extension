import {
  NO_FILTERS,
  type FilterSet,
  type CardModel,
  type GroupModel,
  type MissingSource,
  type NeedsYouEntryModel,
  type SidebarViewModel,
} from "../../webview/protocol";
import type { PrOptions } from "./prOptions";
import type { MyWorkList, WorkItemCard } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { statePosition } from "../fill/reopened";
import { prKey } from "../pullRequests/facts";
import type { SprintGroup } from "../sprints/model";
import { isFinish } from "./finish";
import type { PrNoteSource } from "../pullRequests/notes";
import { prCard, prsTab, REVIEW_OVERDUE_DAYS, reviewCard, type PrContext } from "./prs";
import { buildQueue } from "./queue";
import { splitOptional } from "../reviews/clock";
import { applyFilters, cardPrStatus, searchHints } from "./filters";
import type { CardSnoozed } from "../cards/models";
import type { CoverageThresholds } from "../cards/coverage";
import { factsByKey } from "../cards/prChip";
import type { TeamPalette } from "../cards/teamColors";
import {
  buildViewModel,
  cardModel,
  teamOfGroup,
  withoutStaleFacts,
  type ViewModelInput,
} from "../myWork/viewModel";
import type { TeamBacklogModel } from "../process/model";
import {
  NO_BRANCH_FACTS,
  NO_PULL_REQUEST_FACTS,
  NO_REVIEW_FACTS,
  type BranchFacts,
  type PullRequestFacts,
  type ReviewFacts,
} from "./inputs";
import { workItemsToVerify } from "../reviews/reviewNotes";
import { linkedModels, type LinkedHeld } from "./linked";
import { buildTabs } from "./tabs";
import { buildWorkItemCard, taskBranchOf } from "../cards/workItemCard";
import { buildItemTrack, type ItemTrack } from "../track/itemTrack";
import { workingOn as workingOnOf } from "./workingOn";
import type { TeamPlan } from "../myWork/boardVisibility";
import type { Alert } from "../rules/alerts";
import { snoozeKey, splitSnoozed, untilText, type Snooze } from "../rules/snooze";
import type { FieldInfo } from "../fill/entries";
import type { FillEntry } from "../fill/settings";
import {
  alertsOfCard,
  anyWorkItemRuleOn,
  fillClearOn,
  knownFieldsByType,
  type OtherItem,
} from "../rules/alertInput";
import type { RulesSettings } from "../rules/settings";
import type { LinkedKind } from "../rules/prWarnings";

// The sidebar's view model (010, contracts/view-model.md): 004's list as the Work tab, under the
// sprint strip and the tabs, and the Now and PRs tabs from the facts of 007–009 (slice B). Now and
// PRs are there whenever the list is: a source not read yet reads as loading, never as empty.

export interface WorkingOnSettings {
  ignoreFilters: boolean;
  showWorktrees: boolean;
  includeLinked: boolean;
}

const WORKING_ON_DEFAULTS: WorkingOnSettings = {
  ignoreFilters: false,
  showWorktrees: true,
  includeLinked: true,
};

export interface SidebarInput extends ViewModelInput {
  /** 008's facts; unknown until 008 exists. */
  pullRequests?: PullRequestFacts;
  /** 009's facts; unknown until 009 exists. */
  reviews?: ReviewFacts;
  /** The user's `romeo-azdo.reviews.overdueAfterDays` (default 2; 0: never). */
  reviewOverdueDays?: number;
  /** 021 FR-009: the user's `romeo-azdo.reviews.dueSoonHours` (default 6). */
  reviewDueSoonHours?: number;
  /** 021 FR-007: the user's `romeo-azdo.coverage.*` thresholds; absent: none, no colour. */
  coverageThresholds?: CoverageThresholds;
  /** 020: the PRs-tab options (periods, optional reviews, drafts); read by the boxes of 020's stories. */
  prOptions?: PrOptions;
  /** 020: the behind counts and default branches for the notes of my PRs; absent: no notes. */
  prNotes?: PrNoteSource;
  /** 024 PRCARD-8: the CI runs of a PR (PrRunsStore.runsOf); absent: no run foot. */
  runsOf?: PrContext["runsOf"];
  /** 052 FR-014: the notes of the PRs (PrEventsStore); absent: the events are not on. */
  prEvents?: PrContext["events"];
  /** 020 FR-011: the threads held of my completed PRs, for their phases; absent: no phases. */
  completedThreadsOf?: PrContext["completedThreadsOf"];
  completedThreadsFailed?: PrContext["completedThreadsFailed"];
  /** 007's facts; unknown until 007 exists. */
  branches?: BranchFacts;
  /** The filter choices of the project (default: nothing hidden). */
  filters?: FilterSet;
  search?: string;
  /** A revealed item passes every filter until the next filter change. */
  revealId?: number;
  /** The cards with a "changed" dot (004/FR-017, from the seen revisions). */
  changed?: ReadonlySet<number>;
  /** `romeo-azdo.resolvedCountsAsDone`: a Resolved item counts as Completed (the track's Done). */
  resolvedCountsAsDone?: boolean;
  /** `romeo-azdo.workingOn.*` (019 FR-005..007); default all true. */
  workingOnSettings?: WorkingOnSettings;
  /** `romeo-azdo.cards.asleepAfterDays`: working days without a change for the asleep badge; 0: off (018 FR-012). */
  asleepAfterDays?: number;
  /** `romeo-azdo.teams.colors`, parsed: a colour per team name for the team badge (018 FR-006). */
  teamColors?: TeamPalette;
  /** 029: the fill entries and the fields of a type (cached); the cards carry `fillFields`. */
  fillEntries?: readonly FillEntry[];
  typeFieldsOf?: (type: string) => readonly FieldInfo[] | undefined;
  /** The signed-in user's id (the "You" of the reviewers) and the clock of the ages (018 FR-005). */
  meId?: string;
  now?: number;
  /** 054: the live snoozes of team rule alerts; absent: none. */
  snoozes?: readonly Snooze[];
  /** 054: the locale of the "until …" of the snoozed chip (the editor's display language). */
  locale?: string;
  /** The work items the pull requests link to that the list does not hold (canvas v208). */
  linkedItems?: ReadonlyMap<number, LinkedHeld>;
  /**
   * 025: the team rules and the reads only a rule that is on makes (the other side of duplicate links,
   * the teams' areas and sprints). Absent: every rule off.
   */
  rules?: {
    settings: RulesSettings;
    others?: ReadonlyMap<number, OtherItem>;
    teamPlans?: readonly TeamPlan[];
  };
  /** 025: "Show only these" of the alerts banner is on. */
  onlyAlerts?: boolean;
}

/** What a card says before the linked pull requests are read: nothing reached, nothing claimed. */
const UNREAD_ITEM_TRACK: ItemTrack = { prs: [], open: 0, merged: 0, notKnown: true };

/**
 * 004's groups with only the passing cards. A group or section that the search emptied is not
 * drawn (FR-010), nor a sprint with no card of the user's; one the filters emptied keeps its group.
 */
export function pruneGroups(
  groups: readonly GroupModel[],
  passing: ReadonlySet<number>,
  hidden: ReadonlySet<number> = new Set(),
): GroupModel[] {
  const out: GroupModel[] = [];
  for (const g of groups) {
    const before = g.closed.length + g.cards.length;
    const cards = g.cards.filter((c) => passing.has(c.id));
    const closed = g.closed.filter((c) => passing.has(c.id));
    const hiddenCount = [...g.cards, ...g.closed].filter((c) => hidden.has(c.id)).length;
    // No card, or emptied by the search: not drawn. Emptied by the filters: kept, with its hidden count (FR-010).
    if (before === 0) continue;
    if (cards.length === 0 && closed.length === 0 && hiddenCount === 0) continue;
    out.push({ ...g, cards, closed, ...(hiddenCount ? { hiddenCount } : {}) });
  }
  return out;
}

/** The cards a Work tab lists: every section and closed fold of every group. */
export const cardCount = (groups: readonly GroupModel[]): number =>
  groups.reduce((n, g) => n + g.closed.length + g.cards.length, 0);

/** Every card of the list, in backlog order: each group's cards, then its "Other items". */
const cardsOf = (list: MyWorkList): WorkItemCard[] =>
  list.groups.flatMap((g) => [
    ...g.cards.open,
    ...g.other.open,
    ...g.cards.closed,
    ...g.other.closed,
  ]);

/** Ids of the items being worked on, here or in another worktree. */
const workingSet = (
  cards: readonly WorkItemCard[],
  branches: BranchFacts,
  pullRequests: PullRequestFacts,
  settings: WorkingOnSettings,
): Set<number> => {
  const w = workingOnOf(cards, branches, {
    pullRequests,
    showWorktrees: settings.showWorktrees,
    includeLinked: settings.includeLinked,
  });
  return new Set([...w.here, ...w.worktree]);
};

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];

/** The working days of the first followed team (003); Monday to Friday before it is known. */
export const workingDaysOf = (groups: readonly SprintGroup[]): readonly string[] =>
  groups[0]?.teams[0]?.workingDays ?? WEEKDAYS;

/** The level of the requirements, whatever a team calls it (API-PROCX-5). */
const REQUIREMENT_CATEGORY = "Microsoft.RequirementCategory";

/**
 * The linked items to verify (020 FR-008): of a type of the requirement level (by its category id,
 * on any team's backlog) or of the process's bug category, wherever the team places bugs. Types are
 * read from what is held (the list's cards and the linked items read up front); an unknown type
 * is left out.
 */
function verifyOf(
  list: MyWorkList,
  process: ProcessModel,
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined> | undefined,
  linked: ReadonlyMap<number, LinkedHeld> | undefined,
): (ids: readonly number[]) => number[] {
  const verifyTypes = new Set(process.bugTypes.map((t) => t.toLowerCase()));
  for (const b of backlogs?.values() ?? [])
    for (const level of b?.levels ?? [])
      if (level.id === REQUIREMENT_CATEGORY)
        for (const t of level.types) verifyTypes.add(t.toLowerCase());
  const types = new Map<number, string>();
  for (const c of cardsOf(list)) types.set(c.id, c.type);
  for (const e of linked?.values() ?? []) if (e.status === "read") types.set(e.id, e.type);
  return (ids) => workItemsToVerify(ids, (id) => types.get(id), verifyTypes);
}

/**
 * 025: the level of a work item a PR links to, from the types held (the list's cards, the linked items
 * read): a requirement (category of any team's backlog) or a bug (the process's bug category), else
 * other. Undefined while the item's type is not held (constitution II).
 */
export function linkedKindOf(
  list: MyWorkList,
  process: ProcessModel,
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined> | undefined,
  linked: ReadonlyMap<number, LinkedHeld> | undefined,
): (id: number) => LinkedKind | undefined {
  const bugs = new Set(process.bugTypes.map((t) => t.toLowerCase()));
  const requirements = new Set<string>();
  for (const b of backlogs?.values() ?? [])
    for (const level of b?.levels ?? [])
      if (level.id === REQUIREMENT_CATEGORY)
        for (const t of level.types) requirements.add(t.toLowerCase());
  const types = new Map<number, string>();
  for (const c of cardsOf(list)) types.set(c.id, c.type);
  for (const e of linked?.values() ?? []) if (e.status === "read") types.set(e.id, e.type);
  return (id) => {
    const type = types.get(id)?.toLowerCase();
    if (type === undefined) return undefined;
    return bugs.has(type) ? "bug" : requirements.has(type) ? "requirement" : "other";
  };
}

/** The Now tab and the PRs tab (story 2, FR-012), from the facts of 007–009. */
function slice(
  list: MyWorkList,
  process: ProcessModel,
  ctx: PrContext,
  pullRequests: PullRequestFacts,
  reviews: ReviewFacts,
  branches: BranchFacts,
  changed: ReadonlySet<number> | undefined,
  backlogs: ReadonlyMap<string, TeamBacklogModel | undefined> | undefined,
  settings: {
    resolvedCountsAsDone: boolean;
    priorityField: string;
    asleepAfterDays: number;
    teamColors?: TeamPalette;
    now: number;
    followedTeams: string[];
    workingOn: WorkingOnSettings;
    /** 025: the alerts by item id. */
    alerts?: ReadonlyMap<number, readonly Alert[]>;
    /** 054: the snoozed alerts by item id, soonest end first. */
    snoozed?: ReadonlyMap<number, readonly CardSnoozed[]>;
    fillEntries?: readonly FillEntry[];
    typeFieldsOf?: (type: string) => readonly FieldInfo[] | undefined;
  },
) {
  const cards = cardsOf(list);
  // The team of each card's group, for its menu level (017).
  const teamById = new Map<number, TeamBacklogModel | undefined>(
    list.groups.flatMap((g) => {
      const team = teamOfGroup(g, backlogs);
      return cardsOf({ groups: [g] }).map((c): [number, TeamBacklogModel | undefined] => [
        c.id,
        team,
      ]);
    }),
  );
  // The followed team whose sprint holds each card (the team badge, 018 FR-006).
  const teamNameById = new Map<number, string>(
    list.groups.flatMap((g) => {
      const t = g.teams.find((x) => backlogs?.get(x.id)) ?? g.teams[0];
      return t ? cardsOf({ groups: [g] }).map((c): [number, string] => [c.id, t.name]) : [];
    }),
  );
  const visibleIds = new Set(cards.map((c) => c.id));
  const working = workingOnOf(cards, branches, {
    pullRequests,
    showWorktrees: settings.workingOn.showWorktrees,
    includeLinked: settings.workingOn.includeLinked,
  });
  // No track before the first read of the linked pull requests: stations "not reached" would
  // claim more than is known (constitution II).
  const trackOf = new Map(
    pullRequests.linked.status === "unknown"
      ? []
      : cards.map((c) => [
          c.id,
          buildItemTrack({
            card: c,
            process,
            pullRequests,
            branches,
            ...(settings.resolvedCountsAsDone ? { resolvedCountsAsDone: true } : {}),
          }),
        ]),
  );
  /** A card with its track, and its branch or worktree mark (story 3). */
  const decorate = (m: CardModel): CardModel => {
    const itemTrack = trackOf.get(m.id);
    const mark = working.here.includes(m.id)
      ? "here"
      : working.worktree.includes(m.id)
        ? "worktree"
        : undefined;
    const card = byCardId.get(m.id);
    const team = teamNameById.get(m.id);
    const rows = new Map((card?.rows ?? []).map((r) => [r.id, r]));
    const tasks = m.tasks?.map((t) => {
      const branch = taskBranchOf(rows.get(t.id)?.branchRefs, branches);
      return branch ? { ...t, branch } : t;
    });
    return {
      ...m,
      ...(tasks ? { tasks } : {}),
      ...(card
        ? {
            card: buildWorkItemCard({
              card,
              process,
              pullRequests,
              branches,
              itemTrack: itemTrack ?? UNREAD_ITEM_TRACK,
              ...(mark
                ? { here: mark === "here" ? ("current" as const) : ("worktree" as const) }
                : {}),
              ...(team ? { team } : {}),
              followedTeams: settings.followedTeams,
              priorityField: settings.priorityField,
              asleepAfterDays: settings.asleepAfterDays,
              ...(settings.teamColors ? { teamColors: settings.teamColors } : {}),
              now: settings.now,
              visibleIds,
              ...(settings.alerts?.get(card.id) ? { alerts: settings.alerts.get(card.id)! } : {}),
              ...(settings.snoozed?.get(card.id)
                ? { snoozed: settings.snoozed.get(card.id)! }
                : {}),
              ...(settings.fillEntries ? { fillEntries: settings.fillEntries } : {}),
              ...(settings.typeFieldsOf ? { typeFieldsOf: settings.typeFieldsOf } : {}),
            }),
          }
        : {}),
      ...(mark ? { workingOn: mark } : {}),
      ...(changed?.has(m.id) ? { changed: true } : {}),
    };
  };
  const byCardId = new Map(cards.map((c) => [c.id, c]));
  const finishing = cards.filter((c) => isFinish(c, process, pullRequests.linked));
  // 022 FR-015: the same filter as the PRs tab (021's clock); the PRs tab keeps its own count of the hidden.
  const nowReviews: ReviewFacts =
    reviews.waiting.status === "known"
      ? {
          ...reviews,
          waiting: {
            ...reviews.waiting,
            value: splitOptional(reviews.waiting.value, ctx.includeOptional ?? false).shown,
          },
        }
      : reviews;
  const queue = buildQueue({
    reviews: nowReviews,
    pullRequests,
    branches,
    finish: finishing.map((c) => ({
      id: c.id,
      prKeys: c.pullRequestRefs.map((r) => prKey(r.repoId, r.id)),
    })),
  });
  const reviewsByKey = new Map(
    (nowReviews.waiting.status === "known" ? nowReviews.waiting.value : []).map((r) => [
      r.pr.key,
      r,
    ]),
  );
  const mineByKey = new Map(
    (pullRequests.mine.status === "known" ? pullRequests.mine.value : []).map((p) => [p.key, p]),
  );
  const byId = new Map(finishing.map((c) => [c.id, c]));
  const entries: NeedsYouEntryModel[] = [];
  for (const e of queue.entries) {
    const s = e.subject;
    if (s.kind === "branches")
      entries.push({ verb: e.verb, key: "branches", reason: e.reason, subject: s });
    else if (s.kind === "workItem") {
      const card = byId.get(s.id);
      if (card)
        entries.push({
          verb: e.verb,
          key: `wi:${s.id}`,
          reason: e.reason,
          subject: {
            kind: "workItem",
            card: decorate(cardModel(card, process, teamById.get(card.id))),
          },
        });
    } else {
      const review = reviewsByKey.get(s.key);
      const pr = review ? undefined : mineByKey.get(s.key);
      const card = review ? reviewCard(review, ctx) : pr ? prCard(pr, ctx) : undefined;
      if (card)
        entries.push({
          verb: e.verb,
          key: `pr:${s.key}`,
          reason: e.reason,
          subject: { kind: "pr", card },
        });
    }
  }
  // Unknown means not read yet, or for branches no repository open: never a "Couldn't load".
  const failed: MissingSource[] = queue.missing.filter((m) =>
    m === "reviews"
      ? reviews.waiting.status === "failed"
      : m === "branches"
        ? branches.deletable.status === "failed"
        : pullRequests.mine.status === "failed" || pullRequests.linked.status === "failed",
  );
  // Branches that failed because the PR list did (their input is 008's list): a Retry of branches
  // reads nothing new, so the line is drawn without one (019 FR-011).
  const noRetry: MissingSource[] =
    failed.includes("branches") && pullRequests.mine.status === "failed" ? ["branches"] : [];
  const queued = new Set(
    entries.flatMap((e) => (e.subject.kind === "workItem" ? [e.subject.card.id] : [])),
  );
  const loading = reviews.waiting.status === "unknown" || pullRequests.mine.status === "unknown";
  return {
    now: {
      queue: entries,
      missing: failed,
      ...(noRetry.length > 0 ? { noRetry } : {}),
      ...(loading ? { loading } : {}),
      // An item in the queue is drawn once, there (019 US4).
      workingOn: [...working.here, ...working.worktree].flatMap((id) => {
        if (queued.has(id)) return [];
        const card = byCardId.get(id);
        return card ? [decorate(cardModel(card, process, teamById.get(card.id)))] : [];
      }),
    },
    decorate,
    prs: prsTab(reviews, pullRequests, ctx),
    // The count stands only when its sources are known; branches feed clean alone (story 2.4).
    queueCount: queue.missing.some((m) => m !== "branches") ? undefined : queue.count,
  };
}

export function buildSidebarViewModel(raw: SidebarInput): SidebarViewModel {
  // Unsettled (036/FR-016): no alerts, no waiting lists, no "changed" dots; unknown is silent.
  const unsettled = raw.settled === false;
  const input: SidebarInput = unsettled
    ? { ...raw, list: withoutStaleFacts(raw.list), changed: undefined }
    : raw;
  const base = buildViewModel(input);
  const { list } = input;
  const pullRequestsKnown = input.pullRequests ?? NO_PULL_REQUEST_FACTS;
  const workingOnSettings = input.workingOnSettings ?? WORKING_ON_DEFAULTS;
  // The PR group exists once the linked pull requests are read (unknown: no group, II).
  const prFacts =
    pullRequestsKnown.linked.status === "unknown" ? undefined : factsByKey(pullRequestsKnown);
  const prStatusOf = prFacts ? (card: WorkItemCard) => cardPrStatus(card, prFacts) : undefined;
  // 025: the alerts of every checked item, from what is held (no rule on: none, no work).
  const rulesInput = input.rules;
  const alertsById = new Map<number, Alert[]>();
  const snoozedById = new Map<number, CardSnoozed[]>();
  const toFix: NonNullable<SidebarViewModel["toFix"]> = [];
  const snoozedAlerts: NonNullable<SidebarViewModel["snoozedAlerts"]> = [];
  if (
    !unsettled &&
    rulesInput &&
    (anyWorkItemRuleOn(rulesInput.settings) || fillClearOn(input.fillEntries)) &&
    list.kind === "ready" &&
    input.connection.kind === "ready"
  ) {
    const cards = cardsOf(list.data.list);
    const ctx = {
      settings: rulesInput.settings,
      process: list.data.process,
      pullRequests: pullRequestsKnown,
      resolvedCountsAsDone: input.resolvedCountsAsDone === true,
      ...(rulesInput.others ? { others: rulesInput.others } : {}),
      ...(rulesInput.teamPlans ? { teamPlans: rulesInput.teamPlans } : {}),
      knownFields: knownFieldsByType(cards),
      ...(input.fillEntries && input.typeFieldsOf
        ? {
            fill: {
              entries: input.fillEntries,
              typeFieldsOf: input.typeFieldsOf,
              positionOf: (type: string, state: string) =>
                statePosition(list.data.process, type, state),
            },
          }
        : {}),
      ...(input.typeFieldsOf ? { fieldsOf: input.typeFieldsOf } : {}),
    };
    // 054: a snoozed alert leaves every count (FR-004); the card keeps it as a chip.
    const project = input.connection.connection.project;
    const snoozes = input.snoozes ?? [];
    const snoozeNow = input.now ?? Date.now();
    for (const c of cards) {
      const all = alertsOfCard(c, ctx);
      const { active: alerts, snoozed } = splitSnoozed(
        all,
        (a) =>
          snoozeKey({
            project,
            kind: "wi",
            id: c.id,
            rule: a.rule,
            ...(a.subject !== undefined ? { subject: a.subject } : {}),
          }),
        snoozes,
        snoozeNow,
      );
      if (snoozed.length > 0) {
        const chips = [...snoozed]
          .sort((a, b) => a.end - b.end)
          .map((s) => ({
            message: s.item.message,
            until: untilText(s.end, snoozeNow, input.locale),
          }));
        snoozedAlerts.push({
          id: c.id,
          title: c.title,
          alerts: snoozed.map((s) => s.item),
          until: chips,
        });
        snoozedById.set(c.id, chips);
      }
      if (alerts.length === 0) continue;
      alertsById.set(c.id, alerts);
      toFix.push({ id: c.id, title: c.title, alerts });
    }
  }
  const alertsOn =
    !unsettled &&
    rulesInput !== undefined &&
    (anyWorkItemRuleOn(rulesInput.settings) || fillClearOn(input.fillEntries));
  const filtered =
    list.kind === "ready" && input.connection.kind === "ready"
      ? applyFilters({
          list: list.data.list,
          process: list.data.process,
          filters: input.filters ?? NO_FILTERS,
          search: input.search ?? "",
          ...(workingOnSettings.ignoreFilters
            ? {
                workingOn: workingSet(
                  cardsOf(list.data.list),
                  input.branches ?? NO_BRANCH_FACTS,
                  pullRequestsKnown,
                  workingOnSettings,
                ),
              }
            : {}),
          ...(prStatusOf ? { prStatusOf } : {}),
          ...(input.priorityField ? { priorityField: input.priorityField } : {}),
          ...(input.revealId !== undefined ? { revealId: input.revealId } : {}),
          ...(alertsOn
            ? {
                alerts: {
                  ids: new Set(alertsById.keys()),
                  alwaysShow: rulesInput.settings.alwaysShowAlerts,
                  only: input.onlyAlerts === true,
                },
              }
            : {}),
        })
      : undefined;
  const pruned = filtered
    ? pruneGroups(base.groups, filtered.passing, filtered.hiddenIds)
    : base.groups.filter((g) => g.cards.length + g.closed.length > 0);
  const pullRequests = input.pullRequests ?? NO_PULL_REQUEST_FACTS;
  const reviews = input.reviews ?? NO_REVIEW_FACTS;
  const sliceB =
    list.kind === "ready" && input.connection.kind === "ready"
      ? slice(
          list.data.list,
          list.data.process,
          {
            today: input.today,
            workingDays: workingDaysOf(list.data.groups),
            overdueAfterDays: input.reviewOverdueDays ?? REVIEW_OVERDUE_DAYS,
            ...(input.reviewDueSoonHours !== undefined
              ? { dueSoonHours: input.reviewDueSoonHours }
              : {}),
            includeOptional: input.prOptions?.includeOptional ?? false,
            ...(input.prOptions
              ? {
                  completedPeriod: input.prOptions.completedPeriod,
                  reviewedPeriod: input.prOptions.reviewedPeriod,
                  showDrafts: input.prOptions.showDrafts,
                }
              : {}),
            ...(input.completedThreadsOf ? { completedThreadsOf: input.completedThreadsOf } : {}),
            ...(input.completedThreadsFailed
              ? { completedThreadsFailed: input.completedThreadsFailed }
              : {}),
            ...(input.coverageThresholds ? { coverageThresholds: input.coverageThresholds } : {}),
            ...(input.locale !== undefined ? { locale: input.locale } : {}),
            ...(input.rules &&
            (input.rules.settings.pullRequests.maxOpenDays > 0 ||
              input.rules.settings.pullRequests.maxFilesChanged > 0)
              ? {
                  cautions: {
                    maxOpenDays: input.rules.settings.pullRequests.maxOpenDays,
                    maxFilesChanged: input.rules.settings.pullRequests.maxFilesChanged,
                    workingDays: workingDaysOf(list.data.groups),
                  },
                }
              : {}),
            meId: input.meId ?? "",
            now: input.now ?? Date.parse(`${input.today}T12:00:00`),
            branches: input.branches ?? NO_BRANCH_FACTS,
            ...(input.prNotes ? { notes: input.prNotes } : {}),
            ...(input.runsOf ? { runsOf: input.runsOf } : {}),
            ...(input.prEvents ? { events: input.prEvents } : {}),
            verifyOf: verifyOf(
              list.data.list,
              list.data.process,
              list.data.backlogs,
              input.linkedItems,
            ),
          },
          pullRequests,
          reviews,
          input.branches ?? NO_BRANCH_FACTS,
          input.changed,
          list.data.backlogs,
          {
            resolvedCountsAsDone: input.resolvedCountsAsDone === true,
            priorityField: input.priorityField ?? "",
            asleepAfterDays: input.asleepAfterDays ?? 0,
            ...(input.teamColors ? { teamColors: input.teamColors } : {}),
            now: input.now ?? Date.now(),
            alerts: alertsById,
            snoozed: snoozedById,
            ...(input.fillEntries ? { fillEntries: input.fillEntries } : {}),
            ...(input.typeFieldsOf ? { typeFieldsOf: input.typeFieldsOf } : {}),
            workingOn: workingOnSettings,
            followedTeams: [
              ...new Set(
                [...list.data.list.groups, ...list.data.groups].flatMap((g) =>
                  g.teams.map((t) => t.name),
                ),
              ),
            ],
          },
        )
      : undefined;
  const decorated = sliceB
    ? pruned.map((g) => {
        const cards = g.cards.map(sliceB.decorate);
        const closed = g.closed.map(sliceB.decorate);
        return { ...g, cards, closed };
      })
    : pruned;
  // Whole-sprint counts (019 FR-014): the sprint's own group only, never "Other items".
  const counts = list.kind === "ready" ? list.data.sprintCounts : undefined;
  const groups = counts
    ? decorated.map((g) => {
        const c = g.key.startsWith("sprint:")
          ? counts.get(g.key.slice("sprint:".length))
          : undefined;
        return c ? { ...g, sprintCounts: c } : g;
      })
    : decorated;
  const tabs = buildTabs({
    workCount: cardCount(groups),
    ...(sliceB?.queueCount !== undefined ? { queueCount: sliceB.queueCount } : {}),
    ...(sliceB ? { prs: sliceB.prs } : {}),
  });
  const linked =
    list.kind === "ready" && input.linkedItems
      ? linkedModels(input.linkedItems, list.data.list, list.data.process, {
          resolvedCountsAsDone: input.resolvedCountsAsDone === true,
          followedTeams: [
            ...new Set(
              [...list.data.list.groups, ...list.data.groups].flatMap((g) =>
                g.teams.map((t) => t.name),
              ),
            ),
          ],
          ...(input.teamColors ? { teamColors: input.teamColors } : {}),
        })
      : undefined;
  return {
    ...(base.viewState ? { viewState: base.viewState } : {}),
    ...(base.banner ? { banner: base.banner } : {}),
    ...(unsettled ? { settled: false as const } : {}),
    ...(linked ? { linked } : {}),
    tabs,
    work: {
      groups,
      ...(input.ungrouped ? { ungrouped: true } : {}),
      ...(filtered ? { filters: filtered.panel } : {}),
      ...(filtered?.alertsBanner
        ? {
            alertsBanner: {
              ...filtered.alertsBanner,
              // 054/FR-005: "· M snoozed", M items; only with the banner (no banner for snoozes alone).
              ...(snoozedAlerts.length ? { snoozed: snoozedAlerts.length } : {}),
            },
          }
        : {}),
      ...(alertsOn && input.onlyAlerts ? { onlyAlerts: true } : {}),
      ...(list.kind === "ready" ? { searchHints: searchHints(list.data.list) } : {}),
      hiddenByFilters: filtered?.hiddenByFilters ?? 0,
    },
    ...(sliceB ? { now: sliceB.now, prs: sliceB.prs } : {}),
    ...(toFix.length > 0 ? { toFix } : {}),
    ...(snoozedAlerts.length > 0 ? { snoozedAlerts } : {}),
    ...(base.itemUrl ? { itemUrl: base.itemUrl } : {}),
  };
}
