import type { FilterPanelModel, FilterSet, FilterValueModel } from "../../webview/protocol";
import { SECTION_LABELS, SECTION_ORDER } from "../myWork/sectionOrder";
import type { MyWorkList, WorkItemCard } from "../myWork/model";
import type { Classified, ProcessModel } from "../process/model";
import { typeInfo } from "../process/processModel";

// Search and filters of the Work tab (010 story 4, data-model.md FilterSet). Pure: the host runs
// it, so the Work count and the list agree. Values come from what the list holds, in process
// order, never from names written here (constitution I, FR-020). Task rows inside a card are
// never filtered.

export interface FilterInput {
  list: MyWorkList;
  process: ProcessModel;
  filters: FilterSet;
  search: string;
  /** Lets one item through every filter until the next filter change (Edge Cases). */
  revealId?: number;
  /** Items being worked on: they skip the category and PR filters (story 4.5). */
  workingOn?: ReadonlySet<number>;
  /** The status id of the card's main pull request (008); absent: no PR group yet. */
  prStatusOf?: (card: WorkItemCard) => string;
  prStatusLabel?: (statusId: string) => string;
}

export interface FilterResult {
  /** The ids of the cards that stay. */
  passing: Set<number>;
  /** Cards that match the search but that the filters hide: "N hidden by filters" (story 4.7). */
  hiddenByFilters: number;
  panel: FilterPanelModel;
}

/** The PR status of a card with no pull request. */
export const NO_PR = "none";

const CATEGORY_ORDER: readonly Classified[] = [...SECTION_ORDER, "Completed", "Removed"];
const CATEGORY_LABELS: Record<Classified, string> = {
  ...SECTION_LABELS,
  Completed: "Completed",
  Removed: "Removed",
};
const LEVEL_ORDER = ["portfolio", "requirement", "task", "other"] as const;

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

export function applyFilters(input: FilterInput): FilterResult {
  const { filters, process } = input;
  const needle = normalise(input.search);
  const cards = input.list.groups.flatMap((g) => [
    ...g.cards.open,
    ...g.cards.closed,
    ...g.other.open,
    ...g.other.closed,
  ]);
  const hiddenTypes = new Set(filters.hiddenTypes.map((t) => t.toLowerCase()));
  const hiddenCategories = new Set<string>(filters.hiddenCategories);
  const hiddenPr = new Set(filters.hiddenPrStatuses);
  const prOf = input.prStatusOf;

  const passing = new Set<number>();
  let hiddenByFilters = 0;
  const types = new Map<string, { level: number; name: string }>();
  const categories = new Set<Classified>();
  const prStatuses = new Set<string>();

  for (const c of cards) {
    const level = LEVEL_ORDER.indexOf(c.level);
    const known = types.get(c.type.toLowerCase());
    if (!known || level < known.level) types.set(c.type.toLowerCase(), { level, name: c.type });
    categories.add(c.category);
    const pr = prOf ? prOf(c) : NO_PR;
    if (prOf) prStatuses.add(pr);

    if (c.id === input.revealId) {
      passing.add(c.id);
      continue;
    }
    if (!matchesSearch(c, needle)) continue;
    const exempt = input.workingOn?.has(c.id) ?? false;
    const hidden =
      hiddenTypes.has(c.type.toLowerCase()) ||
      (!exempt && (hiddenCategories.has(c.category) || hiddenPr.has(pr)));
    if (hidden) hiddenByFilters++;
    else passing.add(c.id);
  }

  const typeOrder = (name: string) => {
    const i = process.types.findIndex((t) => t.name.toLowerCase() === name.toLowerCase());
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const typeValues: FilterValueModel[] = [...types.values()]
    .sort((a, b) => a.level - b.level || typeOrder(a.name) - typeOrder(b.name))
    .map(({ name }) => {
      const color = hex(typeInfo(process, name)?.color);
      return {
        value: name,
        label: name,
        hidden: hiddenTypes.has(name.toLowerCase()),
        ...(color ? { color } : {}),
      };
    });
  const categoryValues: FilterValueModel[] = CATEGORY_ORDER.filter((c) => categories.has(c)).map(
    (c) => ({ value: c, label: CATEGORY_LABELS[c], hidden: hiddenCategories.has(c) }),
  );
  // "No PR" last; 008's statuses in the order they first appear until 008 gives an order.
  const prValues: FilterValueModel[] | undefined = prOf
    ? [...prStatuses]
        .sort((a, b) => Number(a === NO_PR) - Number(b === NO_PR))
        .map((s) => ({
          value: s,
          label: s === NO_PR ? "No PR" : (input.prStatusLabel?.(s) ?? s),
          hidden: hiddenPr.has(s),
        }))
    : undefined;

  const hiddenInUse = [...typeValues, ...categoryValues, ...(prValues ?? [])].filter(
    (v) => v.hidden,
  ).length;
  return {
    passing,
    hiddenByFilters,
    panel: {
      filters,
      groups: {
        type: typeValues,
        category: categoryValues,
        state: [], // 019 T009
        priority: [],
        waiting: [],
        duplicates: [],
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
