import type { DepItem, WorkItemCard } from "../myWork/model";
import type { TeamPlan } from "../myWork/boardVisibility";
import type { ProcessModel } from "../process/model";
import { clearCandidates, type FieldInfo } from "../fill/entries";
import { labelIn } from "../process/fieldLabels";
import type { FillEntry } from "../fill/settings";
import { includesName } from "../process/names";
import { classify, doneCategory } from "../process/stateCategory";
import { factOf, factsByKey } from "../cards/prChip";
import type { PullRequestFacts } from "../sidebar/inputs";
import {
  findAlerts,
  type Alert,
  type AlertDuplicate,
  type AlertInput,
  type AlertIteration,
  type AlertPullRequest,
  type FillClearCheck,
} from "./alerts";
import type { RulesSettings } from "./settings";

// The alert input of a card (025 T004): built from what the sidebar already holds (the list's
// items, their tasks and links, the linked PR facts) plus the two reads only a rule that is on makes
// (the other side of duplicate links, the teams' areas and sprints). A source not read leaves its
// part of the input out, and the rules that need it say nothing (constitution II). Pure.

/** The other side of a duplicate link that the list does not hold, as the batch read it. */
export interface OtherItem {
  id: number;
  rev: number;
  state: string;
  iterationPath: string;
  /** `System.WorkItemType`, for the category of `state`; absent: the state name is compared. */
  type?: string;
}

/** What the rules of the work items need besides the card. */
export interface AlertContext {
  settings: RulesSettings;
  process: Pick<ProcessModel, "bugTypes" | "types">;
  pullRequests: PullRequestFacts;
  resolvedCountsAsDone?: boolean;
  /** The originals and duplicates the list does not hold, by id (the store's reads). */
  others?: ReadonlyMap<number, OtherItem>;
  /** The areas and sprints of the project's teams; absent: not read. */
  teamPlans?: readonly TeamPlan[];
  /** Lower case reference names found filled on the items of each type (lower case), see `knownFieldsByType`. */
  knownFields?: ReadonlyMap<string, ReadonlySet<string>>;
  /** 029: absent or no entry with `clearWhenReopened`: no Clear alert. */
  fill?: FillAlertContext;
  /** The fields of a type with their labels (cached metadata), for the texts; unread: undefined. */
  fieldsOf?: (type: string) => readonly FieldInfo[] | undefined;
}

/** 029: the fill entries and what they need to find a value left on a reopened item (US3). */
export interface FillAlertContext {
  entries: readonly FillEntry[];
  /** The fields of a type (cached metadata); unread: undefined, the entries say nothing. */
  typeFieldsOf: (type: string) => readonly FieldInfo[] | undefined;
  /** Where a state stands in its type (`statePosition`). */
  positionOf: (type: string, state: string) => number | undefined;
}

/** Whether a fill entry with `clearWhenReopened` is set (the Clear alert exists only then). */
export const fillClearOn = (entries: readonly FillEntry[] | undefined): boolean =>
  entries?.some((e) => e.clearWhenReopened) === true;

/** Whether any work item rule is on. */
export function anyWorkItemRuleOn(s: RulesSettings): boolean {
  const w = s.workItems;
  return (
    w.tasksOpenWhenFinished ||
    w.taskBranchNotLinked ||
    w.taskPullRequestNotLinked ||
    w.pullRequestTask.enabled ||
    w.noTasksWhenStarted ||
    w.duplicates ||
    w.notInSprintPlan ||
    w.requiredFields.length > 0 ||
    w.tagGroups.length > 0
  );
}

/** The checked items: the requirement level, and the bug types of the process (FR-002). */
export const isChecked = (
  card: Pick<WorkItemCard, "level" | "type">,
  process: Pick<ProcessModel, "bugTypes">,
): boolean => card.level === "requirement" || includesName(process.bugTypes, card.type);

/**
 * The fields each type is known to have: those filled on at least one listed item of the type.
 * The item's own field bag leaves out empty fields, so this is the only metadata at hand without a
 * request; a listed field nobody has filled is ignored, never reported (spec edge case).
 */
export function knownFieldsByType(
  cards: readonly Pick<WorkItemCard, "type" | "fields">[],
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const c of cards) {
    const key = c.type.toLowerCase();
    const set = out.get(key) ?? new Set<string>();
    out.set(key, set);
    for (const [k, v] of Object.entries(c.fields ?? {}))
      if (v !== undefined && v !== null && v !== "") set.add(k.toLowerCase());
  }
  return out;
}

const valueText = (v: unknown): string =>
  typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : JSON.stringify(v);

/** The entries to clear that hold a value on the card (fields come with the sidebar's items, no request). */
function fillClearOf(card: WorkItemCard, fill: FillAlertContext): FillClearCheck[] {
  const fields = fill.typeFieldsOf(card.type);
  return clearCandidates(
    [...fill.entries],
    { type: card.type, state: card.state, values: card.fields ?? {} },
    fields ? [...fields] : undefined,
  ).map(({ entry, referenceName, label }) => ({
    field: entry.referenceName,
    label,
    value: valueText(card.fields?.[referenceName]),
    states: entry.states,
    statePositions: entry.states.map((s) => fill.positionOf(card.type, s)),
    position: fill.positionOf(card.type, card.state),
  }));
}

const iterationOf = (path: string, name: string | undefined): AlertIteration => {
  const parts = path.split("\\").filter(Boolean);
  // The project's root is "not planned"; a deeper path is a sprint or a folder with its own name.
  const label = name ?? (parts.length >= 2 ? parts.at(-1) : undefined);
  return { path, ...(label ? { name: label } : {}) };
};

function duplicatesOf(card: WorkItemCard, ctx: AlertContext): AlertDuplicate[] {
  const links: { dep: DepItem; role: "duplicate" | "original" }[] = [
    ...(card.duplicateItems?.of
      ? [{ dep: card.duplicateItems.of, role: "original" as const }]
      : []),
    ...(card.duplicateItems?.by ?? []).map((dep) => ({ dep, role: "duplicate" as const })),
  ];
  return links.flatMap(({ dep, role }): AlertDuplicate[] => {
    if (dep.state && dep.iterationPath)
      return [
        {
          id: dep.id,
          state: dep.state,
          ...(dep.category ? { category: dep.category } : {}),
          iteration: iterationOf(dep.iterationPath, dep.sprint?.name),
          role,
        },
      ];
    const read = ctx.others?.get(dep.id);
    return read
      ? [
          {
            id: read.id,
            state: read.state,
            ...(read.type
              ? {
                  category: classify(ctx.process, read.type, read.state, {
                    resolvedCountsAsDone: ctx.resolvedCountsAsDone === true,
                  }),
                }
              : {}),
            iteration: iterationOf(read.iterationPath, undefined),
            role,
          },
        ]
      : [];
  });
}

/** The ids of the unheld other sides of the duplicate links of the checked cards: what the store reads. */
export function duplicateIdsToRead(
  cards: readonly WorkItemCard[],
  process: Pick<ProcessModel, "bugTypes">,
): number[] {
  const ids = new Set<number>();
  for (const c of cards) {
    if (!isChecked(c, process)) continue;
    for (const d of [c.duplicateItems?.of, ...(c.duplicateItems?.by ?? [])])
      if (d && !(d.state && d.iterationPath)) ids.add(d.id);
  }
  return [...ids];
}

/** The alert input of a card; `findAlerts` runs on it. */
export function alertInputOf(card: WorkItemCard, ctx: AlertContext): AlertInput {
  const done = { resolvedCountsAsDone: ctx.resolvedCountsAsDone === true };
  const facts =
    ctx.pullRequests.linked.status === "known" ? factsByKey(ctx.pullRequests) : undefined;
  const lookup = facts;
  const pullRequests = lookup
    ? card.pullRequestRefs.flatMap((ref): AlertPullRequest[] => {
        const f = factOf(lookup, ref.repoId, ref.id);
        return f ? [{ id: f.id, status: f.status, isDraft: f.isDraft }] : [];
      })
    : undefined;
  const sprint = card.deps?.sprint?.name;
  const known = ctx.knownFields?.get(card.type.toLowerCase());
  return {
    type: card.type,
    title: card.title,
    state: card.state,
    category: doneCategory(card.category, done),
    tags: card.tags,
    fields: { ...card.fields },
    ...(known ? { knownFields: known } : {}),
    ...(card.areaPath ? { areaPath: card.areaPath } : {}),
    ...(card.iterationPath ? { iteration: iterationOf(card.iterationPath, sprint) } : {}),
    tasks: card.rows.map((r) => ({
      id: r.id,
      title: r.title,
      state: r.state,
      category: doneCategory(r.category, done),
      pullRequestIds: (r.pullRequestRefs ?? []).map((p) => p.id),
      branches: (r.branchRefs ?? []).map((b) => b.branch),
      type: r.type,
      ...(r.areaPath ? { areaPath: r.areaPath } : {}),
      ...(r.iterationPath ? { iterationPath: r.iterationPath } : {}),
    })),
    // The children of the item are all read, or the item's relations are not there at all.
    tasksKnown: card.unreadableChildren === 0 && card.ownBranchRefs !== undefined,
    ...(pullRequests ? { pullRequests } : {}),
    ...(card.ownBranchRefs ? { branches: card.ownBranchRefs.map((b) => b.branch) } : {}),
    ...(card.ownPullRequestRefs
      ? { linkedPullRequestIds: card.ownPullRequestRefs.map((p) => p.id) }
      : {}),
    ...(ctx.settings.workItems.duplicates ? { duplicates: duplicatesOf(card, ctx) } : {}),
    ...(ctx.teamPlans ? { teamPlans: ctx.teamPlans } : {}),
    ...(ctx.fill && fillClearOn(ctx.fill.entries)
      ? { fillClear: fillClearOf(card, ctx.fill) }
      : {}),
    ...(ctx.fieldsOf
      ? { labelOf: (referenceName: string) => labelIn(ctx.fieldsOf?.(card.type), referenceName) }
      : {}),
  };
}

/** The rules whose alert is about one task (its id in `fix.itemId`), not about the item itself. */
const TASK_RULES: ReadonlySet<Alert["rule"]> = new Set([
  "taskBranchNotLinked",
  "taskPullRequestNotLinked",
  "pullRequestTask",
  "notInSprintPlan",
]);

/**
 * `rules.alertOwner` `assignee`: on an item someone else owns, listed for my tasks in it, only the
 * alerts about my tasks. The owner's own card, and an item with no owner, keep every alert.
 */
function ownedAlerts(card: WorkItemCard, alerts: Alert[], ctx: AlertContext): Alert[] {
  if (ctx.settings.alertOwner !== "assignee" || !card.notAssignedToMe || !card.assignee)
    return alerts;
  const mine = new Set(card.rows.filter((r) => r.mine).map((r) => r.id));
  return alerts.filter(
    (a) => TASK_RULES.has(a.rule) && a.fix?.itemId !== undefined && mine.has(a.fix.itemId),
  );
}

/** The alerts of a card: none for an item that is not checked or when no rule is on. */
export function alertsOfCard(card: WorkItemCard, ctx: AlertContext): Alert[] {
  const on = anyWorkItemRuleOn(ctx.settings) || fillClearOn(ctx.fill?.entries);
  if (!isChecked(card, ctx.process) || !on) return [];
  return ownedAlerts(card, findAlerts(alertInputOf(card, ctx), ctx.settings.workItems), ctx);
}
