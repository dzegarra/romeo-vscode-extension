// Finding on the Release planner board (042/FR-001, FR-006, FR-007; 062/FR-003 to FR-013): what matches, what
// stays lit around it, what hides each match, the matches in walk order and the values the filters offer. Levels come
// from the plan; no type, state or field name of a process is known here (constitution I). Pure.
import type { AddedField } from "../find/filterFields";
import {
  isFiltering,
  passesFilters,
  appliedFilters,
  fieldOrder,
  fieldProperty,
  withFieldTypes,
  typeHas,
  type Filterable,
  type PropertyId,
  type TypesWith,
} from "../find/filters";
import { propertyValues, workflowOrder, type PropertyValues } from "../find/filterValues";
import {
  isSearch,
  searchExamples,
  searchFor,
  type Findable,
  type FindBadge,
  type FindState,
} from "../find/query";
import type { FindMatches, FindTarget } from "../find/walk";
import type { Day } from "./dates";
import { DEFAULT_PX_PER_WEEK, NEST_INSET, spanBox, type CardLevel } from "./geometry";
import type { LaneCard, LaneGroup, Lane } from "./lanes";
import { isPlanned, UNPLANNED_DAYS, type LayoutShow, type TeamsLayout } from "./layout";
import { noSprintGrid } from "./noSprint";
import { packRows } from "./packing";
import type { PlannerItem } from "./items";
import { BADGE_ORDER } from "./risks";

export const itemToken = (id: number): string => `item:${String(id)}`;
export const cardToken = (id: number): string => `feat:${String(id)}`;
export const groupToken = (id: number): string => `epic:${String(id)}`;

/** The rows of the Badges list, in order. */
export const FIND_BADGES: readonly FindBadge[] = [...BADGE_ORDER, "noSprint"];

/** A work item the board holds, of any of its levels, drawn or not, with the values the filters look at. */
export interface FindItem extends Filterable {
  id: number;
  title: string;
  badges: readonly FindBadge[];
}

export interface FindBoard {
  lanes: readonly Lane[];
  /** Every work item read, by id. */
  items: ReadonlyMap<number, FindItem>;
  /** The release's days `[start, end)`, which the layout keeps its boxes within. */
  release?: { start: Day; end: Day } | undefined;
  /** What the layout draws; the planner's own by default. */
  show?: LayoutShow;
  /** The process's types with their states, in workflow order: the order of the State values. */
  types?: readonly { name: string; states?: readonly { name: string }[] }[] | undefined;
  /** The types that have Effort, for "None". */
  typesWith?: TypesWith | undefined;
  /** The fields added with More filters…; only a "ready" one filters (062/FR-022). */
  addedFields?: readonly AddedField[] | undefined;
}

/** What a search opens, by the layout's keys: cards, groups, lanes to unfold and finished groups (`done|team`). */
export interface FindOpen {
  cards: Set<number>;
  groups: Set<number>;
  lanes: Set<string>;
  done: Set<string>;
}

/** Where a match is on the board, drawn or not: its lane and the boxes around it. */
export interface FindPlace {
  lane: string;
  group: number;
  /** The card of an item, or the card itself; none for a group. */
  card?: number;
  item?: number;
  /** In a finished card: under the lane's finished link, outside its group's box. */
  done?: true;
}

export type FindResult = FindMatches & {
  /** What hides any of the matches. */
  open: FindOpen;
  /** `open` is applied at once: there is typed text, a chain or an item. With filters alone, only the walk opens. */
  atOnce: boolean;
  /** Each match once, in walk order, which no fold changes. */
  places: ReadonlyMap<string, FindPlace>;
};

const SHOW: LayoutShow = { done: true, doneFeatures: false, emptyFeatures: false, bugs: true };

const drawsItem = (item: PlannerItem, show: LayoutShow): boolean =>
  (show.done || item.open) && (show.bugs || item.level !== "bug");

/** As the layout's `hasWork`, on a lane's card. */
const drawsCard = (card: LaneCard, show: LayoutShow): boolean =>
  show.emptyFeatures || card.items.some((item) => show.bugs || item.level !== "bug");

const noOpen = (): FindOpen => ({
  cards: new Set(),
  groups: new Set(),
  lanes: new Set(),
  done: new Set(),
});

function addOpen(open: FindOpen, { lane, group, card, item, done }: FindPlace): void {
  open.lanes.add(lane);
  if (card === undefined) return;
  if (done) open.done.add(`done|${lane}`);
  else open.groups.add(group);
  if (item !== undefined) open.cards.add(card);
}

/** What hides one match. */
export function opensOf(place: FindPlace): FindOpen {
  const open = noOpen();
  addOpen(open, place);
  return open;
}

interface Entry {
  token: string;
  place: FindPlace;
  value: FindItem;
}

const ENTRIES = new WeakMap<FindBoard, readonly Entry[]>();

/** Worked out once per board, which never changes: every search and value list goes over the same. */
function boardEntries(board: FindBoard): readonly Entry[] {
  let entries = ENTRIES.get(board);
  if (!entries) ENTRIES.set(board, (entries = entriesOf(board)));
  return entries;
}

/** A card's days `[from, to)` as the layout takes them: its own, else its group's span (PLANNER-164). */
function daysOf(
  card: LaneCard,
  group: LaneGroup,
  clamp: (day: Day) => Day,
  start: Day,
): { card: LaneCard; group: LaneGroup; from: Day; to: Day; h: number } {
  const from = clamp((isPlanned(card) ? card.from : group.from) ?? start);
  const to = isPlanned(card) ? card.to! : Math.max(group.to ?? from, from + UNPLANNED_DAYS);
  return { card, group, from, to: clamp(Math.max(from, to)), h: 0 };
}

/** The cards from the top down, in the layout's packed rows. */
const downwards = <T extends Parameters<typeof packRows>[0][number]>(cards: T[]): T[] =>
  packRows(cards).flatMap((row) => row.items);

/**
 * The work items the board draws, unfolded or not, in walk order (042/FR-002): by lane, and in it from the left, then
 * down. Both come from the plan with the layout's own rules at its default zoom, never from the boxes on screen, so
 * that a fold moves nothing. A card with items of two teams is listed in each lane.
 */
function entriesOf(board: FindBoard): Entry[] {
  const show = board.show ?? SHOW;
  const start = board.release?.start ?? 0;
  const end = board.release?.end ?? Infinity;
  const clamp = (day: Day): Day => Math.max(start, Math.min(end, day));
  const boxOf = (from: Day, to: Day, level: CardLevel = "feature"): { x: number; w: number } =>
    spanBox(from, to, start, DEFAULT_PX_PER_WEEK, level);

  // A card matches by a badge only when none of its items, in any lane, has it (062/FR-013).
  const inItems = new Map<number, Set<FindBadge>>();
  const onCard = new Map<number, Set<FindBadge>>();
  for (const lane of board.lanes)
    for (const card of lane.groups.flatMap((g) => g.cards)) {
      const held = inItems.get(card.id) ?? new Set<FindBadge>();
      for (const item of card.items)
        for (const badge of board.items.get(item.id)?.badges ?? []) held.add(badge);
      inItems.set(card.id, held);
      onCard.set(card.id, new Set([...(onCard.get(card.id) ?? []), ...card.badges]));
    }

  const entries: Entry[] = [];
  for (const lane of board.lanes) {
    // Filled from the top down, then sorted by x: at one x the upper stays first.
    const inLane: (Entry & { x: number })[] = [];
    const add = (
      x: number,
      token: string,
      place: FindPlace,
      id: number,
      title: string,
      badges: readonly FindBadge[],
    ): void => {
      const value = { ...(board.items.get(id) ?? { type: "" }), id, title, badges };
      inLane.push({ x, token, place, value });
    };
    const addCard = ({ card, group, from, to }: ReturnType<typeof daysOf>, done?: true): void => {
      const at: FindPlace = {
        lane: lane.team,
        group: group.id,
        card: card.id,
        ...(done ? { done } : {}),
      };
      if (!card.placeholder) {
        const inside = inItems.get(card.id);
        const own = [...(onCard.get(card.id) ?? [])].filter((badge) => !inside?.has(badge));
        add(boxOf(from, to).x, cardToken(card.id), at, card.id, card.title, own);
      }
      const addItem = (x: number, item: PlannerItem): void =>
        add(x, itemToken(item.id), { ...at, item: item.id }, item.id, item.title, [
          ...(board.items.get(item.id)?.badges ?? []),
          ...(item.from === undefined && !item.wholeRelease ? (["noSprint"] as const) : []),
        ]);
      const items = card.items.filter((item) => drawsItem(item, show));
      // The card's box holds its items' days too; the ones with none are on its "No sprint" line, under the others.
      let [left, right] = [from, to];
      const unplanned: PlannerItem[] = [];
      for (const item of items) {
        if (item.from === undefined || item.to === undefined) unplanned.push(item);
        else {
          left = Math.min(left, clamp(item.from));
          right = Math.max(right, clamp(item.to));
          addItem(boxOf(item.from, item.to, "item").x, item);
        }
      }
      const box = boxOf(left, right);
      const { cells } = noSprintGrid(box.w - 2 * NEST_INSET, unplanned.length);
      unplanned.forEach((item, i) => addItem(box.x + NEST_INSET + cells[i]!.x, item));
    };

    const finished: ReturnType<typeof daysOf>[] = [];
    for (const group of lane.groups) {
      const cards = group.cards
        .filter((card) => drawsCard(card, show))
        .map((card) => daysOf(card, group, clamp, start));
      const boxed = cards.filter(({ card }) => show.doneFeatures || !card.done);
      finished.push(...cards.filter((placed) => !boxed.includes(placed)));
      // A group of finished cards alone has no box of its own.
      if (!boxed.length) continue;
      if (!group.placeholder) {
        const from = Math.min(clamp(group.from ?? start), ...boxed.map((placed) => placed.from));
        const x = boxOf(from, from, "epic").x;
        const at = { lane: lane.team, group: group.id };
        add(x, groupToken(group.id), at, group.id, group.title, []);
      }
      // The cards not planned are on the last rows of their group.
      for (const planned of [true, false])
        for (const placed of downwards(boxed.filter(({ card }) => isPlanned(card) === planned)))
          addCard(placed);
    }
    for (const placed of downwards(finished)) addCard(placed, true);
    entries.push(...inLane.sort((a, b) => a.x - b.x));
  }
  return entries;
}

const findable = ({ id, title, assignee }: FindItem): Findable => ({
  ids: [id],
  texts: [title, assignee?.name],
});

/**
 * Undefined: not searching (under 2 characters, no filter, no chain or item). A match needs the text, to pass the
 * filters and, with a chain, to be in it. `chain`: the ids of the chain of `state.focus`.
 */
export function findMatches(
  board: FindBoard,
  state: FindState,
  chain?: ReadonlySet<number>,
): FindResult | undefined {
  // An Epic or Feature drawn may not be among the items read.
  const entries =
    isSearch(state.text) || state.filters.length || state.focus ? boardEntries(board) : [];
  const text = searchFor(
    state.text,
    [...board.items.values(), ...entries.map((entry) => entry.value)].map(findable),
  );
  const filters = appliedFilters(state.filters, board.addedFields);
  const filtering = filters.some(isFiltering);
  const typesWith = withFieldTypes(board.typesWith, board.addedFields);
  const only = state.focus
    ? ((state.focus.chain ? chain : undefined) ?? new Set([state.focus.id]))
    : undefined;
  if (!text && !filtering && !only) return undefined;

  const matches = (value: FindItem): boolean =>
    (!only || only.has(value.id)) &&
    (!text || text.matches(findable(value))) &&
    (!filtering || passesFilters(value, filters, typesWith));

  const hits = new Set<string>();
  const lit = new Set<string>();
  const open = noOpen();
  const places = new Map<string, FindPlace>();
  const drawn = new Set<number>();

  for (const { token, place, value } of entries) {
    drawn.add(value.id);
    if (!matches(value)) continue;
    hits.add(token);
    lit.add(token);
    lit.add(groupToken(place.group));
    if (place.card !== undefined) lit.add(cardToken(place.card));
    if (!places.has(token)) places.set(token, place);
    addOpen(open, place);
  }

  const undrawn = [...board.items.values()].some((item) => !drawn.has(item.id) && matches(item));
  const similar = text?.similar ?? false;
  return {
    hits,
    lit,
    open,
    atOnce: text !== undefined || only !== undefined,
    places,
    undrawn,
    similar,
  };
}

/** Examples for the filter bar, from what the board draws. */
export const findExamples = (board: FindBoard): string[] =>
  searchExamples(
    boardEntries(board).map(({ value: { id, title, assignee } }) => ({
      id,
      title,
      person: assignee?.name,
    })),
  );

/** The types of the entries by level from the top (groups, cards, then their items), by name within a level. */
function typesByLevel(entries: readonly Entry[]): string[] {
  const levelOf = ({ card, item }: FindPlace): number =>
    item !== undefined ? 2 : card !== undefined ? 1 : 0;
  const found = new Map<string, number>();
  for (const { place, value } of entries)
    found.set(value.type, Math.min(found.get(value.type) ?? Infinity, levelOf(place)));
  return [...found.keys()].sort((a, b) => found.get(a)! - found.get(b)! || a.localeCompare(b));
}

/**
 * The properties some item of the board can have, in the order of 062/FR-002: none without an item. The plan reads
 * the effort of the lowest level only: until the types that have it are read, any item there may. A filtered property
 * stays listed, so it can be removed.
 */
export function findProperties(
  board: FindBoard,
  filtered: readonly PropertyId[] = [],
): PropertyId[] {
  const entries = boardEntries(board);
  if (!entries.length) return [];
  const effortTypes = board.typesWith;
  const can: Partial<Record<PropertyId, boolean>> = {
    state: entries.some(({ value }) => value.state !== undefined),
    effort: entries.some(
      ({ place, value }) =>
        value.effort !== undefined ||
        (place.item !== undefined && (!effortTypes || typeHas(value, "effort", effortTypes))),
    ),
  };
  return [
    ...(["type", "state", "tags", "badges", "assignee", "effort"] as const).filter(
      (property) => can[property] !== false || filtered.includes(property),
    ),
    ...(board.addedFields ?? []).map((f) => fieldProperty(f.ref)),
  ];
}

/**
 * The values of one property, each with how many work items of the board have it, whatever is filtered or typed
 * (062/FR-004, FR-005). The ticked ones are listed at 0 too.
 */
export function findValues(
  board: FindBoard,
  property: PropertyId,
  ticked: readonly string[] = [],
): PropertyValues {
  const entries = boardEntries(board);
  // A card of two lanes is one work item.
  const values = new Map(entries.map(({ token, value }) => [token, value]));
  let order: readonly string[] | undefined;
  if (property === "type") order = typesByLevel(entries);
  if (property === "state")
    order = workflowOrder(
      typesByLevel(entries).map(
        (type) => board.types?.find((t) => t.name === type)?.states?.map((s) => s.name) ?? [],
      ),
    );
  if (property === "badges") order = FIND_BADGES;
  order ??= fieldOrder(board.addedFields, property);
  return propertyValues(values.values(), property, {
    order,
    ...(property === "badges" ? { labels: new Map([["noSprint", "No sprint"]]) } : {}),
    ticked,
    typesWith: withFieldTypes(board.typesWith, board.addedFields),
  });
}

/**
 * The matches in walk order, each on its box. One not drawn (folded away) is on the nearest drawn box around it and
 * marked `hidden`: its card, its group or the lane's finished link, else its lane.
 */
export function findTargets(
  layout: TeamsLayout,
  places: ReadonlyMap<string, FindPlace>,
): FindTarget[] {
  const groups = new Map(layout.groups.map((box) => [box.key, box]));
  const lanes = new Map(layout.lanes.map((box) => [box.key, { ...box, x: 0, w: 0 }]));
  const feet = new Map(layout.foot.map((box) => [box.team, box]));
  const targets: FindTarget[] = [];
  for (const [token, { lane, group, card, item, done }] of places) {
    const cardBox =
      card === undefined ? undefined : layout.cardRects.get(`${String(card)}|${lane}`);
    const outer = done ? feet.get(lane) : groups.get(`${String(group)}|${lane}`);
    const own =
      item !== undefined ? layout.itemRects.get(item) : card !== undefined ? cardBox : outer;
    const rect = own ?? cardBox ?? outer ?? lanes.get(lane);
    if (!rect) continue;
    const { x, y, w, h } = rect;
    targets.push({ token, x, y, w, h, ...(own ? {} : { hidden: true as const }) });
  }
  return targets;
}

/** The folds of the page, as the layout takes them. */
export interface FindFolds {
  open: ReadonlySet<number>;
  groupsOpen: ReadonlySet<number>;
  unfolded: ReadonlySet<string>;
  foldedLanes: ReadonlySet<string>;
}

/** `set` with `more` added; `set` itself when there is nothing new. */
function added<T>(set: ReadonlySet<T>, more: ReadonlySet<T>): ReadonlySet<T> {
  return [...more].every((value) => set.has(value)) ? set : new Set([...set, ...more]);
}

/**
 * The folds with what a search opens: the added layer while it lasts (042/FR-007, 062/FR-012).
 */
export function mergeFolds(folds: FindFolds, open: FindOpen): FindFolds {
  const lanes = [...folds.foldedLanes].filter((lane) => !open.lanes.has(lane));
  return {
    open: added(folds.open, open.cards),
    groupsOpen: added(folds.groupsOpen, open.groups),
    unfolded: added(folds.unfolded, open.done),
    foldedLanes: lanes.length === folds.foldedLanes.size ? folds.foldedLanes : new Set(lanes),
  };
}

/** The Epics and Features a search opened, which stay open after it: written into the page's folds at once. */
export const keepParents = (
  folds: Pick<FindFolds, "open" | "groupsOpen">,
  open: Pick<FindOpen, "cards" | "groups">,
): Pick<FindFolds, "open" | "groupsOpen"> => ({
  open: added(folds.open, open.cards),
  groupsOpen: added(folds.groupsOpen, open.groups),
});
