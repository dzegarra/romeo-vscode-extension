/** The Teams layout of the Release planner: where each lane, Epic card, Feature card, open Feature box and PBI is, by days. Pure */
import { NEST_INSET, spanBox, DEFAULT_PX_PER_WEEK, type Day } from "./geometry";
import { noSprintGrid, type NoSprintCell } from "./noSprint";
import { overlaps, packRows } from "./packing";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Heights, in pixels */
export const SIZES = {
  /** The card of an Epic by density: one line, or two with its meta (PLANNER-53) */
  epic: 28,
  epicComfortable: 48,
  /** Height of a Feature card by density */
  compact: 24,
  comfortable: 48,
  /** Gap between Epic rows and between Feature rows, room for arrows: 8 px Compact, 16 px Comfortable (PLANNER-50) */
  cardGap: 8,
  cardGapComfortable: 16,
  /** Room under the header of a box and at its bottom (PLANNER-51) */
  pad: 8,
  /** Gap between PBI rows */
  rowGap: 16,
  item: 48,
  noSprint: 22,
  /** The first row of a lane, under which its cards start: a row of the board, 28 px */
  laneHead: 28,
  lanePad: 12,
  /** Between lanes: the groove that `SectionHeader` draws under each one, 4 px */
  laneGap: 4,
  laneMin: 148,
  /** A folded lane: a row of the board, its pills centred in it */
  laneFolded: 28,
  foot: 22,
} as const;

/** A card with no days of its own is drawn over its group's span, at least this wide (PLANNER-164) */
export const UNPLANNED_DAYS = 21;
/** The width of the done foot link, in days of the default zoom */
const FOOT_DAYS = 28;

export type Density = "compact" | "comfortable";

export interface LayoutShow {
  /** Done PBIs and Bugs */
  done: boolean;
  doneFeatures: boolean;
  emptyFeatures: boolean;
  bugs: boolean;
}

/** A PBI or Bug of a card: its sprint's days `[from, to)`, none when it has no sprint */
export interface LayoutItem {
  id: number;
  from?: Day;
  to?: Day;
  /** Not done */
  open: boolean;
  bug?: boolean;
  /** Only keeps the place an item would leave: it takes its row, but is not drawn, clicked or counted */
  held?: boolean;
}

/** A Feature (the group level of the board's cards): its own days are its items' range, none when not planned */
export interface LayoutCard {
  id: number;
  from?: Day;
  to?: Day;
  done: boolean;
  items: readonly LayoutItem[];
}

export interface LayoutGroup {
  id: number;
  from?: Day;
  to?: Day;
  cards: readonly LayoutCard[];
}

export interface LayoutLane {
  team: string;
  groups: readonly LayoutGroup[];
  /** What a folded lane writes: the cards running in each span */
  running: readonly { from: Day; to: Day; count: number }[];
  /** The lane is at least this tall (px): its label needs the room (the page measures it) */
  minH?: number;
}

export interface TeamsLayoutInput {
  lanes: readonly LayoutLane[];
  /** The release's days `[releaseStart, releaseEnd)`: nothing is placed outside it */
  releaseStart: Day;
  releaseEnd: Day;
  pxPerWeek: number;
  /** Ids of the open cards, the keys `done|<team>` of the unfolded foots, ids of the open groups, folded lane names */
  open: ReadonlySet<number>;
  unfolded: ReadonlySet<string>;
  groupsOpen: ReadonlySet<number>;
  foldedLanes: ReadonlySet<string>;
  density: Density;
  show: LayoutShow;
}

export interface LaneBox {
  key: string;
  name: string;
  y: number;
  h: number;
  folded: boolean;
}

export interface GroupBox extends Rect {
  key: string;
  group: LayoutGroup;
  lane: string;
  open: boolean;
  shown: number;
  from: Day;
  to: Day;
}

export interface GroupRegionBox extends Rect {
  key: string;
  groupKey: string;
  from: Day;
  to: Day;
}

export interface CardBox extends Rect {
  /** `cardId|team`: a card with items of two teams has a box in each lane */
  key: string;
  card: LayoutCard;
  lane: string;
  group: LayoutGroup;
  open: boolean;
  from: Day;
  to: Day;
  /** Not planned: no days of its own, drawn over its group's span on the last rows of the group (PLANNER-164) */
  unplanned: boolean;
}

export interface ItemBox extends Rect {
  item: LayoutItem;
  cardKey: string;
  lane: string;
}

export interface RegionBox extends Rect {
  cardKey: string;
  from: Day;
  to: Day;
  hidden: number;
  shown: number;
}

export interface NoSprintBox extends Rect {
  cardKey: string;
  lane: string;
  items: LayoutItem[];
  cells: NoSprintCell[];
  labelRow: boolean;
  hidden: number;
  from: Day;
  to: Day;
}

export interface FootBox extends Rect {
  team: string;
  links: { kind: "done"; count: number; unfolded: boolean; key: string }[];
}

export interface PillBox extends Rect {
  lane: string;
  from: Day;
  to: Day;
  count: number;
}

export interface ItemRect extends Rect {
  lane: string;
  cardId?: number;
}

export interface TeamsLayout {
  lanes: LaneBox[];
  groups: GroupBox[];
  groupRegions: GroupRegionBox[];
  cards: CardBox[];
  items: ItemBox[];
  regions: RegionBox[];
  noSprint: NoSprintBox[];
  foot: FootBox[];
  pills: PillBox[];
  /** Height of everything below the axis */
  height: number;
  cardRects: ReadonlyMap<string, Rect>;
  itemRects: ReadonlyMap<number, ItemRect>;
  /** The places kept for the items that would move (043/FR-013); not in `items` nor `itemRects` */
  held: ReadonlyMap<number, ItemRect>;
  /** The first box of each card (a roll-up arrow ends there) */
  boxOfCard: ReadonlyMap<number, CardBox>;
  /** The group card above each card */
  groupOfCard: ReadonlyMap<number, GroupBox>;
}

/** A card with no items shows only with "cards with no items"; its Bugs are enough while the Bugs option is on (PLANNER-55) */
export const hasWork = (card: LayoutCard, show: LayoutShow): boolean =>
  show.emptyFeatures ||
  card.items.some((item) => !item.bug) ||
  (show.bugs && card.items.some((item) => item.bug));

/** A card is planned when it has days of its own */
export const isPlanned = (card: { from?: Day; to?: Day }): boolean =>
  card.from !== undefined && card.to !== undefined;

/** A card ready to be packed: its days and height, and what an open one holds */
interface Placed {
  card: LayoutCard;
  group?: LayoutGroup;
  from: Day;
  to: Day;
  h: number;
  open: boolean;
  /** Each planned item with its row inside the box */
  planned: { item: LayoutItem; row: number }[];
  unplanned: LayoutItem[];
  hidden: number;
  rows: number;
  grid?: ReturnType<typeof noSprintGrid>;
}

/** Puts `entry` after the nearest of those before it in `order` that is in `list`, else first */
function insertAsIn<T extends { id: number }>(list: T[], order: readonly T[], entry: T): void {
  const before = order.slice(
    0,
    order.findIndex((other) => other.id === entry.id),
  );
  let at = -1;
  for (let i = before.length - 1; i >= 0 && at < 0; i -= 1) {
    at = list.findIndex((other) => other.id === before[i]?.id);
  }
  list.splice(at + 1, 0, entry);
}

/** Where each item of the lanes is: its lane, card and days */
function placesOf(lanes: readonly LayoutLane[]): Map<number, string> {
  const places = new Map<number, string>();
  for (const lane of lanes) {
    for (const card of lane.groups.flatMap((group) => group.cards)) {
      for (const item of card.items) {
        places.set(
          item.id,
          `${lane.team}|${String(card.id)}|${String(item.from)}|${String(item.to)}`,
        );
      }
    }
  }
  return places;
}

/**
 * The lanes of a plan as it would be (`after`), keeping the place each of the `ids` that would move has in the plan as
 * it is (`before`): a held item in the same card and lane, with the same days and order, and the moved item last in its
 * new card, so the other items of both keep their rows. A card or group that `after` no longer draws comes back to hold it
 * (043/FR-013)
 */
export function holdPlaces(
  after: readonly LayoutLane[],
  before: readonly LayoutLane[],
  ids: readonly number[],
): LayoutLane[] {
  const was = placesOf(before);
  const will = placesOf(after);
  const moved = new Set(ids.filter((id) => was.has(id) && was.get(id) !== will.get(id)));
  return after.map((lane) => {
    const groups = lane.groups.map((group) => ({
      ...group,
      cards: group.cards.map((card) => ({
        ...card,
        items: [
          ...card.items.filter((item) => !moved.has(item.id)),
          ...card.items.filter((item) => moved.has(item.id)),
        ],
      })),
    }));
    const old = before.find((other) => other.team === lane.team)?.groups ?? [];
    for (const oldGroup of old) {
      for (const oldCard of oldGroup.cards) {
        const leaving = oldCard.items.filter((item) => moved.has(item.id));
        if (!leaving.length) {
          continue;
        }
        let group = groups.find((other) => other.id === oldGroup.id);
        if (!group) {
          group = { ...oldGroup, cards: [] };
          insertAsIn(groups, old, group);
        }
        group.from ??= oldGroup.from;
        group.to ??= oldGroup.to;
        const index = group.cards.findIndex((other) => other.id === oldCard.id);
        const current = group.cards[index];
        // It was not done while it held them, so it is not put away with the done cards
        const card = {
          ...(current ?? oldCard),
          done: oldCard.done && (current?.done ?? true),
          items: current ? [...current.items] : [],
        };
        const stayed = card.items.filter((item) => !moved.has(item.id));
        for (const item of leaving) {
          insertAsIn(stayed, oldCard.items, { ...item, held: true });
        }
        card.items = [...stayed, ...card.items.filter((item) => moved.has(item.id))];
        if (current && isPlanned(current)) {
          group.cards[index] = card;
        } else {
          // Without its days it would go with the cards not planned, away from where it is now
          if (current) {
            group.cards.splice(index, 1);
          }
          card.from = oldCard.from;
          card.to = oldCard.to;
          insertAsIn(group.cards, oldGroup.cards, card);
        }
      }
    }
    return { ...lane, groups };
  });
}

/**
 * The rows of every lane, top to bottom. A lane is a team: its label, then its groups (Epics). A group is a card over its
 * days; folded it is only that, unfolded it is the header of a box and its cards sit in packed rows inside (PLANNER-49).
 * An open card is a box with its items inside, stacked where their sprints overlap (PLANNER-51); the cards not planned
 * are on the last rows of their group (PLANNER-164). At the end of the lane, a folded link leads to the done cards. A
 * folded lane is one line with the cards running per span. Everything is placed in pixels from the top of the area under the axis
 */
export function layoutTeams(input: TeamsLayoutInput): TeamsLayout {
  const {
    releaseStart,
    releaseEnd,
    pxPerWeek,
    open,
    unfolded,
    groupsOpen,
    foldedLanes,
    density,
    show,
  } = input;
  const barH = SIZES[density];
  const groupH = density === "comfortable" ? SIZES.epicComfortable : SIZES.epic;
  const gap = density === "comfortable" ? SIZES.cardGapComfortable : SIZES.cardGap;
  const clampDay = (day: Day): Day => Math.max(releaseStart, Math.min(releaseEnd, day));
  const layout: TeamsLayout = {
    lanes: [],
    groups: [],
    groupRegions: [],
    cards: [],
    items: [],
    regions: [],
    noSprint: [],
    foot: [],
    pills: [],
    height: 0,
    cardRects: new Map(),
    itemRects: new Map(),
    held: new Map(),
    boxOfCard: new Map(),
    groupOfCard: new Map(),
  };
  const cardRects = layout.cardRects as Map<string, Rect>;
  const itemRects = layout.itemRects as Map<number, ItemRect>;
  const held = layout.held as Map<number, ItemRect>;
  const boxOfCard = layout.boxOfCard as Map<number, CardBox>;
  const groupOfCard = layout.groupOfCard as Map<number, GroupBox>;
  let y = 0;

  /** The days of a card not planned: its group's span, at least three weeks (PLANNER-164) */
  const spanOf = (
    card: LayoutCard,
    group: LayoutGroup | undefined,
  ): { from: Day; to: Day } | undefined => {
    if (isPlanned(card) || !group) {
      return undefined;
    }
    const from = clampDay(group.from ?? releaseStart);
    return { from, to: clampDay(Math.max(group.to ?? from, from + UNPLANNED_DAYS)) };
  };

  const place = (
    card: LayoutCard,
    group: LayoutGroup | undefined,
    span?: { from: Day; to: Day },
  ): Placed => {
    const own = isPlanned(card)
      ? { from: card.from ?? releaseStart, to: card.to ?? releaseStart }
      : span;
    const from = clampDay(own?.from ?? releaseStart);
    const to = clampDay(Math.max(from, own?.to ?? from + UNPLANNED_DAYS));
    const base = { card, group, from, to, planned: [], unplanned: [], hidden: 0, rows: 0 };
    if (!open.has(card.id)) {
      return { ...base, h: barH, open: false };
    }
    const planned: Placed["planned"] = [];
    const unplanned: LayoutItem[] = [];
    let hidden = 0;
    const placedSpans: { from: Day; to: Day; row: number }[] = [];
    for (const item of card.items) {
      if ((!show.done && !item.open) || (!show.bugs && item.bug)) {
        hidden += 1;
      } else if (item.from === undefined || item.to === undefined) {
        unplanned.push(item);
      } else {
        // Items whose sprints share a day stack; the others share the row (PLANNER-51)
        const span = { from: clampDay(item.from), to: clampDay(item.to) };
        let row = 0;
        while (placedSpans.some((other) => other.row === row && overlaps(span, other))) {
          row += 1;
        }
        placedSpans.push({ ...span, row });
        planned.push({ item, row });
      }
    }
    const rows = planned.reduce((most, entry) => Math.max(most, entry.row + 1), 0);
    const spans = placedSpans.length ? placedSpans : [{ from, to }];
    const boxFrom = Math.min(from, ...spans.map((s) => s.from));
    const boxTo = Math.max(to, ...spans.map((s) => s.to));
    // The no-sprint line wraps into rows of chips, so it is as tall as its items need; its rows are counted at the default zoom
    const grid = noSprintGrid(
      spanBox(boxFrom, boxTo, releaseStart, pxPerWeek).w - 2 * NEST_INSET,
      unplanned.length,
      spanBox(boxFrom, boxTo, releaseStart, DEFAULT_PX_PER_WEEK).w - 2 * NEST_INSET,
    );
    let h = barH + SIZES.pad;
    if (rows) {
      h += rows * SIZES.item + (rows - 1) * SIZES.rowGap;
    }
    if (unplanned.length) {
      h += (rows ? SIZES.rowGap : 0) + grid.h;
    } else if (!rows) {
      h += SIZES.noSprint;
    }
    return {
      ...base,
      open: true,
      from: boxFrom,
      to: boxTo,
      h: h + SIZES.pad,
      rows,
      grid,
      planned,
      unplanned,
      hidden,
    };
  };

  const draw = (placed: Placed, top: number, lane: string): void => {
    const { card, group } = placed;
    const key = `${String(card.id)}|${lane}`;
    const box = spanBox(placed.from, placed.to, releaseStart, pxPerWeek);
    const rect = { x: box.x, y: top, w: box.w, h: barH };
    const drawn: CardBox = {
      ...rect,
      key,
      card,
      lane,
      group: group ?? { id: 0, cards: [] },
      open: placed.open,
      from: placed.from,
      to: placed.to,
      unplanned: !isPlanned(card),
    };
    layout.cards.push(drawn);
    cardRects.set(key, rect);
    if (!boxOfCard.has(card.id)) {
      boxOfCard.set(card.id, drawn);
    }
    if (!placed.open) {
      return;
    }
    layout.regions.push({
      x: box.x,
      y: top,
      w: box.w,
      h: placed.h,
      cardKey: key,
      from: placed.from,
      to: placed.to,
      hidden: placed.hidden,
      shown:
        placed.planned.filter((entry) => !entry.item.held).length +
        placed.unplanned.filter((item) => !item.held).length,
    });
    const rowTop = top + barH + SIZES.pad;
    for (const entry of placed.planned) {
      const span = spanBox(
        entry.item.from ?? placed.from,
        entry.item.to ?? placed.to,
        releaseStart,
        pxPerWeek,
        "item",
      );
      const itemRect = {
        ...span,
        y: rowTop + entry.row * (SIZES.item + SIZES.rowGap),
        h: SIZES.item,
      };
      if (entry.item.held) {
        held.set(entry.item.id, { ...itemRect, lane, cardId: card.id });
        continue;
      }
      layout.items.push({ ...itemRect, item: entry.item, cardKey: key, lane });
      itemRects.set(entry.item.id, { ...itemRect, lane, cardId: card.id });
    }
    if (placed.unplanned.length || !placed.rows) {
      const lineY = rowTop + (placed.rows ? placed.rows * (SIZES.item + SIZES.rowGap) : 0);
      const grid = placed.grid ?? noSprintGrid(0, 0);
      const line = { x: box.x + NEST_INSET, y: lineY, w: box.w - 2 * NEST_INSET, h: grid.h };
      const kept = placed.unplanned.filter((item) => !item.held);
      // A line that only keeps places draws nothing: the faded cards go there
      if (kept.length || !placed.unplanned.length) {
        layout.noSprint.push({
          ...line,
          cardKey: key,
          lane,
          items: kept,
          cells: grid.cells.filter((_, index) => !placed.unplanned[index]?.held),
          labelRow: grid.labelRow,
          hidden: placed.hidden,
          from: placed.from,
          to: placed.to,
        });
      }
      placed.unplanned.forEach((item, index) => {
        // The arrows and the search point at the item's own chip, not at the whole line
        const cell = grid.cells.at(index);
        const own = cell
          ? { x: line.x + cell.x, y: line.y + cell.y, w: cell.w, h: SIZES.noSprint }
          : line;
        (item.held ? held : itemRects).set(item.id, { ...own, lane, cardId: card.id });
      });
    }
  };

  /** Packed rows of cards starting at the current `y`; `y` ends after the last row */
  const drawRows = (list: Placed[], lane: string): void => {
    const rows = packRows(list);
    rows.forEach((row, index) => {
      for (const placed of row.items) {
        draw(placed, y, lane);
      }
      y += row.h + (index < rows.length - 1 ? gap : 0);
    });
  };

  /** The folded done link at the end of a lane, and those cards when it is unfolded (PLANNER-54) */
  const doneFoot = (team: string, hidden: Placed[]): void => {
    if (!hidden.length) {
      return;
    }
    const link = {
      kind: "done" as const,
      count: hidden.length,
      unfolded: unfolded.has(`done|${team}`),
      key: `done|${team}`,
    };
    const footBox = spanBox(
      releaseStart,
      releaseStart + FOOT_DAYS,
      releaseStart,
      DEFAULT_PX_PER_WEEK,
      "feature",
    );
    layout.foot.push({ team, links: [link], x: footBox.x, y, w: footBox.w, h: SIZES.foot });
    y += SIZES.foot + gap;
    if (link.unfolded) {
      drawRows(hidden, team);
      y += gap;
    }
  };

  for (const lane of input.lanes) {
    const top = y;
    if (foldedLanes.has(lane.team)) {
      for (const pill of lane.running) {
        const box = spanBox(pill.from, pill.to, releaseStart, pxPerWeek, "item");
        layout.pills.push({
          lane: lane.team,
          from: pill.from,
          to: pill.to,
          count: pill.count,
          ...box,
          y: top + 5,
          h: 18,
        });
      }
      y += SIZES.laneFolded;
      layout.lanes.push({
        key: lane.team,
        name: lane.team,
        y: top,
        h: SIZES.laneFolded,
        folded: true,
      });
      y += SIZES.laneGap;
      continue;
    }
    y += SIZES.laneHead + SIZES.lanePad;
    const hiddenDone: { card: LayoutCard; group: LayoutGroup }[] = [];
    for (const group of lane.groups) {
      const cards = group.cards.filter((card) => {
        if (!hasWork(card, show)) {
          return false;
        }
        if (card.done && !show.doneFeatures) {
          hiddenDone.push({ card, group });
          return false;
        }
        return true;
      });
      if (!cards.length) {
        continue;
      }
      const isOpen = groupsOpen.has(group.id);
      // A group whose cards are all not planned has no span: its card takes the first weeks (PLANNER-164)
      let from = clampDay(group.from ?? releaseStart);
      let to = clampDay(group.to ?? from + UNPLANNED_DAYS);
      const planned = isOpen ? cards.filter(isPlanned).map((card) => place(card, group)) : [];
      const unplanned = isOpen
        ? cards
            .filter((card) => !isPlanned(card))
            .map((card) => place(card, group, spanOf(card, group)))
        : [];
      // PLANNER-164: the box of an unfolded group holds all its cards, the ones not planned too
      for (const placed of [...planned, ...unplanned]) {
        from = Math.min(from, placed.from);
        to = Math.max(to, placed.to);
      }
      const box = spanBox(from, to, releaseStart, pxPerWeek, "epic");
      const groupBox: GroupBox = {
        key: `${String(group.id)}|${lane.team}`,
        group,
        lane: lane.team,
        open: isOpen,
        shown: cards.length,
        x: box.x,
        y,
        w: box.w,
        h: groupH,
        from,
        to,
      };
      layout.groups.push(groupBox);
      for (const card of cards) {
        if (!groupOfCard.has(card.id)) {
          groupOfCard.set(card.id, groupBox);
        }
      }
      const groupTop = y;
      y += groupH;
      if (isOpen) {
        y += SIZES.pad;
        drawRows(planned, lane.team);
        if (unplanned.length) {
          if (planned.length) {
            y += gap;
          }
          drawRows(unplanned, lane.team);
        }
        y += SIZES.pad;
        layout.groupRegions.push({
          key: groupBox.key,
          groupKey: groupBox.key,
          x: box.x,
          y: groupTop,
          w: box.w,
          h: y - groupTop,
          from,
          to,
        });
      }
      y += gap;
    }
    doneFoot(
      lane.team,
      hiddenDone.map((entry) => place(entry.card, entry.group, spanOf(entry.card, entry.group))),
    );
    y = Math.max(y - gap + SIZES.lanePad, top + SIZES.laneMin, top + (lane.minH ?? 0));
    layout.lanes.push({ key: lane.team, name: lane.team, y: top, h: y - top, folded: false });
    y += SIZES.laneGap;
  }
  layout.height = y;
  return layout;
}

/** Cards shown in the lanes, for the corner of the axis */
export const countCards = (layout: TeamsLayout): number =>
  new Set(layout.cards.map((box) => box.card.id)).size;
