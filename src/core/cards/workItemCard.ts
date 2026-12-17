// The model of the work item card (018 FR-001, FR-002, FR-004, FR-006, FR-012). Ported from the old
// project's workItems/workItemCard.ts, generalized: the type name and the backlog level come from the
// process data on the card, never from a name written here; the stations from core/track; the fold rows carry
// the PR chips (core/cards/prChip). Pure: no "vscode", no React.

import type { BranchRef, DepItem, WorkItemCard } from "../myWork/model";
import { STATE_CHANGE_DATE } from "../myWork/fields";
import { prKey } from "../pullRequests/facts";
import type { Classified, ProcessModel } from "../process/model";
import type { BranchFacts, PullRequestFact, PullRequestFacts } from "../sidebar/inputs";
import { buildItemTrack, type ItemTrack } from "../track/itemTrack";
import {
  toneOf,
  type CardBlocker,
  type CardLink,
  type CardTeam,
  type FoldPullRequest,
  type FoldRow,
  type HereKind,
  type TaskBranch,
  type WorkItemCardModel,
} from "./models";
import { buildChain, type ChainDep } from "./hoverCard";
import { stateInfo } from "../process/stateCategory";
import { hex } from "../timeline/color";
import { asleepOf } from "../timeline/asleep";
import type { AxisDay } from "../timeline/types";
import { factsByKey, prChipOf } from "./prChip";
import { teamBadges } from "./teamInitials";
import { applicableEntries, type FieldInfo } from "../fill/entries";
import type { FillEntry } from "../fill/settings";
import { teamPaint, type TeamPalette } from "./teamColors";

export interface WorkItemCardInput {
  card: WorkItemCard;
  process: Pick<ProcessModel, "types">;
  pullRequests: PullRequestFacts;
  branches: Pick<BranchFacts, "current" | "worktrees">;
  resolvedCountsAsDone?: boolean;
  /** 038: the item track already built (the sidebar builds it once; unread: `notKnown`); else built here. */
  itemTrack?: ItemTrack;
  /** Where the item's branch is checked out. */
  here?: HereKind;
  /** The followed team whose sprint holds the item, by name. */
  team?: string;
  /** Every followed team, by name: the badge shows only with two or more (FR-006). */
  followedTeams?: readonly string[];
  /** `romeo-azdo.teams.colors`, parsed: a colour per team name over the palette pick (FR-006). */
  teamColors?: TeamPalette;
  /** `romeo-azdo.cards.priorityField`: the reference name of a field; empty: off (FR-012). */
  priorityField?: string;
  /** The ids of the cards of the view: a parent among them is not repeated on the card. */
  visibleIds?: ReadonlySet<number>;
  /** `romeo-azdo.cards.asleepAfterDays`: working days without a change; 0 or absent: off (FR-012). */
  asleepAfterDays?: number;
  /** The clock (ms) of the asleep rule; default: now. */
  now?: number;
  /** 025: the alerts of the item (core/rules); empty or absent: none. */
  alerts?: readonly { rule: string; message: string }[];
  /** 054: the snoozed alerts, as the card shows them (soonest end first). */
  snoozed?: readonly { message: string; until: string }[];
  /** 029: `romeo-azdo.fill.fields`, parsed; empty or absent: no Fill. */
  fillEntries?: readonly FillEntry[];
  /** 029: the fields of a type (`typeFields`, cached); unread: undefined, and no entry is offered. */
  typeFieldsOf?: (type: string) => readonly FieldInfo[] | undefined;
}

/** The names of the fill entries that apply to the card's item (029 FR-007). */
export function fillFieldsOf(input: WorkItemCardInput): string[] {
  const { card, fillEntries, typeFieldsOf } = input;
  if (!fillEntries?.length || !typeFieldsOf) return [];
  const fields = typeFieldsOf(card.type);
  return applicableEntries(
    [...fillEntries],
    { type: card.type, state: card.state, values: card.fields ?? {} },
    fields ? [...fields] : undefined,
  ).map((a) => a.entry.referenceName);
}

/** The text of a field value: a string, a number, or an identity's name; else none. */
function textOf(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "object" && value !== null) {
    const name = (value as Record<string, unknown>)["displayName"];
    return typeof name === "string" && name ? name : undefined;
  }
  return undefined;
}

/** The value of the priority field the setting names, when the item has it. */
export function priorityOf(
  card: Pick<WorkItemCard, "fields">,
  field: string | undefined,
): string | undefined {
  const name = field?.trim();
  return name ? textOf(card.fields?.[name]) : undefined;
}

/** FR-004: at most this many PR tracks on a card; the rest is "+N more". */
const MAX_TRACKS = 3;

const DAY_MS = 86_400_000;
const MAX_IDLE_SCAN_DAYS = 400;

/** The Monday-to-Friday days from the day of `fromMs` to the day of `toMs`: the axis `asleepOf` counts. */
function weekdaysBetween(fromMs: number, toMs: number): AxisDay[] {
  const days: AxisDay[] = [];
  const first = new Date(fromMs);
  for (let i = 0; i <= MAX_IDLE_SCAN_DAYS; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    if (d.getTime() > toMs) break;
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    days.push({
      date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      label: "",
      weekStart: false,
      ...(weekend ? { dayOff: true } : {}),
      today: false,
      before: false,
      after: false,
      gap: false,
      startMs: d.getTime(),
      endMs: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(),
    });
  }
  return days;
}

/**
 * The asleep badge (FR-012): an in-progress item whose `System.ChangedDate` (held with the item's
 * fields, no request) is `afterDays` working days old or more. Off at 0; without the date, none.
 */
export function asleepOfCard(
  card: Pick<WorkItemCard, "category" | "fields">,
  afterDays: number | undefined,
  now: number,
): { text: string; title: string } | undefined {
  if (!afterDays || afterDays <= 0 || card.category !== "InProgress") return undefined;
  const changed = card.fields?.["System.ChangedDate"];
  const last = typeof changed === "string" ? Date.parse(changed) : Number.NaN;
  if (Number.isNaN(last) || last > now) return undefined;
  const result = asleepOf({
    afterDays,
    inProgress: true,
    changedDates: [changed as string],
    now: new Date(now),
    days: weekdaysBetween(Math.max(last, now - MAX_IDLE_SCAN_DAYS * DAY_MS), now),
  });
  return result
    ? {
        text: `zZ ${result.days}d`,
        title: `No change for ${result.days} working day${result.days === 1 ? "" : "s"}`,
      }
    : undefined;
}

/** The team badge: only with two or more followed teams, for the team of the item's sprint. */
export function teamOf(
  team: string | undefined,
  followedTeams: readonly string[] | undefined,
  palette?: TeamPalette,
): CardTeam | undefined {
  const names = [...new Set(followedTeams ?? [])];
  if (!team || names.length < 2) return undefined;
  const badge = teamBadges(names.includes(team) ? names : [...names, team]).get(team);
  if (!badge) return undefined;
  const { colour, override } = teamPaint(team, palette);
  return {
    initials: badge.initials,
    name: team,
    colour,
    ...(override ? { override } : {}),
  };
}

/** Tasks by state category, the removed ones left out; absent without tasks. */
function tasksOf(card: WorkItemCard): WorkItemCardModel["tasks"] {
  const rows = card.rows.filter((r) => r.category !== "Removed");
  if (rows.length === 0) return undefined;
  const count = (...categories: Classified[]) =>
    rows.filter((r) => categories.includes(r.category)).length;
  return {
    todo: count("Proposed", "Unknown"),
    doing: count("InProgress", "Resolved"),
    done: count("Completed"),
    prs: card.pullRequestRefs.length,
  };
}

/** A pull request of a fold row, told by its chip; none when the store has no fact for it (II). */
function foldPr(
  ref: { repoId: string; id: number },
  facts: ReadonlyMap<string, PullRequestFact>,
): FoldPullRequest | undefined {
  const fact = facts.get(prKey(ref.repoId, ref.id));
  const chip = prChipOf(fact);
  return fact && chip
    ? {
        id: fact.id,
        repoId: fact.repoId,
        chip,
        open: fact.status === "active",
        draft: fact.isDraft,
        workItems: fact.workItemIds,
      }
    : undefined;
}

/**
 * The fold: one row per task (removed ones left out) with the chips of its own pull requests, then a
 * row for each pull request linked to no task (those of the item itself, or of a task not listed).
 * No tasks and no pull requests: empty, no fold.
 */
function foldOf(card: WorkItemCard, pullRequests: PullRequestFacts): FoldRow[] {
  const facts = factsByKey(pullRequests);
  const taskRows = card.rows.filter((r) => r.category !== "Removed");
  const taskKeys = new Set<string>();
  const tasks: FoldRow[] = taskRows.map((r) => {
    const prs = (r.pullRequestRefs ?? []).flatMap((ref) => {
      taskKeys.add(prKey(ref.repoId, ref.id));
      return foldPr(ref, facts) ?? [];
    });
    return {
      kind: "task",
      id: r.id,
      title: r.title,
      category: r.category,
      ...(r.assignee?.displayName
        ? {
            person: {
              name: r.assignee.displayName,
              ...(r.assignee.personKey ? { person: r.assignee.personKey } : {}),
            },
          }
        : {}),
      prs,
    };
  });
  const loose = card.pullRequestRefs
    .filter((ref) => !taskKeys.has(prKey(ref.repoId, ref.id)))
    .flatMap((ref): FoldRow[] => {
      const pr = foldPr(ref, facts);
      const fact = facts.get(prKey(ref.repoId, ref.id));
      return pr && fact
        ? [
            {
              kind: "pullRequest",
              id: pr.id,
              title: fact.title,
              ...(fact.author
                ? {
                    person: {
                      name: fact.author,
                      ...(fact.personKey ? { person: fact.personKey } : {}),
                    },
                  }
                : {}),
              prs: [pr],
            },
          ]
        : [];
    });
  return [...tasks, ...loose];
}

/** What is in the way: the open predecessors, one line each. */
function blockersOf(card: WorkItemCard): CardBlocker[] {
  return card.waitingOn.map((w) => ({
    kind: "waits",
    text: `Waits on #${w.id} · ${w.assignee ? `${w.assignee} · ` : ""}${w.state}`,
  }));
}

/** One line per duplicate link (021 FR-016, API-PROC-10): "Duplicate of #67190 · <state>", both directions. */
export function linksOf(card: Pick<WorkItemCard, "duplicateItems">): CardLink[] {
  const line = (verb: string, d: DepItem): CardLink => ({
    id: d.id,
    text: `${verb} #${d.id}${d.state ? ` · ${d.state}` : ""}`,
    tip: d.title ? `#${d.id} ${d.title}${d.state ? ` · ${d.state}` : ""}` : `#${d.id}`,
  });
  const { of, by = [] } = card.duplicateItems ?? {};
  return [...(of ? [line("Duplicate of", of)] : []), ...by.map((d) => line("Duplicated by", d))];
}

const sameBranch = (a: BranchRef, b: BranchRef) =>
  a.repoId.toLowerCase() === b.repoId.toLowerCase() && a.branch === b.branch;

/**
 * The branch of a task row (021 FR-014): every branch it links, `here` when one is checked out in this
 * window, `worktree` when another worktree has one. No repository open (facts not known): neither.
 */
export function taskBranchOf(
  refs: readonly BranchRef[] | undefined,
  branches: Pick<BranchFacts, "current" | "worktrees">,
): TaskBranch | undefined {
  if (!refs?.length) return undefined;
  const current = branches.current.status === "known" ? branches.current.value : null;
  const worktrees = branches.worktrees.status === "known" ? branches.worktrees.value : [];
  return {
    names: [...new Set(refs.map((r) => r.branch))],
    here: current !== null && refs.some((r) => sameBranch(r, current)),
    worktree: refs.some((r) => worktrees.some((w) => sameBranch(r, w))),
  };
}

/** The chain of the hover card from the linked items the batch read holds (FR-010), no request. */
export function chainOf(
  card: WorkItemCard,
  process: Pick<ProcessModel, "types">,
  followedTeams?: readonly string[],
  ownTeam?: string,
  teamColors?: TeamPalette,
) {
  if (!card.deps) return undefined;
  const resolve = (d: NonNullable<WorkItemCard["deps"]>["predecessors"][number]): ChainDep => {
    if (d.title === undefined) return { id: d.id };
    const t = d.type ? process.types.find((x) => x.name === d.type) : undefined;
    const color =
      d.type && d.state
        ? hex(stateInfo(process as ProcessModel, d.type, d.state)?.color)
        : undefined;
    return {
      id: d.id,
      title: d.title,
      ...(d.type
        ? {
            type: {
              name: d.type,
              // A colour the process does not give is left out, never made up (II).
              ...(hex(t?.color) ? { color: hex(t?.color)! } : {}),
              icon: t?.icon ?? "",
            },
          }
        : {}),
      ...(d.state && d.category
        ? {
            state: {
              name: d.state,
              category: d.category,
              ...(color && d.category !== "Unknown" ? { color } : {}),
            },
          }
        : {}),
      ...(d.sprint ? { sprint: d.sprint } : {}),
      ...(teamOf(d.team, followedTeams, teamColors)
        ? { team: teamOf(d.team, followedTeams, teamColors)! }
        : {}),
    };
  };
  return buildChain({
    self: {
      id: card.id,
      title: card.title,
      ...(teamOf(ownTeam, followedTeams, teamColors)
        ? { team: teamOf(ownTeam, followedTeams, teamColors)! }
        : {}),
      ...(card.deps.sprint ? { sprint: card.deps.sprint } : {}),
    },
    predecessors: card.deps.predecessors.map(resolve),
    successors: card.deps.successors.map(resolve),
  });
}

export function buildWorkItemCard(input: WorkItemCardInput): WorkItemCardModel {
  const { card } = input;
  const item =
    input.itemTrack ??
    buildItemTrack({
      card,
      process: input.process,
      pullRequests: input.pullRequests,
      branches: input.branches,
      ...(input.resolvedCountsAsDone ? { resolvedCountsAsDone: true } : {}),
    });
  const open = item.prs.filter((p) => p.status !== "completed");
  const itemTrack = {
    ...item,
    prs: open.slice(0, MAX_TRACKS),
    more: Math.max(0, open.length - MAX_TRACKS),
  };
  const yourMove = item.next?.yourMove === true;
  // In flight: any next step that is not the user's move.
  const inFlight = item.next !== undefined && !item.next.yourMove;
  const parentCrumb = card.breadcrumb.at(-1);
  const parent =
    parentCrumb && !input.visibleIds?.has(parentCrumb.id)
      ? { id: parentCrumb.id, title: parentCrumb.title, type: parentCrumb.type }
      : undefined;
  const team = teamOf(input.team, input.followedTeams, input.teamColors);
  const priority = priorityOf(card, input.priorityField);
  const tasks = tasksOf(card);
  const chain = chainOf(card, input.process, input.followedTeams, input.team, input.teamColors);
  const asleep = asleepOfCard(card, input.asleepAfterDays, input.now ?? Date.now());
  const links = linksOf(card);
  const fillFields = fillFieldsOf(input);
  const done = card.category === "Completed" || card.category === "Removed";
  const stateChanged = card.fields?.[STATE_CHANGE_DATE];
  const finishedAt =
    card.category === "Completed" && typeof stateChanged === "string" ? stateChanged : undefined;
  return {
    key: String(card.id),
    workItem: card.id,
    // Reopened after merge is abnormal: the warning colour, though it is nobody's move (FR-007).
    tone:
      item.next?.kind === "reopened"
        ? "amber"
        : toneOf({ yourMove, category: card.category, inFlight }),
    ...(done ? { faded: true } : {}),
    ...(finishedAt ? { finishedAt } : {}),
    level: card.level,
    type: card.type,
    id: String(card.id),
    title: card.title,
    state: card.state,
    category: card.category,
    ...(card.notAssignedToMe ? { readOnly: true } : {}),
    yourMove,
    ...(priority ? { priority } : {}),
    ...(team ? { team } : {}),
    ...(asleep ? { asleep } : {}),
    ...(card.assignee?.displayName
      ? {
          assignee: {
            name: card.assignee.displayName,
            ...(card.assignee.personKey ? { person: card.assignee.personKey } : {}),
            ...(card.assignee.uniqueName ? { uniqueName: card.assignee.uniqueName } : {}),
          },
        }
      : {}),
    here: input.here !== undefined,
    ...(input.here ? { hereKind: input.here } : {}),
    ...(parent ? { parent } : {}),
    tags: card.tags,
    blockers: blockersOf(card),
    ...(tasks ? { tasks } : {}),
    ...(card.effort !== undefined ? { effort: String(card.effort) } : {}),
    ...(chain ? { chain } : {}),
    ...(links.length ? { links } : {}),
    ...(input.alerts?.length
      ? { alerts: input.alerts.map((a) => ({ rule: a.rule, message: a.message })) }
      : {}),
    ...(input.snoozed?.length
      ? { snoozed: input.snoozed.map((s) => ({ message: s.message, until: s.until })) }
      : {}),
    ...(fillFields.length ? { fillFields } : {}),
    fold: foldOf(card, input.pullRequests),
    itemTrack,
  };
}
