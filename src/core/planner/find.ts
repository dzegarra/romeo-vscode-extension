// Finding on the Release planner board (042/FR-001, FR-006 to FR-008): what matches, what stays lit around it,
// what has to open to draw it, and the matches in walk order. Levels come from the plan; no type, state or field
// name of a process is known here (constitution I). Pure.
import { matcher, type FindBadge, type FindState } from "../find/query";
import { orderTargets, type FindMatches, type FindTarget } from "../find/walk";
import type { LaneCard, Lane } from "./lanes";
import type { LayoutShow, TeamsLayout } from "./layout";
import type { PlannerItem } from "./items";
import { BADGE_ORDER } from "./risks";

export const itemToken = (id: number): string => `item:${String(id)}`;
export const cardToken = (id: number): string => `feat:${String(id)}`;
export const groupToken = (id: number): string => `epic:${String(id)}`;

/** The rows of the Badges list, in order. */
export const FIND_BADGES: readonly FindBadge[] = [...BADGE_ORDER, "noSprint"];

/** A work item the board holds, of any of its levels, drawn or not. */
export interface FindItem {
  id: number;
  title: string;
  assignee?: { name: string };
  badges: readonly FindBadge[];
}

export interface FindBoard {
  lanes: readonly Lane[];
  /** Every work item read, by id. */
  items: ReadonlyMap<number, FindItem>;
  /** What the layout draws; the planner's own by default. */
  show?: LayoutShow;
}

/** What a search opens, by the layout's keys: cards, groups, lanes to unfold and finished groups (`done|team`). */
export interface FindOpen {
  cards: Set<number>;
  groups: Set<number>;
  lanes: Set<string>;
  done: Set<string>;
}

export type FindResult = FindMatches & { open: FindOpen };

const SHOW: LayoutShow = { done: true, doneFeatures: false, emptyFeatures: false, bugs: true };

const drawsItem = (item: PlannerItem, show: LayoutShow): boolean =>
  (show.done || item.open) && (show.bugs || item.level !== "bug");

/** As the layout's `hasWork`, on a lane's card. */
const drawsCard = (card: LaneCard, show: LayoutShow): boolean =>
  show.emptyFeatures || card.items.some((item) => show.bugs || item.level !== "bug");

/**
 * Undefined: not searching (under 2 characters, no badge, no chain or item). A match needs the text, one of the
 * ticked badges and, with a chain, to be in it. `chain`: the ids of the chain of `state.focus`.
 */
export function findMatches(
  board: FindBoard,
  state: FindState,
  chain?: ReadonlySet<number>,
): FindResult | undefined {
  const text = matcher(state.text);
  const badges = new Set(state.badges);
  const only = state.focus
    ? ((state.focus.chain ? chain : undefined) ?? new Set([state.focus.id]))
    : undefined;
  if (!text && !badges.size && !only) return undefined;
  const show = board.show ?? SHOW;

  // The badges some item of a card has: the card does not match by those (FR-008).
  const inCard = new Map<number, Set<FindBadge>>();
  if (badges.size) {
    for (const lane of board.lanes)
      for (const card of lane.groups.flatMap((g) => g.cards)) {
        const held = inCard.get(card.id) ?? new Set<FindBadge>();
        for (const item of card.items)
          for (const badge of board.items.get(item.id)?.badges ?? []) held.add(badge);
        inCard.set(card.id, held);
      }
  }

  const matches = (id: number, title: string, own: () => readonly FindBadge[]): boolean =>
    (!only || only.has(id)) &&
    (!text || text({ id, title, person: board.items.get(id)?.assignee?.name })) &&
    (!badges.size || own().some((badge) => badges.has(badge)));

  const hits = new Set<string>();
  const lit = new Set<string>();
  const open: FindOpen = { cards: new Set(), groups: new Set(), lanes: new Set(), done: new Set() };
  const drawn = new Set<number>();

  for (const lane of board.lanes) {
    for (const group of lane.groups) {
      const cards = group.cards.filter((card) => drawsCard(card, show));
      if (!cards.length) continue;
      drawn.add(group.id);
      // A group never matches by a badge, and the placeholder group is no work item.
      if (!group.placeholder && !badges.size && matches(group.id, group.title, () => [])) {
        hits.add(groupToken(group.id));
        lit.add(groupToken(group.id));
        open.lanes.add(lane.team);
      }
      for (const card of cards) {
        drawn.add(card.id);
        const items = card.items.filter((item) => drawsItem(item, show));
        const found = items.filter((item) => {
          drawn.add(item.id);
          return matches(item.id, item.title, () => [
            ...(board.items.get(item.id)?.badges ?? []),
            ...(item.from === undefined && !item.wholeRelease ? (["noSprint"] as const) : []),
          ]);
        });
        const own =
          !card.placeholder &&
          matches(card.id, card.title, () =>
            card.badges.filter((badge) => !inCard.get(card.id)?.has(badge)),
          );
        if (!own && !found.length) continue;
        for (const item of found) {
          hits.add(itemToken(item.id));
          lit.add(itemToken(item.id));
        }
        if (own) hits.add(cardToken(card.id));
        lit.add(cardToken(card.id));
        lit.add(groupToken(group.id));
        open.lanes.add(lane.team);
        const finished = card.done && !show.doneFeatures;
        // A finished card is under the lane's finished link, outside its group's box.
        if (finished) open.done.add(`done|${lane.team}`);
        else open.groups.add(group.id);
        if (found.length) open.cards.add(card.id);
      }
    }
  }

  const undrawn = [...board.items.values()].some(
    (item) => !drawn.has(item.id) && matches(item.id, item.title, () => item.badges),
  );
  return { hits, lit, open, undrawn };
}

/**
 * The rows of the Badges list: what some item lights (and the ticked ones, at 0 too), with how many. The text
 * and the chain do not count.
 */
export function badgeCounts(
  board: FindBoard,
  ticked: readonly FindBadge[] = [],
): { badge: FindBadge; count: number }[] {
  return FIND_BADGES.flatMap((badge) => {
    const count = findMatches(board, { text: "", badges: [badge] })?.hits.size ?? 0;
    return count || ticked.includes(badge) ? [{ badge, count }] : [];
  });
}

/** The matches the layout draws, in the order they are walked (FR-002). */
export function findTargets(layout: TeamsLayout, hits: ReadonlySet<string>): FindTarget[] {
  const targets: FindTarget[] = [];
  const add = (token: string, { x, y, w, h }: Omit<FindTarget, "token">): void => {
    if (hits.has(token)) targets.push({ token, x, y, w, h });
  };
  for (const box of layout.groups) add(groupToken(box.group.id), box);
  for (const box of layout.cards) add(cardToken(box.card.id), box);
  for (const [id, rect] of layout.itemRects) add(itemToken(id), rect);
  return orderTargets(targets, layout.lanes);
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
 * The folds with what a search opens: the added layer while it lasts, and what is written into the page's folds
 * when a badge is unticked (FR-007).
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
