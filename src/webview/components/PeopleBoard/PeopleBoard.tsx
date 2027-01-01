import { LABEL_EDGE, useLiveLabelWidth } from "../../useLiveLabelWidth.ts";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AnimatePresence, motion, useReducedMotion } from "motion/react-sync";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { rowsOfCadences, rowSprintsFor } from "../../../core/board/sprintRows.ts";
import type { SprintCellSprint } from "../../../core/board/sprintRows.ts";
import { BOARD_ZOOM, buildTimeScale, type TimeScale } from "../../../core/board/timeScale.ts";
import type { Cadence } from "../../../core/planner/cadences.ts";
import type { Day } from "../../../core/planner/dates.ts";
import { PINNED_MIN_W, TEAM_COL_W } from "../../../core/planner/geometry.ts";
import { clampLabelWidth } from "../../../core/timeline/labelWidth.ts";
import { LabelResizer } from "../../LabelResizer.tsx";
import { teamColour } from "../../../core/cards/teamInitials.ts";
import { Button } from "../Button/Button.tsx";
import type { Density } from "../DensityToggle/DensityToggle.tsx";
import { cx } from "../cx.ts";
import { EASE } from "../../motion.tsx";
import { useTeamEntry } from "../../teamPalette.tsx";
import { RenderCount } from "../../pageStore.ts";
import { avatarColour } from "../Avatar/Avatar.tsx";
import { GroupHeader } from "../Board/GroupHeader.tsx";
import { HoverPopover } from "../Popover/Popover.tsx";
import { RowLabel } from "../Board/RowLabel.tsx";
import { SectionHeader } from "../Board/SectionHeader.tsx";
import type { Fold } from "../Board/fold.tsx";
import { BARE_METER_WIDTH, LoadMeter, type LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import type { PlanCardCallbacks, PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { BoardAxis, boardAxisHeight } from "../BoardAxis/BoardAxis.tsx";
import { NowLine } from "../BoardAxis/NowLine.tsx";
import { BoardGrid } from "../BoardGrid/BoardGrid.tsx";
import { PlanCardItem } from "../PlanCardItem/PlanCardItem.tsx";
import { PlannerSkeleton } from "../PlannerSkeleton/PlannerSkeleton.tsx";
import { SprintPeople, type SprintPeopleProps } from "./SprintPeople.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { OVERSCAN, BOARD_VIRTUAL_THRESHOLD, shouldVirtualize } from "../../virtual/threshold.ts";
import { useMoveMotion } from "../TeamsBoard/useMoveMotion.ts";
import s from "./PeopleBoard.module.css";

/** The cards a closed row shows in a cell; the rest are behind "+N more". */
export const CLOSED_ITEMS = 2;

/** The height of the header of a board with no sprint rows (the loading skeleton). */
const AXIS_H = 28;
/** The board's days by default: the Capacity planner's zoom, a 14-day sprint is 180 px. */
export const PEOPLE_PX_PER_DAY = BOARD_ZOOM.capacityPlanner.default;
/** A group header row (an activity): `GroupHeader`'s height. */
const GROUP_H = 32;
/** A section's first row (the sprints of a team, the meters of a person): `--row`, set on the section as `--section-lane-h`. */
const SECTION_LANE_H = 28;
/** An open section is at least as tall as its cell (chevron, name, count); a folded one is its first row. */
const SECTION_MIN_H = 96;
/** The groove under a section (`SectionHeader`'s bottom border, `--space-1`), over its own height. */
const SECTION_GROOVE = 4;
const PAD = 8;
const METER_H = 16;
const GAP = 4;
/**
 * A `RowLabel` (normal density) in px: its padding, the name line (as high as its avatar, `--avatar-md`), a line under
 * it (gap + `--text-meta-line`, or a `sm` team badge), the button row, and the lane's hairlines.
 */
const LABEL_PAD = 8;
const LABEL_HEAD_H = 22;
const LABEL_HAIRLINES = 2;
const LABEL_LINE_H = 20;
const LABEL_ACTIONS_H = 28;
/** The heights inside a lane, per density. The layout, the virtual window, the card boxes and the lanes read one. */
interface Dims {
  density: Density;
  pad: number;
  itemH: number;
  /** Under each card. */
  itemGap: number;
  /** The gap under the last card is not part of the lane. */
  trim: boolean;
  moreH: number;
  minLaneH: number;
}
const DIMS: Readonly<Record<Density, Dims>> = {
  normal: {
    density: "normal",
    pad: PAD,
    itemH: 48,
    itemGap: GAP,
    trim: false,
    moreH: 18,
    minLaneH: 72,
  },
  // One card fills a 28 px row (`--row`); "+N more" is a 24 px button.
  compact: {
    density: "compact",
    pad: 2,
    itemH: 24,
    itemGap: 2,
    trim: true,
    moreH: 24,
    minLaneH: 28,
  },
};
/** Lanes are rows of one table (the design): a hairline between them, no gap. */
const GAP_LANES = 0;

/** One sprint of a person or pool: its meter (none when capacity is Off) and its cards. */
export interface PeopleCellModel {
  /** Index into `columns`. */
  col: number;
  /** Where the cell sits and how wide it is (px from the end of the label), when sprints are not all one width. */
  x?: number;
  w?: number;
  meter?: LoadMeterModel;
  items: readonly PlanItemModel[];
}

/** What a lane's row label says (058 role 3: drawn in the Board family's `RowLabel`). */
export interface PeopleLaneLabel {
  name: string;
  /** Left of the name: an avatar or a team badge. */
  lead?: ReactNode;
  /** A line under the name, quiet. */
  sub?: string;
  /** The teams of a person, under the sub-title. */
  teams?: readonly string[];
  stats?: {
    /** A count and what it counts: "317" and the plural name (the names come from the process). */
    counts: readonly { value: string; label: string; alert?: boolean }[];
    /** Working days. */
    days: string;
    tip: string;
  };
  /** The share of the days Done. */
  progress?: { pct: number; tip: string };
  lines?: readonly { text: string; alert?: boolean }[];
}

export interface PeopleLaneModel {
  key: string;
  /** The team of the lane: the grid draws the sprints of its cadence behind it. */
  team?: string;
  /** What the label says; `action` is added by the board ("Show more", "Show less"). */
  label: PeopleLaneLabel;
  /** A pool of unassigned items: a quiet frame. */
  pool?: boolean;
  /** The row shows all its cards, when the board is given no `openRows` (stories); with them, they say. */
  open: boolean;
  cells: readonly PeopleCellModel[];
}

/** A band over the lanes of one group ("FRONTEND", a team): name, a sub-title and an optional button. */
export interface PeopleGroupModel {
  key: string;
  name: string;
  sub?: string;
  /**
   * A section header (a team By team, a person By person): a taller row on a tint; it stays at the top while the
   * groups after it, up to the next section, scroll under it; their own headers stay just below it. The name of a
   * group that is no section (an activity) is in capitals.
   */
  section?: boolean;
  /** The name in amber (a group of people with no activity). */
  warn?: boolean;
  action?: { text: string; onClick: () => void };
  /** What fits in no other group ("No activity"): a header that does not read as one more activity. */
  rest?: boolean;
  /** An info button at the right edge of the label, with a card: why the group exists and how to empty it. */
  info?: { title: string; parts: readonly { why: string; fix: string }[] };
  /**
   * Folding (051/FR-001): the key of the group in the board's `folds` makes the header row a toggle (a click anywhere
   * in it, Enter or Space on its label) with the fold chevron; while the key is in `folds` the chevron points right and the
   * board draws none of the group's lanes (the model carries them whatever the folds, so a fold never rebuilds it); a folded
   * `section` also hides the groups after it, up to the next section.
   * `null`: nothing to fold, the chevron's room stays so the name keeps its place.
   */
  fold?: string | null;
  /** Left of the name: an avatar or a team badge. */
  lead?: ReactNode;
  /** The aggregate bars (thick) of the band, each over the span `x`, `w` (px from the end of the label). */
  meters?: readonly { key: string; x: number; w: number; meter: LoadMeterModel }[];
  /** The sprint names of a team's header, at the start of each sprint (px from the end of the label). */
  starts?: readonly {
    key: string;
    x: number;
    /** The sprint's width: a long name ends in an ellipsis before the days left and the people count. */
    w?: number;
    label: string;
    note?: string;
    /** The title of `note` ("7 of 10 working days left"). */
    noteTitle?: string;
    /** The count of people taking part, with its popup (045/FR-018). */
    people?: SprintPeopleProps;
  }[];
  lanes: readonly PeopleLaneModel[];
}

/** A sprint heading: its name and dates, over the span `x`, `w` when sprints are not all one width. */
export interface PeopleColumn {
  key: string;
  label: string;
  sub?: string;
  x?: number;
  w?: number;
  /** The current sprint. */
  current?: boolean;
}

export interface PeopleBoardLabels {
  /** "+3 more": `over` is the days over, when the cell is over (written with the unit of the mode). */
  more: (count: number, over?: string) => string;
  moreTip: string;
  showMore: string;
  showLess: string;
  /** The label of a team's first row (with a team column). Default "Team sprints". */
  teamSprints?: string;
  loading: string;
}

/** The days the axis spans (days since the epoch): the date row's months and today's line. */
export interface PeopleDates {
  /** The day at x = 0 (the earliest sprint's start). */
  start: Day;
  end: Day;
  /** The user's local day: the amber chip and the Now line. */
  today?: Day;
}

/** A search with matches (042/FR-004): everything but them and what contains them fades. */
export interface PeopleBoardFind {
  /** The cards that match, by id. */
  cards: ReadonlySet<number>;
  /** The lanes and the groups (sections too), by key, that hold one. */
  lanes: ReadonlySet<string>;
  groups: ReadonlySet<string>;
  /** The current match: a ring. */
  current?: number | undefined;
}

/** What the board draws in place of its lanes. */
export interface PeopleBoardNote {
  kind: "empty" | "noMode";
  title: string;
  text?: string;
}

/** What a drag over the board shows (035/FR-015): the lane dashed, with the words in the sprint under the pointer. */
export interface PeopleDrop {
  lane: string;
  /** The cell (its `col`) under the pointer. */
  col?: number;
  /** Refused: red. */
  refused: boolean;
  /** "Give to Bo · Sprint 7", or why not. */
  label: string;
}

export interface PeopleBoardProps {
  /** The sprints, in order: one column each. */
  columns: readonly { key: string; label: string }[];
  /** One axis row per cadence (the teams shown, its sprints), drawn by the shared `BoardAxis`; replaces the single row of `columns`. */
  cadences?: readonly Cadence[];
  /** Zoom, px per day: the cells' `x` and `w` are already in it (default `PEOPLE_PX_PER_DAY`). */
  pxPerDay?: number;
  /** The days of the axis: months and today in the date row, and the Now line down the lanes. */
  dates?: PeopleDates;
  /** Where now is (`nowPosition`): the Now line. Default the middle of today. */
  now?: number;
  /** The controls in the corner of the axis (`BoardCorner`). */
  corner?: ReactNode;
  /** `compact`: cards of 24 px with the title alone, row labels on one line. */
  density?: Density;
  /** Width of a column (px). */
  colW?: number;
  groups: readonly PeopleGroupModel[];
  /** The width of the pinned columns, px: the team column too with `teamColumn` (default `PINNED_MIN_W`, also the least). */
  labelWidth?: number;
  /**
   * Makes the label column resizable (a handle at the right edge of the pinned columns). Called with the
   * width at the end of a drag, a double-click and after the last key, so the caller can keep it.
   */
  onLabelWidth?: (width: number) => void;
  /**
   * By team (051/FR-006): each `section` group is a cell of a column (`TEAM_COL_W`) left of the labels, spanning its
   * groups, in the team colour, sticky left; its content sticks under the axis. The section's own row is the
   * "Team sprints" line (the `starts`), sticky under the axis; the groups' headers stick under it.
   */
  teamColumn?: boolean;
  /** The folded keys (`PeopleGroupModel.fold`) and the click on a foldable header (051/FR-001). */
  folds?: Readonly<Record<string, true>>;
  onToggleFold?: (key: string) => void;
  labels: PeopleBoardLabels;
  /** Loading: a skeleton. */
  loading?: boolean;
  /** No release to show or no mode chosen: a note, no lanes. */
  note?: PeopleBoardNote;
  /** The days over of a cell, as text ("1.5d"); the board adds " over". */
  overText?: (meter: LoadMeterModel) => string;
  /**
   * The lanes that show all their cards, by key (056/T024): read from the page's own store, so that a Show more
   * redraws that lane and moves the ones below without rebuilding the model. Without it, each lane's `open` says.
   */
  openRows?: Readonly<Record<string, true>>;
  onToggleRow?: (laneKey: string) => void;
  onOpen?: PlanCardCallbacks["onOpen"];
  onSelect?: PlanCardCallbacks["onSelect"];
  /** A card can be dragged (the plan is unlocked): the pointer went down on it. */
  onDragStart?: PlanCardCallbacks["onDragStart"];
  /** The plan is locked: cards hear a press without looking draggable. */
  dragLocked?: boolean;
  /** The card in the hand (its place stays, faded) and where it would land. */
  dragging?: { id: number; drop?: PeopleDrop };
  /** Items whose write waits for Azure DevOps: a pending mark with a spinner. */
  pending?: ReadonlySet<number>;
  /** Just after a write: the cards slide to their new places (as the Release planner's). */
  moved?: boolean;
  /** Opens the estimate editor of a card (a click on its estimate, while editing). */
  onEstimate?: (id: number) => void;
  /** The card of the editor (open on a card): drawn in place of the card's days. */
  renderEstimate?: (id: number) => ReactNode;
  /**
   * Hook-in point of the arrows (and anything else drawn over the cards): it gets the size of the board in pixels
   * and the box of every card by id, in the same pixels, and returns a layer drawn over the cards.
   */
  overlay?: (frame: PeopleFrame) => ReactNode;
  /**
   * The element that scrolls the board (037 FR-006). With more than 100 lanes, only the lanes in view and a margin
   * are mounted; their places come from the layout, so the boxes and the overlay do not depend on what is mounted.
   */
  scroller?: HTMLElement | null;
  /** A search is on, with matches or none; left out: nothing fades. */
  find?: PeopleBoardFind | undefined;
  /** Filled with where each card is, from the layout, mounted or not: the page scrolls to one and keeps the view. */
  frameRef?: RefObject<PeopleFrame | null>;
}

/** The pixels of the board, for the layer drawn over it. */
export interface PeopleFrame {
  width: number;
  height: number;
  /** Boxes of the cards drawn, by work item id (a card in two cells: the last). */
  boxes: ReadonlyMap<number, { x: number; y: number; w: number; h: number }>;
  /** Where the body starts under the axis: `y` of a box counts from there. */
  axisH: number;
  /** What stays over the board while it scrolls: the axis and the sticky header rows, and the pinned columns. */
  headH: number;
  pinned: number;
}

interface Band {
  group: PeopleGroupModel;
  /** Its header row's y in the body. */
  top: number;
  bandH: number;
  placed: PlacedLane[];
  /** The room a short section lacks under its last band (its cell is taller than its rows). */
  after: number;
}

interface PlacedLane {
  lane: PeopleLaneModel;
  open: boolean;
  /** From the top of the group's lanes. */
  y: number;
  h: number;
  shown: Map<number, readonly PlanItemModel[]>;
  more: Map<number, number>;
}

type Folds = Readonly<Record<string, true>>;
const NO_SPRINTS: readonly SprintCellSprint[] = [];
const NO_FOLDS: Folds = {};

/** The groups the board shows folded: the model's group without its lanes, one object per group (stable between draws). */
const foldedOf = new WeakMap<PeopleGroupModel, PeopleGroupModel>();
const foldedGroups = new WeakSet<PeopleGroupModel>();
function withFolds(groups: readonly PeopleGroupModel[], folds: Folds): PeopleGroupModel[] {
  // A folded section (a team) hides the groups after it, up to the next section.
  let hiding = false;
  return groups.flatMap((group) => {
    if (group.section) hiding = false;
    else if (hiding) return [];
    if (typeof group.fold !== "string" || !(group.fold in folds)) return [group];
    if (group.section) hiding = true;
    let folded = foldedOf.get(group);
    if (!folded) {
      folded = { ...group, lanes: [] };
      foldedOf.set(group, folded);
      foldedGroups.add(folded);
    }
    return [folded];
  });
}

/** The open rows of a group's lanes (the groups of a tree): one object while the same keys are open, so a Show more elsewhere leaves it. */
const openSubsets = new WeakMap<PeopleGroupModel, { sig: string; rec: Folds }>();
function openIn(groups: readonly PeopleGroupModel[], open: Folds): Folds {
  const first = groups[0];
  if (!first) return NO_FOLDS;
  const keys: string[] = [];
  for (const g of groups) for (const lane of g.lanes) if (lane.key in open) keys.push(lane.key);
  if (keys.length === 0) return NO_FOLDS;
  const sig = keys.join("\n");
  const known = openSubsets.get(first);
  if (known?.sig === sig) return known.rec;
  const rec: Record<string, true> = {};
  for (const k of keys) rec[k] = true;
  openSubsets.set(first, { sig, rec });
  return rec;
}

const bandHOf = (group: PeopleGroupModel): number => (group.section ? SECTION_LANE_H : GROUP_H);

/** The lanes of a group placed from `y`: pure. */
function placeLanes(
  lanes: readonly PeopleLaneModel[],
  y0: number,
  open: Folds,
  dims: Dims,
): PlacedLane[] {
  let y = y0;
  return lanes.map((lane) => {
    const box = place(lane, y, lane.key in open, dims);
    y += box.h + GAP_LANES;
    return box;
  });
}

/** The bands of the layout, each lane placed: pure, from the groups. */
function layoutBands(
  groups: readonly PeopleGroupModel[],
  open: Folds,
  dims: Dims,
): { bands: Band[]; height: number } {
  let y = 0;
  let sectionTop: number | undefined;
  const bands: Band[] = [];
  // An open section is at least as tall as its cell: what it lacks goes under its last band, then the groove.
  let folded = false;
  const close = (): void => {
    const last = bands[bands.length - 1];
    if (sectionTop === undefined || !last) return;
    last.after = (folded ? 0 : Math.max(0, sectionTop + SECTION_MIN_H - y)) + SECTION_GROOVE;
    y += last.after;
  };
  for (const group of groups) {
    if (group.section) {
      close();
      sectionTop = y;
      folded = foldedGroups.has(group);
    }
    const top = y;
    const bandH = bandHOf(group);
    y += bandH;
    const placed = placeLanes(group.lanes, y, open, dims);
    for (const p of placed) y = p.y + p.h + GAP_LANES;
    bands.push({ group, top, bandH, placed, after: 0 });
  }
  close();
  return { bands, height: y };
}

const defaultOver = (meter: LoadMeterModel): string =>
  `${String(Math.round((meter.planned + (meter.done ?? 0) - meter.capacity) * 10) / 10)}d`;

/** Where each card drawn is: from the layout, not from what is mounted. */
function cardBoxes(
  bands: readonly Band[],
  { off, lw, colW, dims }: { off: number; lw: number; colW: number; dims: Dims },
): PeopleFrame["boxes"] {
  const boxes = new Map<number, { x: number; y: number; w: number; h: number }>();
  for (const { placed } of bands) {
    for (const { lane, y: top, shown } of placed) {
      for (const cell of lane.cells) {
        const x = lw + (cell.x ?? cell.col * colW);
        const cardW = (cell.w ?? colW) - 2 * GAP;
        const meterH = cell.meter ? METER_H + GAP : 0;
        (shown.get(cell.col) ?? []).forEach((model, index) => {
          boxes.set(model.id, {
            x: off + x + GAP,
            y: top + dims.pad + meterH + index * (dims.itemH + dims.itemGap),
            w: cardW,
            h: dims.itemH,
          });
        });
      }
    }
  }
  return boxes;
}

/** What every group, lane and card of the board shares: one object, rebuilt only when one of these changes. */
interface BoardCtx {
  colW: number;
  /** The width of the days, without the pinned columns: their live width stays out of here, so a resize draws no lane again. */
  daysW: number;
  /** The height of the axis: where the headers stick. */
  axisH: number;
  /** The sections are cells of a column left of the labels (`--section-col`). */
  teamColumn: boolean;
  dims: Dims;
  reduceMotion: boolean;
  /** The scale of the days (the shared axis and grid) and the sprints of a team's row: the grid behind each lane. */
  scale: TimeScale | undefined;
  sprintsOf: (team: string | undefined) => readonly SprintCellSprint[];
  labels: PeopleBoardLabels;
  overText: (meter: LoadMeterModel) => string;
  onToggleRow: ((laneKey: string) => void) | undefined;
  onToggleFold: ((key: string) => void) | undefined;
  onOpen: PlanCardCallbacks["onOpen"] | undefined;
  onSelect: PlanCardCallbacks["onSelect"] | undefined;
  onDragStart: PlanCardCallbacks["onDragStart"] | undefined;
  dragLocked: boolean;
  onEstimate: ((id: number) => void) | undefined;
  renderEstimate: ((id: number) => ReactNode) | undefined;
  pending: ReadonlySet<number> | undefined;
}

type Dragging = { id: number; drop?: PeopleDrop } | undefined;

/** The drag as these groups see it: none when the card is neither from their lanes nor over them, so they are not drawn again. */
function draggingIn(groups: readonly PeopleGroupModel[], dragging: Dragging): Dragging {
  if (!dragging) return undefined;
  const concerned = groups.some((g) =>
    g.lanes.some(
      (lane) =>
        lane.key === dragging.drop?.lane ||
        lane.cells.some((cell) => cell.items.some((item) => item.id === dragging.id)),
    ),
  );
  return concerned ? dragging : undefined;
}

/** The current match, when it is a card of this lane. */
function currentIn(lane: PeopleLaneModel, find: PeopleBoardFind | undefined): number | undefined {
  const id = find?.current;
  if (id === undefined || !find?.lanes.has(lane.key)) return undefined;
  return lane.cells.some((cell) => cell.items.some((item) => item.id === id)) ? id : undefined;
}

/**
 * The search as these groups see it: none when they hold no match, and the object of the last draw while what they
 * show of it is the same, so a letter or a step of the walk draws only the parts it changes.
 */
const findSubsets = new WeakMap<PeopleGroupModel, { sig: string; find: PeopleBoardFind }>();
function findIn(
  groups: readonly PeopleGroupModel[],
  find: PeopleBoardFind | undefined,
): PeopleBoardFind | undefined {
  const first = groups[0];
  if (!first || !find || !groups.some((g) => find.groups.has(g.key))) return undefined;
  const parts: (string | number)[] = [];
  let current: number | undefined;
  for (const g of groups) {
    if (find.groups.has(g.key)) parts.push(g.key);
    for (const lane of g.lanes) {
      if (!find.lanes.has(lane.key)) continue;
      parts.push(lane.key);
      for (const cell of lane.cells)
        for (const item of cell.items) if (find.cards.has(item.id)) parts.push(item.id);
      current ??= currentIn(lane, find);
    }
  }
  const sig = `${parts.join("\n")}\n@${String(current)}`;
  const known = findSubsets.get(first);
  if (known?.sig === sig) return known.find;
  findSubsets.set(first, { sig, find });
  return find;
}

/** Whether `inView` shows the same of these lanes in both draws (undefined: all). */
function sameWindow(
  a: ReadonlySet<string> | undefined,
  b: ReadonlySet<string> | undefined,
  groups: readonly PeopleGroupModel[],
): boolean {
  if (a === b) return true;
  return groups.every((g) =>
    g.lanes.every(
      (lane) => (a === undefined || a.has(lane.key)) === (b === undefined || b.has(lane.key)),
    ),
  );
}

/** The room of a lane: the tallest cell (meter, cards, "+N more"); one result per lane, whatever its place. */
interface LaneSize {
  h: number;
  shown: Map<number, readonly PlanItemModel[]>;
  more: Map<number, number>;
}
type LaneSizes = WeakMap<PeopleLaneModel, [closed?: LaneSize, open?: LaneSize]>;
const sizes: Readonly<Record<Density, LaneSizes>> = {
  normal: new WeakMap(),
  compact: new WeakMap(),
};
/** The height of a lane's label: a lane is at least as tall (the label is not cut at the row's edge). */
function labelHeight(label: PeopleLaneModel["label"], toggles: boolean, dims: Dims): number {
  // One line, with the button at its right.
  if (dims.density === "compact") return dims.minLaneH;
  const lines =
    (label.sub ? 1 : 0) +
    (label.teams?.length ? 1 : 0) +
    (label.stats ? 1 : 0) +
    (label.progress ? 1 : 0) +
    (label.lines?.length ?? 0);
  return (
    2 * LABEL_PAD +
    LABEL_HEAD_H +
    lines * LABEL_LINE_H +
    (toggles ? LABEL_ACTIONS_H : 0) +
    LABEL_HAIRLINES
  );
}
function sizeOf(lane: PeopleLaneModel, open: boolean, dims: Dims): LaneSize {
  const cache = sizes[dims.density];
  const pair = cache.get(lane) ?? [];
  const known = pair[open ? 1 : 0];
  if (known) return known;
  const shown = new Map<number, readonly PlanItemModel[]>();
  const more = new Map<number, number>();
  let tallest = 0;
  for (const cell of lane.cells) {
    const visible = open ? cell.items : cell.items.slice(0, CLOSED_ITEMS);
    const hidden = cell.items.length - visible.length;
    shown.set(cell.col, visible);
    more.set(cell.col, hidden);
    const meter = cell.meter ? METER_H + GAP : 0;
    const trimmed = dims.trim && visible.length > 0 && hidden === 0 ? dims.itemGap : 0;
    const cards = visible.length * (dims.itemH + dims.itemGap) - trimmed;
    tallest = Math.max(tallest, meter + cards + (hidden > 0 ? dims.moreH : 0));
  }
  const toggles = open || [...more.values()].some((count) => count > 0);
  const h = Math.max(dims.minLaneH, dims.pad * 2 + tallest, labelHeight(lane.label, toggles, dims));
  const size = { h, shown, more };
  pair[open ? 1 : 0] = size;
  cache.set(lane, pair);
  return size;
}
function place(lane: PeopleLaneModel, y: number, open: boolean, dims: Dims): PlacedLane {
  return { lane, open, y, ...sizeOf(lane, open, dims) };
}

/** A card of a cell: drawn again only when its own model, place or state changes. */
const CardSlot = memo(function CardSlot({
  model,
  left,
  top,
  width,
  dragging,
  pending,
  lit,
  current,
  ctx,
}: {
  model: PlanItemModel;
  left: number;
  top: number;
  width: number;
  dragging: boolean;
  pending: boolean;
  /** A match of the search; `current`: the one it is on. */
  lit: boolean;
  current: boolean;
  ctx: BoardCtx;
}) {
  const { onOpen, onSelect, onDragStart, dragLocked, onEstimate, renderEstimate } = ctx;
  return (
    <RenderCount id="Cap.Card">
      <div
        className={s.item}
        style={{ left, top, width }}
        data-flip={`item|${String(model.id)}`}
        data-current={current || undefined}
      >
        <PlanCardItem
          lit={lit}
          model={{
            ...model,
            width,
            ...(ctx.dims.density === "compact" ? { compact: true } : {}),
            ...(dragging ? { dragging: true } : {}),
            ...(pending ? { pending: "move" as const, spinner: true } : {}),
          }}
          {...(onOpen ? { onOpen } : {})}
          {...(onSelect ? { onSelect } : {})}
          {...(onDragStart ? { onDragStart } : {})}
          dragLocked={dragLocked}
          {...(onEstimate ? { onEstimate } : {})}
          {...(renderEstimate ? { estimateEditor: renderEstimate(model.id) } : {})}
        />
      </div>
    </RenderCount>
  );
});

/** A thick meter of a group's header row. */
const RailMeter = memo(function RailMeter({
  meter,
  bare,
}: {
  meter: LoadMeterModel;
  bare: boolean;
}) {
  return (
    <RenderCount id="Cap.Meter">
      <LoadMeter model={bare ? { ...meter, hideNumbers: true } : meter} size="thick" />
    </RenderCount>
  );
});

/** One lane: its place (moved by the lanes above, without drawing its body again) around its body. */
const LaneView = memo(function LaneView({
  lane,
  open,
  top,
  h,
  shown,
  more,
  drop,
  dragId,
  found,
  current,
  ctx,
}: {
  lane: PeopleLaneModel;
  open: boolean;
  top: number;
  h: number;
  shown: Map<number, readonly PlanItemModel[]>;
  more: Map<number, number>;
  /** Where the card in the hand would land, when it is in this lane. */
  drop: PeopleDrop | undefined;
  /** The card in the hand, when this lane holds it. */
  dragId: number | undefined;
  /** The search's cards, when this lane holds one. */
  found: ReadonlySet<number> | undefined;
  /** The current match, when this lane holds it. */
  current: number | undefined;
  ctx: BoardCtx;
}) {
  return (
    <motion.div
      className={cx(s.lane, lane.pool && s.pool, drop && (drop.refused ? s.dropNo : s.dropOk))}
      initial={false}
      animate={{ top, height: h }}
      transition={{ duration: ctx.reduceMotion ? 0.1 : 0.2, ease: EASE }}
      data-lane={lane.key}
      data-open={open || undefined}
      data-lit={found ? true : undefined}
    >
      <LaneBody
        lane={lane}
        open={open}
        h={h}
        shown={shown}
        more={more}
        drop={drop}
        dragId={dragId}
        found={found}
        current={current}
        ctx={ctx}
      />
    </motion.div>
  );
});

/** What a lane's label says under its name, as the lines of a `RowLabel`. */
function labelLines(label: PeopleLaneModel["label"]): ReactNode[] {
  const { sub, teams = [], stats, progress, lines = [] } = label;
  const out: ReactNode[] = [];
  if (sub) out.push(sub);
  if (teams.length > 0) {
    out.push(
      <span className={s.labelTeams}>
        {teams.map((team) => (
          <TeamBadge key={team} name={team} size="sm" />
        ))}
      </span>,
    );
  }
  if (stats) {
    out.push(
      <span className={s.labelStats} title={stats.tip}>
        {stats.counts.map((count) => (
          <span key={count.label}>
            <b className={cx(count.alert && s.alertCount)}>{count.value}</b> {count.label}
          </span>
        ))}
        <span>
          <b>{stats.days}</b>d
        </span>
      </span>,
    );
  }
  if (progress) {
    out.push(
      <span className={s.labelStats} title={progress.tip}>
        <span className={s.progressBar}>
          <span className={s.progressFill} style={{ width: `${String(progress.pct)}%` }} />
        </span>
        <span>
          <b>{progress.pct}%</b> done
        </span>
      </span>,
    );
  }
  for (const line of lines) {
    out.push(line.alert ? <span className={s.alertCount}>{line.text}</span> : line.text);
  }
  return out;
}

/** A lane's label and cells; drawn again only when its model, open state or drop state changes. */
const LaneBody = memo(function LaneBody({
  lane,
  open,
  h,
  shown,
  more,
  drop,
  dragId,
  found,
  current,
  ctx,
}: {
  lane: PeopleLaneModel;
  open: boolean;
  /** The lane's height: the grid behind it. */
  h: number;
  shown: Map<number, readonly PlanItemModel[]>;
  more: Map<number, number>;
  drop: PeopleDrop | undefined;
  dragId: number | undefined;
  found: ReadonlySet<number> | undefined;
  current: number | undefined;
  ctx: BoardCtx;
}) {
  const { colW, labels, onToggleRow, overText, pending, scale, sprintsOf, dims } = ctx;
  const compact = dims.density === "compact";
  const toggles = open || [...more.values()].some((count) => count > 0);
  return (
    <RenderCount id="Cap.Lane">
      <>
        <RowLabel
          className={s.laneLabel}
          stickyContent
          strong
          lead={lane.label.lead}
          title={lane.label.name}
          lines={labelLines(lane.label)}
          density={dims.density}
          {...(toggles && onToggleRow
            ? {
                actions: (
                  <Button compact onClick={() => onToggleRow(lane.key)}>
                    {open ? labels.showLess : labels.showMore}
                  </Button>
                ),
              }
            : {})}
        />
        {/* Placed by CSS from the end of the label column: every x in it counts from there. */}
        <div className={s.days} {...LABEL_EDGE}>
          {scale && (
            // The days of the lane on the shared scale: lines, and the sprints of the lane's team (their starts, hatching, gaps).
            <div className={s.grid} style={{ width: scale.width }}>
              <BoardGrid
                scale={scale}
                height={h}
                currentSprint
                rowsBands={[{ top: 0, height: h, sprints: sprintsOf(lane.team) }]}
              />
            </div>
          )}
          {lane.cells.map((cell) => {
            const x = cell.x ?? cell.col * colW;
            const cardW = (cell.w ?? colW) - 2 * GAP;
            const cards = shown.get(cell.col) ?? [];
            const hidden = more.get(cell.col) ?? 0;
            const meterH = cell.meter ? METER_H + GAP : 0;
            const over =
              cell.meter &&
              !cell.meter.past &&
              cell.meter.planned + (cell.meter.done ?? 0) > cell.meter.capacity;
            const dropHere = drop?.col === cell.col;
            return (
              <RenderCount key={cell.col} id="Cap.Cell">
                <div>
                  <span
                    className={cx(s.zone, dropHere && s.zoneOn)}
                    style={{ left: x, width: cell.w ?? colW }}
                    data-cell={cell.col}
                    aria-hidden="true"
                  >
                    {dropHere && (
                      <span
                        className={cx(s.dropLabel, compact && !cell.meter && s.dropLabelTop)}
                        role="status"
                      >
                        {drop.label}
                      </span>
                    )}
                  </span>
                  {cell.meter && (
                    <div className={s.meter} style={{ left: x + GAP, top: dims.pad, width: cardW }}>
                      <RenderCount id="Cap.Meter">
                        <LoadMeter model={cell.meter} />
                      </RenderCount>
                    </div>
                  )}
                  {cards.map((model, index) => (
                    <CardSlot
                      key={model.id}
                      model={model}
                      left={x + GAP}
                      top={dims.pad + meterH + index * (dims.itemH + dims.itemGap)}
                      width={cardW}
                      dragging={dragId === model.id}
                      pending={pending?.has(model.id) ?? false}
                      lit={found?.has(model.id) ?? false}
                      current={current === model.id}
                      ctx={ctx}
                    />
                  ))}
                  {hidden > 0 && (
                    <div
                      className={s.moreSlot}
                      style={{
                        left: x + GAP,
                        top: dims.pad + meterH + cards.length * (dims.itemH + dims.itemGap),
                      }}
                    >
                      <Button
                        variant="ghost"
                        compact
                        title={labels.moreTip}
                        onClick={() => onToggleRow?.(lane.key)}
                      >
                        <span className={cx(over && s.over)}>
                          {labels.more(
                            hidden,
                            over && cell.meter ? overText(cell.meter) : undefined,
                          )}
                        </span>
                      </Button>
                    </div>
                  )}
                </div>
              </RenderCount>
            );
          })}
        </div>
      </>
    </RenderCount>
  );
});

/** What a header row shows over the days: the sprints of a team, the thick meters of a band. */
function RailLane({ group, lit, ctx }: { group: PeopleGroupModel; lit: boolean; ctx: BoardCtx }) {
  const { daysW } = ctx;
  return (
    // The days start where the label cell ends: the same x as a lane's.
    <div className={s.railLane} style={{ width: daysW }} data-lit={lit || undefined}>
      {group.starts?.map((st) => (
        <span
          key={st.key}
          className={cx(s.start, st.w !== undefined && s.startBox)}
          style={{
            left: st.x + (st.w === undefined ? GAP : 0),
            ...(st.w === undefined ? {} : { width: st.w }),
          }}
        >
          <b className={s.startName}>{st.label}</b>
          {st.note && (
            <span className={s.startNote} title={st.noteTitle}>
              {st.note}
            </span>
          )}
          {st.people && (
            <span className={s.startPeople}>
              <SprintPeople {...st.people} />
            </span>
          )}
        </span>
      ))}
      {group.meters?.map((m) => (
        <div key={m.key} className={s.bar} style={{ left: m.x + GAP, width: m.w - 2 * GAP }}>
          <RailMeter meter={m.meter} bare={m.w - 2 * GAP < BARE_METER_WIDTH} />
        </div>
      ))}
    </div>
  );
}

/** A group's fold: its key in the board's `folds`, the page's toggle. */
function foldOf(group: PeopleGroupModel, folded: boolean, ctx: BoardCtx): Fold | undefined {
  const { fold } = group;
  return typeof fold === "string"
    ? { open: !folded, onToggle: () => ctx.onToggleFold?.(fold) }
    : undefined;
}

/** The button of a header row's action ("Set activities…"). */
function railAction(group: PeopleGroupModel): ReactNode {
  const { action } = group;
  return (
    action && (
      <Button compact onClick={action.onClick}>
        {action.text}
      </Button>
    )
  );
}

/** The info button of a group, with its card. */
function GroupInfo({ info }: { info: NonNullable<PeopleGroupModel["info"]> }) {
  return (
    <HoverPopover
      label={info.title}
      openOnFocus
      openOnClick
      minWidth={0}
      content={
        <div className={s.info}>
          <div className={s.infoTitle}>{info.title}</div>
          {info.parts.map((p) => (
            <div key={p.why} className={s.infoPart}>
              <p>{p.why}</p>
              <p>
                <span className={s.infoLead}>To reduce it:</span> {p.fix}
              </p>
            </div>
          ))}
        </div>
      }
    >
      {/* Not the icon variant: its label is also a native tooltip, over the card. */}
      <Button variant="ghost" compact icon="info" ariaLabel={info.title} />
    </HoverPopover>
  );
}

/** A section's colour: its team's, or its person's avatar colour. */
function sectionColour(group: PeopleGroupModel, team: string | undefined): string | undefined {
  if (team !== undefined) return team;
  return group.key.startsWith("person|") ? avatarColour(group.name) : undefined;
}

/** A group's lanes under its header, folded away with it; the lanes' places come from the layout. */
const GroupLanes = memo(
  function GroupLanes({
    group,
    open,
    dragging,
    inView,
    find,
    ctx,
  }: {
    group: PeopleGroupModel;
    open: Folds;
    dragging: Dragging;
    inView: ReadonlySet<string> | undefined;
    find: PeopleBoardFind | undefined;
    ctx: BoardCtx;
  }) {
    const { reduceMotion } = ctx;
    const lanesRef = useRef<HTMLDivElement>(null);
    const placed = useMemo(
      () => placeLanes(group.lanes, 0, open, ctx.dims),
      [group, open, ctx.dims],
    );
    const lanesH = placed.reduce((n, p) => n + p.h + GAP_LANES, 0);
    const mounted = (key: string): boolean => inView === undefined || inView.has(key);
    return (
      <AnimatePresence initial={false} presenceAffectsLayout={false}>
        {placed.length > 0 && (
          <motion.div
            key="lanes"
            className={s.lanes}
            data-lanes=""
            ref={lanesRef}
            initial={{ height: 0 }}
            animate={{ height: lanesH }}
            exit={{ height: 0 }}
            transition={{ duration: reduceMotion ? 0.1 : 0.2, ease: EASE }}
            // Clipped only while it folds or unfolds: with a clip per person at rest, the browser takes several times
            // longer to sort the board into layers, on every scrolled or dragged frame. `clip`, not `hidden`: the
            // sticky label column must keep its horizontal scroll parent.
            onAnimationStart={() => lanesRef.current?.style.setProperty("overflow", "clip")}
            onAnimationComplete={(to) => {
              // Folded: it stays clipped until it leaves.
              if ((to as { height?: number }).height !== 0)
                lanesRef.current?.style.removeProperty("overflow");
            }}
          >
            {placed.map(({ lane, open: laneOpen, y, h, shown, more }) => {
              if (!mounted(lane.key)) return null;
              const here = dragging?.drop?.lane === lane.key;
              const holds =
                dragging !== undefined &&
                [...shown.values()].some((cards) => cards.some((c) => c.id === dragging.id));
              return (
                <LaneView
                  key={lane.key}
                  lane={lane}
                  open={laneOpen}
                  top={y}
                  h={h}
                  shown={shown}
                  more={more}
                  drop={here ? dragging?.drop : undefined}
                  dragId={holds ? dragging?.id : undefined}
                  found={find?.lanes.has(lane.key) ? find.cards : undefined}
                  current={currentIn(lane, find)}
                  ctx={ctx}
                />
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    );
  },
  (a, b) =>
    a.group === b.group &&
    a.open === b.open &&
    a.dragging === b.dragging &&
    a.find === b.find &&
    a.ctx === b.ctx &&
    sameWindow(a.inView, b.inView, [a.group]),
);

/** One group of lanes with its header row (an activity; a section is a `SectionHeader`, see `SectionView`). */
const GroupView = memo(
  function GroupView({
    group,
    folded,
    stickyTop,
    open,
    dragging,
    inView,
    find,
    ctx,
  }: {
    group: PeopleGroupModel;
    folded: boolean;
    stickyTop: number;
    open: Folds;
    dragging: Dragging;
    inView: ReadonlySet<string> | undefined;
    find: PeopleBoardFind | undefined;
    ctx: BoardCtx;
  }) {
    const fold = foldOf(group, folded, ctx);
    return (
      <>
        <RenderCount id="Cap.Person">
          <GroupHeader
            title={group.name}
            {...(fold ? { fold } : {})}
            {...(group.sub ? { count: group.sub } : {})}
            {...(group.warn ? { tone: "warning" as const } : {})}
            {...(group.rest ? { variant: "rest" as const } : {})}
            {...(group.info ? { info: <GroupInfo info={group.info} /> } : {})}
            actions={railAction(group)}
            lane={<RailLane group={group} lit={find?.groups.has(group.key) ?? false} ctx={ctx} />}
            style={{ top: stickyTop }}
          />
        </RenderCount>
        <GroupLanes
          group={group}
          open={open}
          dragging={dragging}
          inView={inView}
          find={find}
          ctx={ctx}
        />
      </>
    );
  },
  (a, b) =>
    a.group === b.group &&
    a.folded === b.folded &&
    a.stickyTop === b.stickyTop &&
    a.open === b.open &&
    a.dragging === b.dragging &&
    a.find === b.find &&
    a.ctx === b.ctx &&
    sameWindow(a.inView, b.inView, [a.group]),
);

/** A section (a team, a person): its cell at the left of its lanes and groups, its first row over the days. */
function SectionView({
  group,
  folded,
  open,
  dragging,
  inView,
  find,
  ctx,
  children,
}: {
  group: PeopleGroupModel;
  folded: boolean;
  open: Folds;
  dragging: Dragging;
  inView: ReadonlySet<string> | undefined;
  find: PeopleBoardFind | undefined;
  ctx: BoardCtx;
  children: ReactNode;
}) {
  const entry = useTeamEntry(group.name);
  const { teamColumn, labels, axisH } = ctx;
  const team = teamColumn
    ? (entry?.override ?? `var(--team-${String(entry?.colour ?? teamColour(group.name))})`)
    : undefined;
  const colour = sectionColour(group, team);
  const fold = foldOf(group, folded, ctx);
  const action = railAction(group);
  const sprints = group.starts ? (labels.teamSprints ?? "Team sprints") : undefined;
  return (
    <RenderCount id="Cap.Group">
      <SectionHeader
        placement="column"
        title={group.name}
        {...(fold ? { fold } : {})}
        {...(colour ? { colour } : {})}
        {...(group.lead ? { lead: group.lead } : {})}
        {...(group.sub ? { meta: group.sub } : {})}
        // Folded, the first row's label is not drawn: its button moves to the cell.
        {...(folded && action ? { actions: action } : {})}
        laneLabel={
          sprints || action ? (
            <>
              {sprints}
              {action}
            </>
          ) : // Empty, but there: the lane starts after the label column.
          null
        }
        lane={
          <RenderCount id="Cap.Person">
            <RailLane group={group} lit={find?.groups.has(group.key) ?? false} ctx={ctx} />
          </RenderCount>
        }
        // The heights are the layout's (SECTION_LANE_H, SECTION_MIN_H).
        style={
          {
            "--section-lane-h": `${String(SECTION_LANE_H)}px`,
            "--row-label-top": `${String(axisH + SECTION_LANE_H)}px`,
            ...(folded ? {} : { minHeight: SECTION_MIN_H }),
          } as CSSProperties
        }
      >
        <GroupLanes
          group={group}
          open={open}
          dragging={dragging}
          inView={inView}
          find={find}
          ctx={ctx}
        />
        {children}
      </SectionHeader>
    </RenderCount>
  );
}

/** Where the row labels of a band stick: under its sticky header rows (px from the scroller's top). */
const labelTop = (px: number): CSSProperties =>
  ({ "--row-label-top": `${String(px)}px` }) as CSSProperties;

/** A section holds the groups after it, so its cell stays on top while they scroll. */
const TreeNode = memo(
  function TreeNode({
    group,
    kids,
    open,
    dragging,
    inView,
    find,
    ctx,
  }: {
    group: PeopleGroupModel;
    kids: readonly PeopleGroupModel[];
    open: Folds;
    dragging: Dragging;
    inView: ReadonlySet<string> | undefined;
    find: PeopleBoardFind | undefined;
    ctx: BoardCtx;
  }) {
    const { axisH } = ctx;
    const bandHeight = (g: PeopleGroupModel): number =>
      bandHOf(g) +
      g.lanes.reduce((n, lane) => n + sizeOf(lane, lane.key in open, ctx.dims).h + GAP_LANES, 0);
    const bandMounted = (g: PeopleGroupModel): boolean =>
      g.lanes.length === 0 || g.lanes.some((lane) => inView === undefined || inView.has(lane.key));
    const sum = [group, ...kids].reduce((n, g) => n + bandHeight(g), 0);
    const total = group.section
      ? (foldedGroups.has(group) ? sum : Math.max(sum, SECTION_MIN_H)) + SECTION_GROOVE
      : sum;
    if (!(bandMounted(group) || kids.some(bandMounted))) return <div style={{ height: total }} />;
    // Under a section's first row; a group with no section sticks under the axis.
    const kidTop = axisH + (group.section ? bandHOf(group) : 0);
    const groups = kids.map((child) =>
      bandMounted(child) ? (
        <div
          key={child.key}
          className={s.band}
          style={labelTop(kidTop + GROUP_H)}
          data-lit={find?.groups.has(child.key) || undefined}
        >
          <GroupView
            group={child}
            folded={foldedGroups.has(child)}
            stickyTop={kidTop}
            open={open}
            dragging={draggingIn([child], dragging)}
            inView={inView}
            find={findIn([child], find)}
            ctx={ctx}
          />
        </div>
      ) : (
        <div key={child.key} style={{ height: bandHeight(child) }} />
      ),
    );
    return group.section ? (
      <SectionView
        group={group}
        folded={foldedGroups.has(group)}
        open={open}
        dragging={dragging}
        inView={inView}
        find={find}
        ctx={ctx}
      >
        {groups}
      </SectionView>
    ) : (
      <div
        className={s.band}
        style={labelTop(axisH + GROUP_H)}
        data-lit={find?.groups.has(group.key) || undefined}
      >
        <RenderCount id="Cap.Group">
          <GroupView
            group={group}
            folded={foldedGroups.has(group)}
            stickyTop={axisH}
            open={open}
            dragging={dragging}
            inView={inView}
            find={find}
            ctx={ctx}
          />
          {groups}
        </RenderCount>
      </div>
    );
  },
  (a, b) =>
    a.group === b.group &&
    a.kids.length === b.kids.length &&
    a.kids.every((k, i) => k === b.kids[i]) &&
    a.open === b.open &&
    a.dragging === b.dragging &&
    a.find === b.find &&
    a.ctx === b.ctx &&
    sameWindow(a.inView, b.inView, [a.group, ...a.kids]),
);

/**
 * The lanes of the People layout (035): a band per group, a lane per person and one per pool of unassigned items;
 * in each sprint a load meter and one or two cards, the rest behind "+N more" (a click opens the whole row). Only the
 * people, the cards and the sentences come in as props: no level or activity name is fixed here.
 */
export function PeopleBoard({
  columns,
  cadences,
  pxPerDay = PEOPLE_PX_PER_DAY,
  dates,
  now,
  corner,
  density = "normal",
  colW = 160,
  groups,
  labelWidth,
  onLabelWidth,
  teamColumn = false,
  folds = NO_FOLDS,
  onToggleFold,
  labels,
  loading,
  note,
  overText = defaultOver,
  openRows,
  onToggleRow,
  onOpen,
  onSelect,
  onDragStart,
  dragLocked = false,
  dragging,
  pending,
  moved = false,
  onEstimate,
  renderEstimate,
  overlay,
  scroller,
  find,
  frameRef,
}: PeopleBoardProps) {
  const root = useRef<HTMLDivElement>(null);
  const resizable = onLabelWidth !== undefined;
  // The sections are cells of a column left of the labels (By team and By person).
  const off = teamColumn || groups.some((g) => g.section) ? TEAM_COL_W : 0;
  const [panelWidth, setPanelWidth] = useState(() =>
    typeof window === "undefined" ? 1000 : window.innerWidth,
  );
  const [liveW, setLiveW] = useState(labelWidth ?? PINNED_MIN_W);
  // The width when no drag is on: the root's `--label-width`, which every element inherits, changes with this one only.
  const [settledW, setSettledW] = useState(liveW);
  // A new width from the page (a view switch) is taken in the same draw, not by an effect that draws again (056/D6).
  const [liveFrom, setLiveFrom] = useState(labelWidth);
  if (liveFrom !== labelWidth) {
    setLiveFrom(labelWidth);
    setLiveW(labelWidth ?? PINNED_MIN_W);
    setSettledW(labelWidth ?? PINNED_MIN_W);
  }
  // Followed whether or not the label column resizes, so a switch to a view whose column does has the width at once.
  useEffect(() => {
    if (!scroller) {
      const onResize = () => setPanelWidth(window.innerWidth);
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }
    const ro = new ResizeObserver(() => setPanelWidth(scroller.clientWidth || window.innerWidth));
    ro.observe(scroller);
    setPanelWidth(scroller.clientWidth || window.innerWidth);
    return () => ro.disconnect();
  }, [scroller]);
  /** The live width of the label column: the one every x of the board counts from. */
  // `labelWidth` is the whole pinned width (team column + labels, 051/FR-019); the label column takes what the team column leaves.
  const pinned = clampLabelWidth(
    resizable ? liveW : (labelWidth ?? PINNED_MIN_W),
    panelWidth,
    PINNED_MIN_W,
  );
  const lw = pinned - off;
  const settledLw = resizable ? clampLabelWidth(settledW, panelWidth, PINNED_MIN_W) - off : lw;
  const liveBoard = useLiveLabelWidth(lw, settledLw);
  // A card given to another person changes lane (another parent): measured from the board.
  // The groups as shown: a folded one has no lanes (056/D2: the model keeps them, so a fold does not rebuild it).
  const shownGroups = useMemo(() => withFolds(groups, folds), [groups, folds]);
  useMoveMotion(root, shownGroups, moved, { fromRoot: true });
  // The open lanes by key: the page's (a Show more changes only these), or what each lane's `open` says.
  const open = useMemo<Folds>(() => {
    if (openRows) return openRows;
    const rec: Record<string, true> = {};
    for (const g of groups) for (const lane of g.lanes) if (lane.open) rec[lane.key] = true;
    return rec;
  }, [openRows, groups]);
  const dims = DIMS[density];
  const { bands, height } = useMemo(
    () => layoutBands(shownGroups, open, dims),
    [shownGroups, open, dims],
  );
  // One virtual item per lane; the header row of its band is counted in the band's first lane.
  const flat = useMemo(() => {
    let carry = 0;
    const out: { key: string; size: number }[] = [];
    for (const { bandH, placed, after } of bands) {
      carry += bandH;
      for (const p of placed) {
        out.push({ key: p.lane.key, size: p.h + GAP_LANES + carry });
        carry = 0;
      }
      carry += after;
    }
    return out;
  }, [bands]);
  // The days of the shared axis and grid: `x` of the scale is where the model put the cells (from `dates.start`).
  const scale = useMemo(
    () =>
      dates && cadences && cadences.length > 0
        ? buildTimeScale({ from: dates.start, to: dates.end, pxPerDay })
        : undefined,
    [dates?.start, dates?.end, cadences, pxPerDay],
  );
  const axisRows = useMemo(
    () =>
      cadences
        ? rowsOfCadences(cadences, dates?.today === undefined ? {} : { today: dates.today })
        : [],
    [cadences, dates?.today],
  );
  const sprintsOf = useMemo(() => {
    const byTeam = new Map<string, readonly SprintCellSprint[]>();
    return (team: string | undefined): readonly SprintCellSprint[] => {
      if (team === undefined) return NO_SPRINTS;
      let own = byTeam.get(team);
      if (!own) byTeam.set(team, (own = rowSprintsFor(axisRows, team)));
      return own;
    };
  }, [axisRows]);
  const axisTotal = scale ? boardAxisHeight(axisRows, scale.precision) : AXIS_H;
  const virtual =
    !!scroller && !loading && !note && shouldVirtualize(flat.length, BOARD_VIRTUAL_THRESHOLD);
  const virtualizer = useVirtualizer({
    count: virtual ? flat.length : 0,
    getScrollElement: () => scroller ?? null,
    estimateSize: (i) => flat[i]?.size ?? dims.minLaneH,
    getItemKey: (i) => flat[i]?.key ?? i,
    overscan: OVERSCAN,
    scrollMargin: axisTotal,
  });
  const windowKeys = virtual
    ? virtualizer.getVirtualItems().map((v) => flat[v.index]!.key)
    : undefined;
  // The lane of the card in the hand stays, so the drag keeps its pointer target while the edges scroll.
  if (windowKeys && dragging) {
    for (const { placed } of bands) {
      for (const p of placed) {
        if ([...p.shown.values()].some((cards) => cards.some((c) => c.id === dragging.id))) {
          windowKeys.push(p.lane.key);
        }
      }
    }
  }
  // One Set while the window holds the same lanes, so the groups out of it are not drawn again by a scroll.
  const windowSig = windowKeys?.join("\n");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const inView = useMemo(() => (windowKeys ? new Set(windowKeys) : undefined), [windowSig]);
  const reduceMotion = useReducedMotion() ?? false;
  const axisH = axisTotal;
  const nowAt = now ?? (dates?.today ?? 0) + 0.5;
  const showNow =
    dates?.today !== undefined && dates.today >= dates.start && dates.today <= dates.end;
  const widest = Math.max(
    columns.length * colW,
    scale?.width ?? 0,
    ...shownGroups.flatMap((g) => [
      ...(g.meters ?? []).map((m) => m.x + m.w),
      ...g.lanes.flatMap((lane) => lane.cells.map((c) => (c.x ?? c.col * colW) + (c.w ?? colW))),
    ]),
  );
  const width = lw + widest;
  const ctx = useMemo<BoardCtx>(
    () => ({
      colW,
      daysW: widest,
      axisH,
      teamColumn,
      dims,
      reduceMotion,
      scale,
      sprintsOf,
      labels,
      overText,
      onToggleRow,
      onToggleFold,
      onOpen,
      onSelect,
      onDragStart,
      dragLocked,
      onEstimate,
      renderEstimate,
      pending,
    }),
    [
      colW,
      widest,
      axisH,
      teamColumn,
      dims,
      reduceMotion,
      scale,
      sprintsOf,
      labels,
      overText,
      onToggleRow,
      onToggleFold,
      onOpen,
      onSelect,
      onDragStart,
      dragLocked,
      onEstimate,
      renderEstimate,
      pending,
    ],
  );
  // Before the page's own layout effects, which read it.
  useLayoutEffect(() => {
    if (!frameRef) return;
    frameRef.current =
      loading || note
        ? null
        : {
            width: width + off,
            height,
            boxes: cardBoxes(bands, { off, lw, colW, dims }),
            axisH,
            headH: axisH + SECTION_LANE_H + GROUP_H,
            pinned: off + lw,
          };
  });
  if (loading) return <PlannerSkeleton label={labels.loading} />;
  if (note) {
    return (
      <div className={s.note} role="status" data-kind={note.kind}>
        <b>{note.title}</b>
        {note.text && <span>{note.text}</span>}
      </div>
    );
  }
  const vars = {
    "--label-width": `${String(settledLw)}px`,
    "--section-col": `${String(off)}px`,
    "--axis-height": `${String(axisH)}px`,
    width: width + off,
  } as CSSProperties;
  // A section (a team, By team) holds the groups after it, so its header stays on top while they scroll.
  const tree: { group: PeopleGroupModel; kids: PeopleGroupModel[] }[] = [];
  for (const { group } of bands) {
    const last = tree[tree.length - 1];
    if (!group.section && last?.group.section) last.kids.push(group);
    else tree.push({ group, kids: [] });
  }
  return (
    <div
      ref={root}
      className={s.board}
      style={vars}
      {...liveBoard}
      data-density={density}
      data-finding={find ? true : undefined}
    >
      {resizable && (
        // The column's edge, over the whole board's height and pinned at the left, as Members capacity's.
        <div className={s.edge}>
          <div className={s.edgeSpan} style={{ height: axisH + height + PAD }}>
            <LabelResizer
              width={pinned}
              defaultWidth={PINNED_MIN_W}
              minWidth={PINNED_MIN_W}
              panelWidth={panelWidth}
              onResize={setLiveW}
              onCommit={(w) => {
                setLiveW(w);
                setSettledW(w);
                onLabelWidth(w);
              }}
            />
          </div>
        </div>
      )}
      {!scale || !dates ? (
        <div className={s.axis} style={{ height: AXIS_H }}>
          <div className={s.corner} data-pinned="" style={{ width: lw + off }}>
            {corner}
          </div>
        </div>
      ) : (
        <div className={s.axisRows}>
          <BoardAxis
            scale={scale}
            rows={axisRows}
            labelWidth={lw + off}
            {...(dates.today === undefined ? {} : { today: dates.today })}
            {...(!showNow ? {} : { now: nowAt })}
            rowSlot={(row) =>
              row.teams.map((team) => <TeamBadge key={team} name={team} size="sm" />)
            }
            {...(corner ? { dateSlot: corner } : {})}
          />
        </div>
      )}
      <div className={s.body} style={{ height: height + PAD }}>
        {tree.map(({ group, kids }) => (
          <TreeNode
            key={group.key}
            group={group}
            kids={kids}
            open={openIn([group, ...kids], open)}
            dragging={draggingIn([group, ...kids], dragging)}
            inView={inView}
            find={findIn([group, ...kids], find)}
            ctx={ctx}
          />
        ))}
        {showNow && (
          // Ends at the last lane: the body has PAD below it. One line, over the header rows too.
          <div style={{ position: "absolute", top: 0, left: 0, width: 0, height }}>
            <NowLine x={off + lw + (scale?.x(nowAt) ?? 0)} lanes />
          </div>
        )}
        {overlay && (
          <div className={s.overlay}>
            {overlay({
              width: width + off,
              height,
              boxes: cardBoxes(bands, { off, lw, colW, dims }),
              axisH,
              headH: axisH + SECTION_LANE_H + GROUP_H,
              pinned: off + lw,
            })}
          </div>
        )}
      </div>
    </div>
  );
}
