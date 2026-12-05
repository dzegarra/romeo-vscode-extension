// The team lanes of the release planner: groups (the group level), their cards (the card
// level) and the requirements and bugs in each, with span, tone, progress and badges (FR-004,
// FR-006). Levels come from the backlog configuration, never from a type name. Pure.
import { colourLane, groupTone, NEUTRAL_HUE, type Overrides, type Tone } from "./colours";
import type { Day } from "./dates";
import { nearestAncestor, type PlannerLevels } from "./levels";
import type { BadgeKind, PlannerItem } from "./items";
import { laneSummary, runningPerSprint, sumProgress, type LaneSummary } from "./laneStats";
import { effortLeft, progressOf, type Progress } from "./progress";
import { cardBadges, hasError } from "./risks";
import type { TeamSprint } from "./release";

/** `none`: "No <level>" (the parent is missing or on another level); `implicit`: the lane has no such level. */
export type Placeholder = "none" | "implicit";

export interface LaneCard {
  /** A work item id; a placeholder card has a negative id. */
  id: number;
  title: string;
  type?: string;
  state?: string;
  placeholder?: Placeholder;
  tone: Tone;
  /** Has items and none is open (or, with none, is itself done). */
  done: boolean;
  /** The first to the last day of its items in the lane `[from, to)`; none when not planned (PLANNER-164). */
  from?: Day;
  to?: Day;
  items: PlannerItem[];
  progress: Progress;
  effortLeft: number;
  badges: BadgeKind[];
  error: boolean;
}

export interface LaneGroup {
  /** A work item id; 0 for the placeholder group. */
  id: number;
  title: string;
  type?: string;
  state?: string;
  placeholder?: Placeholder;
  colour: string;
  tone: Tone;
  allDone: boolean;
  from?: Day;
  to?: Day;
  cards: LaneCard[];
  progress: Progress;
  effortLeft: number;
  badges: BadgeKind[];
}

export interface Lane {
  team: string;
  groups: LaneGroup[];
  /** The team's dated sprints in the release, in order. */
  sprints: TeamSprint[];
  summary: LaneSummary;
}

export interface LaneInput {
  team: string;
  /** Every item read, the outside ones too (parents are walked through them). */
  byId: ReadonlyMap<number, PlannerItem>;
  /** The ids the query found, in backlog order. */
  order: readonly number[];
  levels: PlannerLevels;
  sprints: readonly TeamSprint[];
  /** Card ids with at least one requirement or bug in the plan, in any lane. */
  cardsWithItems: ReadonlySet<number>;
  badges: ReadonlyMap<number, readonly BadgeKind[]>;
  epicColours?: Overrides;
}

const TONE_ORDER: readonly Tone[] = ["new", "committed", "done"];

/** PLANNER-22: as ready as the least ready of its open items; done when none is open. */
export function leastAdvancedTone(items: readonly Pick<PlannerItem, "open" | "tone">[]): Tone {
  return items
    .filter((item) => item.open)
    .reduce<Tone>(
      (least, item) =>
        TONE_ORDER.indexOf(item.tone) < TONE_ORDER.indexOf(least) ? item.tone : least,
      "done",
    );
}

const span = (items: readonly { from?: Day; to?: Day }[]): { from?: Day; to?: Day } => {
  const planned = items.filter((i) => i.from !== undefined && i.to !== undefined);
  return planned.length === 0
    ? {}
    : {
        from: Math.min(...planned.map((i) => i.from as Day)),
        to: Math.max(...planned.map((i) => i.to as Day)),
      };
};

/** The card (card level) and group (group level) of a requirement or bug, walking up the parent links. */
export function ancestorsOf(
  item: PlannerItem,
  levels: PlannerLevels,
  byId: ReadonlyMap<number, PlannerItem>,
): { card?: PlannerItem; group?: PlannerItem } {
  const get = (id: number): PlannerItem | undefined => byId.get(id);
  const card = nearestAncestor(item, levels.card, get);
  const group = nearestAncestor(card ?? item, levels.group, get);
  return {
    ...(card ? { card } : {}),
    ...(group ? { group } : {}),
  };
}

function makeCard(
  source: PlannerItem | undefined,
  id: number,
  items: PlannerItem[],
  badges: ReadonlyMap<number, readonly BadgeKind[]>,
  title: string,
  placeholder?: Placeholder,
): LaneCard {
  const requirements = items.filter((i) => i.level === "requirement");
  const open = items.filter((i) => i.open);
  const bars = cardBadges(open.map((i) => badges.get(i.id) ?? []));
  const tone =
    items.length === 0
      ? (source?.tone ?? "done")
      : leastAdvancedTone(requirements.some((i) => i.open) ? requirements : items);
  return {
    id,
    title,
    ...(source ? { type: source.type, state: source.state } : {}),
    ...(placeholder ? { placeholder } : {}),
    tone,
    done: items.length > 0 ? open.length === 0 : source?.tone === "done",
    ...span(items),
    items,
    progress: progressOf(requirements),
    effortLeft: effortLeft(requirements),
    badges: bars,
    error: hasError(bars),
  };
}

/**
 * One lane per planner team: its requirements and bugs (by the team field of the item) under their card and group.
 * A card has a box in every lane where it has items, and in its own team's lane when it has no item anywhere (an
 * Epic with no Feature does not appear). The cards planned come first in a group, then the others, then "No <card
 * level>"; the groups follow the order of their first card, then "No <group level>" at the end of the lane.
 */
export function buildLane(input: LaneInput): Lane {
  const { team, byId, order, levels, badges } = input;
  const rank = new Map(order.map((id, index) => [id, index]));
  const rankOf = (id: number): number => rank.get(id) ?? Number.MAX_SAFE_INTEGER;
  const mine = [...byId.values()]
    .filter(
      (i) => i.team === team && !i.outside && (i.level === "requirement" || i.level === "bug"),
    )
    .sort((a, b) => rankOf(a.id) - rankOf(b.id) || a.id - b.id);

  // card id (0: none) -> items; group id (0: none) of each card
  const itemsOfCard = new Map<number, PlannerItem[]>();
  const groupOfCard = new Map<number, number>();
  const noCardGroups = new Map<number, PlannerItem[]>();
  for (const item of mine) {
    const { card, group } = ancestorsOf(item, levels, byId);
    if (card) {
      itemsOfCard.set(card.id, [...(itemsOfCard.get(card.id) ?? []), item]);
      groupOfCard.set(card.id, group?.id ?? 0);
    } else {
      const key = group?.id ?? 0;
      noCardGroups.set(key, [...(noCardGroups.get(key) ?? []), item]);
    }
  }
  // Own cards with no item anywhere stand in their team's lane.
  for (const card of byId.values()) {
    if (card.level !== "card" || card.outside || card.team !== team) continue;
    if (itemsOfCard.has(card.id) || input.cardsWithItems.has(card.id)) continue;
    itemsOfCard.set(card.id, []);
    groupOfCard.set(card.id, ancestorsOf(card, levels, byId).group?.id ?? 0);
  }

  const cardList = (groupId: number): LaneCard[] => {
    const cards = [...itemsOfCard]
      .filter(([cardId]) => (groupOfCard.get(cardId) ?? 0) === groupId)
      .sort(([a], [b]) => rankOf(a) - rankOf(b) || a - b)
      .map(([cardId, items]) => {
        const source = byId.get(cardId);
        return makeCard(source, cardId, items, badges, source?.title ?? "");
      });
    const planned = cards.filter((c) => c.from !== undefined);
    const rest = cards.filter((c) => c.from === undefined);
    const orphans = noCardGroups.get(groupId);
    const noCard = orphans
      ? [
          makeCard(
            undefined,
            -groupId - 1,
            orphans,
            badges,
            levels.card ? `No ${levels.card.name}` : "",
            levels.card ? "none" : "implicit",
          ),
        ]
      : [];
    return [...planned, ...rest, ...noCard];
  };

  // The groups in the order of their first card (the cards in backlog order), "No <group level>" last.
  const real = [
    ...new Set(
      [...itemsOfCard.keys()]
        .sort((a, b) => rankOf(a) - rankOf(b) || a - b)
        .map((c) => groupOfCard.get(c) ?? 0)
        .concat([...noCardGroups.keys()].sort((a, b) => rankOf(a) - rankOf(b) || a - b)),
    ),
  ].filter((id) => id !== 0);
  const hasNone =
    [...itemsOfCard.keys()].some((c) => (groupOfCard.get(c) ?? 0) === 0) || noCardGroups.has(0);
  const colours = colourLane(real, input.epicColours);
  const groups: LaneGroup[] = [...real, ...(hasNone ? [0] : [])].map((id) => {
    const cards = cardList(id);
    const source = id === 0 ? undefined : byId.get(id);
    const items = cards.flatMap((c) => c.items);
    const placeholder: Placeholder | undefined =
      id === 0 ? (levels.group ? "none" : "implicit") : undefined;
    const allDone = cards.every((c) => c.done);
    const open = cards.filter((c) => !c.done);
    const badgeList = cardBadges(open.map((c) => c.badges));
    return {
      id,
      title: id === 0 ? (levels.group ? `No ${levels.group.name}` : "") : (source?.title ?? ""),
      ...(source ? { type: source.type, state: source.state } : {}),
      ...(placeholder ? { placeholder } : {}),
      colour: id === 0 ? NEUTRAL_HUE : (colours[real.indexOf(id)] ?? NEUTRAL_HUE),
      tone: groupTone({ allDone, features: cards.map((c) => ({ tone: c.tone, done: c.done })) }),
      allDone,
      ...span(items),
      cards,
      progress: sumProgress(cards.map((c) => c.progress)),
      effortLeft: Math.round(cards.reduce((s, c) => s + c.effortLeft, 0) * 10) / 10,
      badges: badgeList,
    };
  });
  const allCards = groups.flatMap((g) => g.cards);
  return {
    team,
    groups,
    sprints: [...input.sprints],
    summary: laneSummary({ items: mine, groups, cards: allCards }),
  };
}

/** The running pills of a lane for the layout: the cards not done per sprint of the team ("No <card level>" counts as one). */
export const laneRunning = (lane: Lane): { from: Day; to: Day; count: number }[] =>
  runningPerSprint(
    lane.groups.flatMap((g) => g.cards.filter((c) => c.placeholder !== "implicit")),
    lane.sprints,
  );
