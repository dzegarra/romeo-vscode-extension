import type { PullRequestAnswer } from "../answers";
import { buildList } from "../myWork/buildList";
import type { WorkItem, WorkItemCard } from "../myWork/model";
import type { CiStatus } from "../sidebar/inputs";
import { itemLinkText, prLinkText, waitsForUser } from "../team/links";
import { linkedFromItems, prKeyOf, waitingLabel } from "../team/pullRequests";
import type { Scope } from "../team/scope";
import type { PersonWork, TeamSnapshot, WaitingPr } from "../team/snapshot";
import type { DaysOff } from "../team/daysOff";
import type { Team } from "../sprints/model";
import { pathIsUnder } from "../sprints/paths";
import { otherSummary, userSummary, withDaysOff } from "../team/summary";
import { axisPosition } from "./axis";
import { offModel, type OffResult, type OffSubject } from "./daysOffSpans";
import { listed, ms, rowEntries, type EntryContext, type RowMode } from "./rows";
import { buildSections, type SectionId } from "./sections";
import type { Footer, PersonSection, Section, TeamFooter, TimelineRow } from "./types";
import type { StateUpdate } from "./states";
import type { PrData, ViewModelInput } from "./viewModel";

// The person sections of Whole team (015 US2; TIMELINE-21..25): "You" first, with 014's own
// sections untouched, then each chosen person by name, also without items. Their rows are the
// same rows as the user's (rows.ts), read-only, collapsed at first, their bar starting at their
// task's activation, else the item's, marked approximate: their commits are never read
// (TIMELINE-24). This module maps a snapshot (core/team) to sections; core/team imports nothing
// from here. Moments come from `input.now`: nothing reads the clock.

/**
 * 022 FR-011: the names of the teams (already read) whose areas hold one of the person's items, in
 * the teams' order, each once. Undefined when no team matches or no area path is known: nothing
 * is asked and nothing is guessed (constitution II).
 */
export function teamsOfPerson(
  itemIds: readonly number[],
  items: ReadonlyMap<number, WorkItem>,
  teams: readonly Team[] | undefined,
): string[] | undefined {
  if (!teams?.length) return undefined;
  const paths = (field: string): string[] =>
    itemIds.flatMap((id) => {
      const v = items.get(id)?.fields[field];
      return typeof v === "string" && v ? [v] : [];
    });
  const names = new Set<string>();
  for (const t of teams) {
    const own = paths(t.teamField || "System.AreaPath");
    if (own.some((p) => t.areas.some((a) => pathIsUnder(p, a.value, a.includeChildren))))
      names.add(t.name);
  }
  return names.size ? [...names] : undefined;
}

const teamsField = (teams: string[] | undefined): { teams?: string[] } => (teams ? { teams } : {});

/** The fold choices of one person's section (015 T022): the header, and its own sections. */
export interface PersonFold {
  folded?: boolean;
  sections?: Partial<Record<SectionId, boolean>>;
}

/**
 * `romeo-azdo.timeline.folds`: the user's three sections as in 014, and `people` for every person of
 * Whole team, by identity id. A key 014 does not know is kept by its writers (`{...saved}`).
 */
export type Folds = Partial<Record<SectionId, boolean>> & {
  people?: Record<string, PersonFold>;
};

export function personFold(folds: Folds | undefined, personId: string): PersonFold {
  return folds?.people?.[personId] ?? {};
}

/** The folds with one person's header folded or opened (the `foldPerson` message). */
export function withPersonFolded(folds: Folds, personId: string, folded: boolean): Folds {
  const old = personFold(folds, personId);
  return {
    ...folds,
    people: { ...folds.people, [personId]: { ...old, folded } },
  };
}

/** The folds with one of a person's own sections folded or opened. */
export function withPersonSection(
  folds: Folds,
  personId: string,
  section: SectionId,
  folded: boolean,
): Folds {
  const old = personFold(folds, personId);
  return {
    ...folds,
    people: {
      ...folds.people,
      [personId]: { ...old, sections: { ...old.sections, [section]: folded } },
    },
  };
}

/** What the whole-team views add to the input (015 US2). */
export interface TeamViewInput {
  scope: Scope;
  snapshot: TeamSnapshot;
  /** The signed-in user: their section is "You", the first. */
  user: { id: string; name: string; uniqueName?: string };
  /**
   * What the timeline's store read of a PR's history (threads, iterations, builds), by key: only
   * for a PR under a row the user expanded (014 US2). A PR with no entry is not read.
   */
  history?: (key: string) => PrHistoryOf | undefined;
  /**
   * 022 FR-020: the state history (updates) already read of an item of another person, by id.
   * Without it, the item has only its state change date: a Done item then draws no bars.
   */
  stateUpdates?: (id: number) => readonly StateUpdate[] | undefined;
}

/** What a row of another person reads of a PR's history; `loading` makes the row busy. */
export type PrHistoryOf = Pick<PrData, "threads" | "iterations" | "builds" | "failed" | "loading">;

export interface PersonSectionsInput {
  team: TeamViewInput;
  /** The context of the user's timeline: axis days, teams, options, and `input`. */
  ctx: EntryContext;
  folds: Folds;
  groupCompleted: boolean;
  /** 014's own result, untouched, wrapped as "You". */
  you: { sections: Section[]; needYou: number; sleeping: Footer["asleep"] };
  /** The user's cards: which of their items wait on whose. */
  cards: readonly WorkItemCard[];
  /** The days off of the current sprint (US4); unset: none known. */
  daysOff?: DaysOff;
}

export interface PersonSectionsResult {
  /** The stripe spans per section id, and the axis' days with who is off on each (US4). */
  off: OffResult;
  sections: PersonSection[];
  asleep: Footer["asleep"];
  footer: TeamFooter;
}

const CI: Record<string, CiStatus> = {
  succeeded: "succeeded",
  failed: "failed",
  running: "running",
  none: "none",
};

/** The user's items that wait on each open predecessor: `predecessor id → the user's item ids`. */
export function waitedOnBy(cards: readonly WorkItemCard[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const c of cards)
    for (const pred of c.waitingFor) out.set(pred, [...(out.get(pred) ?? []), c.id]);
  return out;
}

const byName = (a: PersonWork, b: PersonWork): number =>
  a.person.name.localeCompare(b.person.name, undefined, {
    sensitivity: "base",
  }) || a.person.id.localeCompare(b.person.id);

function reviewable(pr: PullRequestAnswer, authorId: string): boolean {
  if (pr.status !== "active" || pr.isDraft) return false;
  if (pr.createdBy.id.toLowerCase() !== authorId.toLowerCase()) return false;
  return (pr.reviewers ?? []).some((r) => !r.isContainer && r.vote === 0 && r.hasDeclined !== true);
}

/** The axis holds the moment now: the waiting lists are drawn only then (TIMELINE-58). */
function axisHasNow(days: EntryContext["days"], nowMs: number): boolean {
  return days.length > 0 && nowMs >= days[0]!.startMs && axisPosition(nowMs, days) < days.length;
}

/** "2 d", "<1 d": whole days since the publication. */
function waitDays(sinceMs: number, nowMs: number): string {
  const days = Math.floor(Math.max(0, nowMs - sinceMs) / 86_400_000);
  return days < 1 ? "<1 d" : `${days} d`;
}

/**
 * The rows of a person's WAITING FOR REVIEW (015 US3): one read-only row per PR that waits for
 * their review, from its publication to now (the creation date, faded and busy, while the
 * publication is read). No button, no children; the badge opens the PR like any other.
 */
export function waitingRows(
  waiting: readonly WaitingPr[],
  person: { id: string; name: string },
  days: EntryContext["days"],
  nowMs: number,
): TimelineRow[] {
  if (!axisHasNow(days, nowMs)) return [];
  return waiting.map((w) => {
    const since = Math.min(ms(w.publishedAt) ?? nowMs, nowMs);
    return {
      id: `${person.id}/r${w.pr.pullRequestId}`,
      kind: "review",
      label: {
        ref: { kind: "pr", id: w.pr.pullRequestId, prState: "active" },
        title: w.pr.title,
        meta: waitingLabel({
          author: w.pr.createdBy.displayName,
          required: w.required,
          yours: w.yours,
        }),
        ...(w.yours ? { metaTone: "you" as const } : {}),
      },
      spans: [
        {
          from: axisPosition(since, days),
          to: axisPosition(nowMs, days),
          kind: "phase",
          waiting: true,
          label: w.loading ? "waiting" : `waiting ${waitDays(since, nowMs)}`,
          ...(w.loading ? { approximate: true } : {}),
        },
      ],
      marks: [],
      expandable: false,
      readOnly: true,
      ...(w.loading ? { busy: true } : {}),
    } satisfies TimelineRow;
  });
}

export function buildPersonSections(input: PersonSectionsInput): PersonSectionsResult {
  const { team, ctx, folds } = input;
  const { snapshot, user } = team;
  const base = ctx.input;
  const nowMs = base.now.getTime();
  const waited = waitedOnBy(input.cards);

  // What every person's rows read of the PRs: the snapshot's answers and CI, nothing else.
  const linked = linkedFromItems([...snapshot.items.values()]);
  const prData = new Map<string, PrData>();
  for (const [key, answer] of snapshot.pullRequests)
    prData.set(key, {
      answer,
      ...team.history?.(key),
      status: {
        ci: CI[snapshot.ci.get(key) ?? ""] ?? "unknown",
        conflicts: answer.mergeStatus === "conflicts",
        changesRequested: false,
      },
      workItemIds: linked.get(key)?.workItemIds ?? [],
    });

  const you: PersonSection = {
    id: user.id,
    name: user.name,
    you: true,
    folded: personFold(folds, user.id).folded ?? false,
    summary: userSummary({
      needYou: input.you.needYou,
      asleep: input.you.sleeping.length,
    }),
    sections: input.you.sections,
  };
  const asleep: Footer["asleep"] = input.you.sleeping.map((a) => ({
    ...a,
    owner: "You",
  }));
  const sections: PersonSection[] = [you];
  const subjects: OffSubject[] = [
    {
      id: user.id,
      name: "You",
      you: true,
      person: {
        id: user.id,
        ...(user.uniqueName ? { uniqueName: user.uniqueName } : {}),
      },
    },
    ...[...snapshot.people].sort(byName).map((pw): OffSubject => ({
      id: pw.person.id,
      name: pw.person.name,
      you: false,
      ...(pw.person.personKey ? { personKey: pw.person.personKey } : {}),
      person: {
        id: pw.person.id,
        ...(pw.person.uniqueName ? { uniqueName: pw.person.uniqueName } : {}),
      },
    })),
  ];
  const off = offModel(ctx.days, input.daysOff, subjects);
  const offCount = (id: string): number =>
    (off.byPerson[id] ?? []).reduce((n, sp) => n + sp.days, 0);
  you.summary = withDaysOff(you.summary, offCount(user.id));

  const context = snapshot.context;
  for (const pw of [...snapshot.people].sort(byName)) {
    // The work could not be read: neither skeleton rows nor "No work item", only the footer's error.
    if (snapshot.state === "failed" && pw.itemIds.length === 0) continue;
    const fold = personFold(folds, pw.person.id);
    const list = buildList({
      meId: pw.person.id,
      mine: pw.itemIds,
      items: snapshot.items,
      groups: context?.groups ?? [],
      backlogs: context?.backlogs ?? new Map(),
      process: context?.process ?? base.process,
      resolvedCountsAsDone: base.resolvedCountsAsDone === true,
    });
    const cards = listed(list, new Set((context?.groups ?? []).map((g) => g.sprint.id)));
    const prsOf = (card: WorkItemCard): PullRequestAnswer[] =>
      card.pullRequestRefs.flatMap((r) => {
        const pr = snapshot.pullRequests.get(prKeyOf(r.repoId, r.id));
        return pr ? [pr] : [];
      });
    const mode: RowMode = {
      readOnly: true,
      prefix: `${pw.person.id}/`,
      itemLink: (card) =>
        itemLinkText({
          prs: prsOf(card),
          userId: user.id,
          nowMs,
          waitedOnBy: waited.get(card.id) ?? [],
        }),
      prLink: (pr) => prLinkText({ pr, userId: user.id }),
    };
    const personInput: ViewModelInput = {
      list,
      items: snapshot.items,
      process: context?.process ?? base.process,
      ...(base.resolvedCountsAsDone ? { resolvedCountsAsDone: true } : {}),
      ...(base.teams ? { teams: base.teams } : {}),
      ...(base.chosenIds ? { chosenIds: base.chosenIds } : {}),
      updates: new Map(
        cards.flatMap(({ card }) => {
          const got = team.stateUpdates?.(card.id);
          return got ? ([[card.id, got]] as const) : [];
        }),
      ),
      prData,
      taskUpdates: new Map(),
      branches: base.branches,
      now: base.now,
      ...(base.expanded ? { expanded: base.expanded } : {}),
      ...(base.view ? { view: base.view } : {}),
      ...(base.teamColors ? { teamColors: base.teamColors } : {}),
      ...(base.asleepAfterDays !== undefined ? { asleepAfterDays: base.asleepAfterDays } : {}),
    };
    const { entries, sleeping } = rowEntries(cards, { ...ctx, input: personInput }, mode);
    const waiting = waitingRows(pw.waiting, pw.person, ctx.days, nowMs);
    const all = buildSections(entries, fold.sections ?? {}, waiting, input.groupCompleted);
    const hasItems = all.some((s) => s.id !== "waiting" && s.rows.length > 0);
    // The waiting list is absent when empty; a person without an item has no
    // IN PROGRESS or DONE heading, only the line "No work item in these iterations" (the page's).
    const own = all.filter((s) => (s.id === "waiting" || !hasItems ? s.rows.length > 0 : true));

    const prs = new Map<string, PullRequestAnswer>();
    for (const { card } of cards)
      for (const pr of prsOf(card)) prs.set(String(pr.pullRequestId), pr);
    const theirIds = new Set(cards.map((c) => c.card.id));
    const blocking = [...theirIds].flatMap((id) => waited.get(id) ?? []);
    sections.push({
      id: pw.person.id,
      name: pw.person.name,
      ...(pw.person.personKey ? { personKey: pw.person.personKey } : {}),
      you: false,
      folded: fold.folded ?? false,
      summary: withDaysOff(
        otherSummary({
          name: pw.person.name,
          blockingYou: blocking,
          reviewsForYou: [...prs.values()].filter((pr) => waitsForUser(pr, user.id)).length,
          waitForReview: waiting.length,
          waitingOnReviewers:
            snapshot.reviewsKnown !== false &&
            [...prs.values()].some((pr) => reviewable(pr, pw.person.id)),
          asleep: sleeping.length,
        }),
        offCount(pw.person.id),
      ),
      sections: own,
      ...teamsField(teamsOfPerson(pw.itemIds, snapshot.items, base.teams)),
      // Work that was not read is never "No work item": skeleton rows until it is.
      ...(snapshot.state !== "ready" && pw.itemIds.length === 0 ? { loading: true } : {}),
    });
    asleep.push(...sleeping.map((a) => ({ ...a, owner: pw.person.name })));
  }

  return {
    off,
    sections,
    asleep,
    footer: {
      state: snapshot.state,
      ...(snapshot.loading ? { loading: snapshot.loading } : {}),
      ...(snapshot.error ? { error: snapshot.error } : {}),
      nobody: snapshot.chosen === false,
    },
  };
}

/**
 * 022 FR-020: the ids of the Done items of the people whose state history the timeline needs for
 * their bars and does not hold yet; the store asks these once.
 */
export function teamHistoryIds(input: ViewModelInput): number[] {
  const { team } = input;
  if (!team || team.scope !== "team" || !team.stateUpdates) return [];
  const { snapshot } = team;
  const context = snapshot.context;
  const ids = new Set<number>();
  for (const pw of snapshot.people) {
    const personList = buildList({
      meId: pw.person.id,
      mine: pw.itemIds,
      items: snapshot.items,
      groups: context?.groups ?? [],
      backlogs: context?.backlogs ?? new Map(),
      process: context?.process ?? input.process,
      resolvedCountsAsDone: input.resolvedCountsAsDone === true,
    });
    const chosen = new Set((context?.groups ?? []).map((g) => g.sprint.id));
    for (const { card } of listed(personList, chosen))
      if (card.category === "Completed" && !team.stateUpdates(card.id)) ids.add(card.id);
  }
  return [...ids];
}
