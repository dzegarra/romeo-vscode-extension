import type { FilterPanelModel, FilterSet, FilterValueModel } from "../../webview/protocol";
import type { Category } from "../../webview/components/types";
import type { MyWorkList, WorkItemCard } from "../myWork/model";
import { STATE_CATEGORIES, type ProcessModel } from "../process/model";
import { typeInfo } from "../process/processModel";
import { stateInfo } from "../process/stateCategory";
import { factOf, prChipOf } from "../cards/prChip";
import { priorityOf } from "../cards/workItemCard";
import type { PullRequestFact } from "./inputs";
import { comparePriority } from "./sort";

// Search and filters of the Work tab (010 story 4, data-model.md FilterSet). Pure: the host runs
// it, so the Work count and the list agree. Values come from what the list holds, in process
// order, never from names written here (constitution I, FR-020). Task rows inside a card are
// never filtered; a card assigned to someone else goes with the types of my rows in it.

export interface FilterInput {
  list: MyWorkList;
  process: ProcessModel;
  filters: FilterSet;
  search: string;
  /** Lets one item through every filter until the next filter change (Edge Cases). */
  revealId?: number;
  /** Items being worked on: they skip every filter but Type (019 spec, working on). */
  workingOn?: ReadonlySet<number>;
  /**
   * The status id of the card's main pull request, `none` for no pull request, undefined when it
   * is not known (the card then passes the PR filter). Absent: no PR group (facts not read yet).
   */
  prStatusOf?: (card: WorkItemCard) => string | undefined;
  prStatusLabel?: (statusId: string) => string;
  /** `romeo-azdo.cards.priorityField`: the Priority group exists only with it (FR-002). */
  priorityField?: string;
  /**
   * 025: the items with team rule alerts. `alwaysShow` (`rules.alwaysShowAlerts`) lets them through every
   * filter but Type, as a working-on item does; `only` ("Show only these") lists nothing else. Absent: the
   * rules are off.
   */
  alerts?: { ids: ReadonlySet<number>; alwaysShow: boolean; only: boolean };
}

export interface FilterResult {
  /** The ids of the cards that stay. */
  passing: Set<number>;
  /** Cards that match the search but that the filters hide: "N hidden by filters" (story 4.7). */
  hiddenByFilters: number;
  /** Those cards by id, for the hidden count of each sprint group. */
  hiddenIds: Set<number>;
  panel: FilterPanelModel;
  /** 025: the banner's counts, with the rules on and an item to fix (or "Show only these" on); else absent. */
  alertsBanner?: { shown: number; hidden: number };
}

/** The PR status of a card with no pull request, and the priority of an item with no value. */
export const NO_PR = "none";
export const NO_PRIORITY = "none";
/** The State value of every state the process does not list for the item's type (FR-002, II). */
export const STATE_NOT_IN_PROCESS = "~notInProcess";
/** The one Duplicates value: a link type reference name decides it, never a name of a process. */
export const DUPLICATE = "duplicates";

export type FilterGroup = "type" | "state" | "prStatus" | "priority" | "waiting" | "duplicates";

const FILTER_KEYS: Record<FilterGroup, Exclude<keyof FilterSet, never>> = {
  type: "hiddenTypes",
  state: "hiddenStates",
  prStatus: "hiddenPrStatuses",
  priority: "hiddenPriorities",
  waiting: "hiddenWaiting",
  duplicates: "hiddenDuplicates",
};

/** The filter set with one value hidden when shown, shown when hidden (port of `toggledFilter`). */
export function toggledFilter(filters: FilterSet, group: FilterGroup, value: string): FilterSet {
  const key = FILTER_KEYS[group];
  const list = filters[key] as string[];
  const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  return { ...filters, [key]: next };
}

const LEVEL_ORDER = ["portfolio", "requirement", "task", "other"] as const;

/** The order of the chips of the PR group: 018's five states, then "No PR". */
const PR_ORDER = ["draft", "inReview", "ciFailed", "ready", "completed"] as const;
const prOrder = (s: string) => {
  const i = (PR_ORDER as readonly string[]).indexOf(s);
  return i < 0 ? PR_ORDER.length : i;
};
const PR_LABELS: Record<string, string> = {
  draft: "Draft",
  inReview: "In review",
  ciFailed: "CI failed",
  ready: "Ready to merge",
  completed: "Completed",
  [NO_PR]: "No PR",
};
/** Which of a card's pull requests speaks for it: the one that needs the most attention. */
const PR_RANK = ["ciFailed", "inReview", "ready", "draft", "completed"];

/**
 * The status of the card's main pull request (018's chip states), `none` without a linked pull
 * request. A linked one the store has no fact for gives undefined: nothing is claimed (II).
 */
export function cardPrStatus(
  card: Pick<WorkItemCard, "pullRequestRefs">,
  facts: ReadonlyMap<string, PullRequestFact>,
): string | undefined {
  if (!card.pullRequestRefs.length) return NO_PR;
  const chips = card.pullRequestRefs.flatMap((r) => {
    const chip = prChipOf(factOf(facts, r.repoId, r.id));
    return chip ? [chip as string] : [];
  });
  if (!chips.length) return undefined;
  return chips.sort((a, b) => PR_RANK.indexOf(a) - PR_RANK.indexOf(b))[0];
}

const hex = (c: string | undefined) => (c ? (c.startsWith("#") ? c : `#${c}`) : undefined);

/** Lower case, trimmed, without a leading "#" (so "#41" finds 41). */
const normalise = (text: string) => text.trim().toLowerCase().replace(/^#/, "");

export function matchesSearch(card: WorkItemCard, needle: string): boolean {
  if (!needle) return true;
  return (
    String(card.id).includes(needle) ||
    card.title.toLowerCase().includes(needle) ||
    card.branchRefs.some((b) => b.branch.toLowerCase().includes(needle))
  );
}

/** The State value of a card: its state, or one value for every state the process does not list. */
export const stateValueOf = (card: Pick<WorkItemCard, "state" | "category">): string =>
  card.category === "Unknown" ? STATE_NOT_IN_PROCESS : card.state;

/**
 * Waiting: `open` with an open predecessor, `none` when the predecessors were read and none is
 * open, undefined when some could not be read (the item is in neither value, II).
 */
export function waitingValueOf(
  card: Pick<WorkItemCard, "waitingFor" | "waitingUnknown">,
): "open" | "none" | undefined {
  if (card.waitingFor.length) return "open";
  return card.waitingUnknown ? undefined : "none";
}

/** Only a link type's presence decides: this item is a duplicate of another (Duplicate-Reverse). */
export const isDuplicate = (card: Pick<WorkItemCard, "duplicateOf">): boolean =>
  card.duplicateOf !== undefined;

const hasKnownPredecessor = (c: WorkItemCard): boolean =>
  c.waitingFor.length > 0 || (c.deps?.predecessors.length ?? 0) > 0;

export function applyFilters(input: FilterInput): FilterResult {
  const { filters, process } = input;
  const needle = normalise(input.search);
  const cards = input.list.groups.flatMap((g) => [
    ...g.cards.open,
    ...g.cards.closed,
    ...g.other.open,
    ...g.other.closed,
  ]);
  const lower = (list: readonly string[]) => new Set(list.map((v) => v.toLowerCase()));
  const hiddenTypes = lower(filters.hiddenTypes);
  const hiddenStates = lower(filters.hiddenStates);
  const hiddenPr = new Set(filters.hiddenPrStatuses);
  const hiddenPriorities = lower(filters.hiddenPriorities);
  const hiddenWaiting = new Set<string>(filters.hiddenWaiting);
  const hiddenDuplicates = new Set<string>(filters.hiddenDuplicates);
  const prOf = input.prStatusOf;
  const field = input.priorityField?.trim();

  const passing = new Set<number>();
  const hiddenIds = new Set<number>();
  const types = new Map<string, { level: number; name: string; count: number }>();
  const states = new Map<
    string,
    { name: string; category: Category; color?: string; count: number }
  >();
  const prStatuses = new Map<string, number>();
  const priorities = new Map<string, number>();
  const waiting = new Map<string, number>();
  let duplicates = 0;
  let anyPredecessor = false;
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

  const addType = (name: string, level: number) => {
    const key = name.toLowerCase();
    const known = types.get(key);
    types.set(key, {
      level: known ? Math.min(level, known.level) : level,
      name: known && known.level <= level ? known.name : name,
      count: (known?.count ?? 0) + 1,
    });
  };

  for (const c of cards) {
    const typeKey = c.type.toLowerCase();
    addType(c.type, LEVEL_ORDER.indexOf(c.level));
    // A card assigned to someone else is listed for my rows inside it: their types count too, and
    // hiding every one of them hides the card.
    const myRowTypes = c.notAssignedToMe
      ? [...new Set(c.rows.filter((r) => r.mine).map((r) => r.type.toLowerCase()))]
      : [];
    for (const t of myRowTypes)
      addType(c.rows.find((r) => r.type.toLowerCase() === t)!.type, LEVEL_ORDER.indexOf("task"));
    const typeHidden =
      hiddenTypes.has(typeKey) ||
      (myRowTypes.length > 0 && myRowTypes.every((t) => hiddenTypes.has(t)));
    const stateValue = stateValueOf(c);
    const stateKey = stateValue.toLowerCase();
    const knownState = states.get(stateKey);
    const stateColor = knownState?.color ?? hex(stateInfo(process, c.type, c.state)?.color);
    states.set(stateKey, {
      name: knownState?.name ?? stateValue,
      category: knownState?.category ?? c.category,
      ...(stateColor ? { color: stateColor } : {}),
      count: (knownState?.count ?? 0) + 1,
    });
    const pr = prOf?.(c);
    if (pr !== undefined) bump(prStatuses, pr);
    const priority = field ? (priorityOf(c, field) ?? NO_PRIORITY) : undefined;
    if (priority !== undefined) bump(priorities, priority);
    const wait = waitingValueOf(c);
    if (wait) bump(waiting, wait);
    if (hasKnownPredecessor(c)) anyPredecessor = true;
    const dup = isDuplicate(c);
    if (dup) duplicates++;

    if (c.id === input.revealId) {
      passing.add(c.id);
      continue;
    }
    if (!matchesSearch(c, needle)) continue;
    const workingOn = input.workingOn?.has(c.id) ?? false;
    const alerted = input.alerts?.ids.has(c.id) ?? false;
    // "Show only these": nothing but the alerts (and the working-on items that ignore filters).
    if (input.alerts?.only && !alerted && !workingOn) continue;
    const exempt =
      workingOn || (alerted && (input.alerts?.alwaysShow || input.alerts?.only) === true);
    const hidden =
      typeHidden ||
      (!exempt &&
        (hiddenStates.has(stateKey) ||
          (pr !== undefined && hiddenPr.has(pr)) ||
          (priority !== undefined && hiddenPriorities.has(priority.toLowerCase())) ||
          (wait !== undefined && hiddenWaiting.has(wait)) ||
          (dup && hiddenDuplicates.has(DUPLICATE))));
    if (hidden) hiddenIds.add(c.id);
    else passing.add(c.id);
  }

  const typeOrder = (name: string) => {
    const i = process.types.findIndex((t) => t.name.toLowerCase() === name.toLowerCase());
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const typeValues: FilterValueModel[] = [...types.values()]
    .sort((a, b) => a.level - b.level || typeOrder(a.name) - typeOrder(b.name))
    .map(({ name, count }) => {
      const info = typeInfo(process, name);
      const color = hex(info?.color);
      return {
        value: name,
        label: name,
        hidden: hiddenTypes.has(name.toLowerCase()),
        count,
        ...(color ? { color } : {}),
        // As the card's type marker takes it; a type the process gives no icon keeps the swatch.
        ...(info?.icon ? { icon: info.icon } : {}),
      };
    });

  // The workflow's categories in their order, inside one the process's order (types in their
  // order, each type's states in its own); "State not in the process" last.
  const categoryOrder = (c: Category) => {
    const i = (STATE_CATEGORIES as readonly string[]).indexOf(c);
    return i < 0 ? STATE_CATEGORIES.length : i;
  };
  const stateOrder = new Map<string, number>();
  for (const t of process.types)
    for (const s of t.states) {
      const k = s.name.toLowerCase();
      if (!stateOrder.has(k)) stateOrder.set(k, stateOrder.size);
    }
  const stateValues: FilterValueModel[] = [...states.entries()]
    .sort(
      ([ka, a], [kb, b]) =>
        categoryOrder(a.category) - categoryOrder(b.category) ||
        (stateOrder.get(ka) ?? Number.MAX_SAFE_INTEGER) -
          (stateOrder.get(kb) ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name),
    )
    .map(([key, s]) => ({
      value: s.name,
      label: s.name === STATE_NOT_IN_PROCESS ? "State not in the process" : s.name,
      hidden: hiddenStates.has(key),
      count: s.count,
      category: s.category,
      ...(s.color ? { color: s.color } : {}),
      ...(s.name === STATE_NOT_IN_PROCESS ? { notInProcess: true, hollow: true } : {}),
    }));

  const prValues: FilterValueModel[] | undefined = prOf
    ? [...prStatuses.entries()]
        .sort(([a], [b]) => prOrder(a) - prOrder(b))
        .map(([s, count]) => ({
          value: s,
          label: input.prStatusLabel?.(s) ?? PR_LABELS[s] ?? s,
          hidden: hiddenPr.has(s),
          count,
          ...(s === NO_PR ? { hollow: true } : {}),
        }))
    : undefined;

  const priorityValues: FilterValueModel[] = [...priorities.entries()]
    .sort(([a], [b]) =>
      a === NO_PRIORITY || b === NO_PRIORITY
        ? Number(a === NO_PRIORITY) - Number(b === NO_PRIORITY)
        : comparePriority(a, b),
    )
    .map(([v, count]) => ({
      value: v,
      label: v === NO_PRIORITY ? "None" : `P${v}`, // as the card's badge
      hidden: hiddenPriorities.has(v.toLowerCase()),
      count,
      ...(v === NO_PRIORITY ? { hollow: true } : {}),
    }));

  const waitingValues: FilterValueModel[] = anyPredecessor
    ? (["open", "none"] as const).flatMap((v) => {
        const count = waiting.get(v);
        return count
          ? [
              {
                value: v,
                label: v === "open" ? "Predecessors open" : "None open",
                hidden: hiddenWaiting.has(v),
                count,
              },
            ]
          : [];
      })
    : [];

  const duplicateValues: FilterValueModel[] = duplicates
    ? [
        {
          value: DUPLICATE,
          label: "Duplicates",
          hidden: hiddenDuplicates.has(DUPLICATE),
          count: duplicates,
        },
      ]
    : [];

  const hiddenInUse = [
    ...typeValues,
    ...stateValues,
    ...(prValues ?? []),
    ...priorityValues,
    ...waitingValues,
    ...duplicateValues,
  ].filter((v) => v.hidden).length;
  const alertsShown = input.alerts?.ids.size ?? 0;
  const alertsHidden = input.alerts?.only
    ? 0
    : [...hiddenIds].filter((id) => input.alerts?.ids.has(id)).length;
  return {
    passing,
    ...(input.alerts && (alertsShown > 0 || input.alerts.only)
      ? { alertsBanner: { shown: alertsShown, hidden: alertsHidden } }
      : {}),
    hiddenByFilters: hiddenIds.size,
    hiddenIds,
    panel: {
      filters,
      groups: {
        type: typeValues,
        state: stateValues,
        priority: priorityValues,
        waiting: waitingValues,
        duplicates: duplicateValues,
        ...(prValues ? { prStatus: prValues } : {}),
      },
      hiddenInUse,
    },
  };
}

/**
 * The rotating placeholders of the search: examples of what to type, from the user's own list (a
 * card's id, another card's title, a linked branch). Nothing made up: a missing kind is left out.
 */
export function searchHints(list: MyWorkList): string[] {
  const cards = list.groups.flatMap((g) => [...g.cards.open, ...g.other.open, ...g.cards.closed]);
  const first = cards[0];
  if (!first) return [];
  const titled = cards[1] ?? first;
  const branch = cards.flatMap((c) => c.branchRefs)[0]?.branch;
  return [`#${first.id}`, titled.title, ...(branch === undefined ? [] : [branch])];
}
