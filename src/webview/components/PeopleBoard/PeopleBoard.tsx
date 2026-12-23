import { useVirtualizer } from "@tanstack/react-virtual";
import { AnimatePresence, motion, useReducedMotion } from "motion/react-sync";
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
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
import { cx } from "../cx.ts";
import { EASE } from "../../motion.tsx";
import { useTeamEntry } from "../../teamPalette.tsx";
import { RenderCount } from "../../pageStore.ts";
import { LaneLabel, type LaneLabelProps } from "../LaneLabel/LaneLabel.tsx";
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
/** Every header row (a team, an activity group, a person): one height, its content centred. */
const GROUP_H = 32;
/** A section's header row (a team By team, a person By person): taller, on a tint. */
const SECTION_H = 40;
/** The "Team sprints" line of a team cell (the section's row with a team column, 051/FR-006). */
const SPRINTS_H = 24;
/** A team shorter than this shows its badge and count on one line, no name (the badge's tooltip has it). */
const SHORT_TEAM_H = 96;
const PAD = 8;
const METER_H = 16;
const ITEM_H = 46;
const GAP = 4;
const MORE_H = 18;
const MIN_LANE_H = 72;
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

export interface PeopleLaneModel {
  key: string;
  /** The team of the lane: the grid draws the sprints of its cadence behind it. */
  team?: string;
  /** What the label says; `action` is added by the board ("Show more", "Show less"). */
  label: Omit<LaneLabelProps, "action" | "onToggle" | "folded">;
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
  /**
   * A section whose lanes show only while the board's `revealed` has its key (056/T025): the header action reads
   * `hide` while they show, `show` while not. The model carries the lanes whatever the state, so a toggle never
   * rebuilds it.
   */
  reveal?: { show: string; hide: string; onClick: () => void };
  /**
   * Folding (051/FR-001): the key of the group in the board's `folds` makes the header row a toggle (a click anywhere
   * in it, Enter or Space on its label) with LaneLabel's caret; while the key is in `folds` the caret shows ▸ and the
   * board draws none of the group's lanes (the model carries them whatever the folds, so a fold never rebuilds it).
   * `null`: nothing to fold, the caret's room stays so the name keeps its place.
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
  foldAll: string;
  unfoldAll?: string;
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
  /** The line under the axis rows in the corner ("2 teams"), where the fold icon sits. */
  axisLabel?: string;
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
  /** The keys of the groups with a `reveal` whose lanes show (056/T025). Without it, none does. */
  revealed?: Readonly<Record<string, true>>;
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
  /**
   * The icon in the corner of the axis: it unfolds every row while one hides cards, folds them all when none does and
   * some is open; with nothing to do it is not drawn.
   */
  onFoldAll?: (mode: "unfold" | "fold") => void;
  onOpen?: PlanCardCallbacks["onOpen"];
  onSelect?: PlanCardCallbacks["onSelect"];
  /** A card can be dragged (the plan is unlocked): the pointer went down on it. */
  onDragStart?: PlanCardCallbacks["onDragStart"];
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
}

/** The pixels of the board, for the layer drawn over it. */
export interface PeopleFrame {
  width: number;
  height: number;
  /** Boxes of the cards drawn, by work item id (a card in two cells: the last). */
  boxes: ReadonlyMap<number, { x: number; y: number; w: number; h: number }>;
}

interface Band {
  group: PeopleGroupModel;
  /** Its header row's y in the body. */
  top: number;
  bandH: number;
  placed: PlacedLane[];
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
/** A `reveal` section as shown: [closed (no lanes, "Show"), open ("Hide")], one object each per group. */
const revealOf = new WeakMap<PeopleGroupModel, [PeopleGroupModel, PeopleGroupModel]>();
function withFolds(
  groups: readonly PeopleGroupModel[],
  folds: Folds,
  revealed: Folds,
): PeopleGroupModel[] {
  return groups.map((group) => {
    const { reveal } = group;
    if (reveal) {
      let pair = revealOf.get(group);
      if (!pair) {
        const { reveal: _, ...rest } = group;
        pair = [
          { ...rest, lanes: [], action: { text: reveal.show, onClick: reveal.onClick } },
          { ...rest, action: { text: reveal.hide, onClick: reveal.onClick } },
        ];
        revealOf.set(group, pair);
      }
      return group.key in revealed ? pair[1] : pair[0];
    }
    if (typeof group.fold !== "string" || !(group.fold in folds)) return group;
    let folded = foldedOf.get(group);
    if (!folded) {
      folded = { ...group, lanes: [] };
      foldedOf.set(group, folded);
      foldedGroups.add(folded);
    }
    return folded;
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

const bandHOf = (group: PeopleGroupModel, teamColumn: boolean): number =>
  group.section ? (teamColumn ? SPRINTS_H : SECTION_H) : GROUP_H;

/** The lanes of a group placed from `y`: pure. */
function placeLanes(lanes: readonly PeopleLaneModel[], y0: number, open: Folds): PlacedLane[] {
  let y = y0;
  return lanes.map((lane) => {
    const box = place(lane, y, lane.key in open);
    y += box.h + GAP_LANES;
    return box;
  });
}

/** The bands of the layout, each lane placed: pure, from the groups. */
function layoutBands(
  groups: readonly PeopleGroupModel[],
  teamColumn: boolean,
  open: Folds,
): { bands: Band[]; height: number } {
  let y = 0;
  const bands = groups.map((group): Band => {
    const top = y;
    const bandH = bandHOf(group, teamColumn);
    y += bandH;
    const placed = placeLanes(group.lanes, y, open);
    for (const p of placed) y = p.y + p.h + GAP_LANES;
    return { group, top, bandH, placed };
  });
  return { bands, height: y };
}

const defaultOver = (meter: LoadMeterModel): string =>
  `${String(Math.round((meter.planned + (meter.done ?? 0) - meter.capacity) * 10) / 10)}d`;

/** What every group, lane and card of the board shares: one object, rebuilt only when one of these changes. */
interface BoardCtx {
  lw: number;
  colW: number;
  width: number;
  /** The height of the axis: where the headers stick. */
  axisH: number;
  teamColumn: boolean;
  resizable: boolean;
  reduceMotion: boolean;
  railNowX: number | undefined;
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
  onEstimate: ((id: number) => void) | undefined;
  renderEstimate: ((id: number) => ReactNode) | undefined;
  pending: ReadonlySet<number> | undefined;
}

type Dragging = { id: number; drop?: PeopleDrop } | undefined;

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

/** A team's cell with its rows (051/FR-006): its cell in the team colour (--t), badge, name, people count. */
function TeamBand({
  group,
  stickyTop,
  short,
  width,
  children,
}: {
  group: PeopleGroupModel;
  stickyTop: number;
  short: boolean;
  width: number;
  children: ReactNode;
}) {
  const entry = useTeamEntry(group.name);
  const index = entry?.colour ?? teamColour(group.name);
  const colour = entry?.override ?? `var(--team-${String(index)})`;
  return (
    <RenderCount id="Cap.Group">
      <div
        className={cx(s.band, s.teamBand)}
        style={{ "--t": colour } as CSSProperties}
        data-team={group.name}
      >
        <div className={s.teamCell}>
          <div className={cx(s.teamInner, short && s.teamShort)} style={{ top: stickyTop }}>
            <TeamBadge name={group.name} size="md" />
            {!short && <span className={s.teamName}>{group.name}</span>}
            {group.sub && <span className={s.teamCount}>{group.sub}</span>}
          </div>
        </div>
        <div className={s.teamRows} style={{ width }}>
          {children}
        </div>
      </div>
    </RenderCount>
  );
}

/** The room of a lane: the tallest cell (meter, cards, "+N more"); one result per lane, whatever its place. */
interface LaneSize {
  h: number;
  shown: Map<number, readonly PlanItemModel[]>;
  more: Map<number, number>;
}
const sizes = new WeakMap<PeopleLaneModel, [closed?: LaneSize, open?: LaneSize]>();
function sizeOf(lane: PeopleLaneModel, open: boolean): LaneSize {
  const pair = sizes.get(lane) ?? [];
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
    const cards = visible.length * (ITEM_H + GAP);
    tallest = Math.max(tallest, meter + cards + (hidden > 0 ? MORE_H : 0));
  }
  const size = { h: Math.max(MIN_LANE_H, PAD * 2 + tallest), shown, more };
  pair[open ? 1 : 0] = size;
  sizes.set(lane, pair);
  return size;
}
function place(lane: PeopleLaneModel, y: number, open: boolean): PlacedLane {
  return { lane, open, y, ...sizeOf(lane, open) };
}

/** A card of a cell: drawn again only when its own model, place or state changes. */
const CardSlot = memo(function CardSlot({
  model,
  left,
  top,
  width,
  dragging,
  pending,
  ctx,
}: {
  model: PlanItemModel;
  left: number;
  top: number;
  width: number;
  dragging: boolean;
  pending: boolean;
  ctx: BoardCtx;
}) {
  const { onOpen, onSelect, onDragStart, onEstimate, renderEstimate } = ctx;
  return (
    <RenderCount id="Cap.Card">
      <div className={s.item} style={{ left, top, width }} data-flip={`item|${String(model.id)}`}>
        <PlanCardItem
          model={{
            ...model,
            width,
            ...(dragging ? { dragging: true } : {}),
            ...(pending ? { pending: "move" as const, spinner: true } : {}),
          }}
          {...(onOpen ? { onOpen } : {})}
          {...(onSelect ? { onSelect } : {})}
          {...(onDragStart ? { onDragStart } : {})}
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
    >
      <LaneBody
        lane={lane}
        open={open}
        h={h}
        shown={shown}
        more={more}
        drop={drop}
        dragId={dragId}
        ctx={ctx}
      />
    </motion.div>
  );
});

/** A lane's label and cells; drawn again only when its model, open state or drop state changes. */
const LaneBody = memo(function LaneBody({
  lane,
  open,
  h,
  shown,
  more,
  drop,
  dragId,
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
  ctx: BoardCtx;
}) {
  const { lw, colW, labels, onToggleRow, overText, pending, scale, sprintsOf } = ctx;
  const toggles = open || [...more.values()].some((count) => count > 0);
  return (
    <RenderCount id="Cap.Lane">
      <>
        {scale && (
          // The days of the lane on the shared scale: lines, and the sprints of the lane's team (their starts, hatching, gaps).
          <div className={s.grid} style={{ left: lw, width: scale.width }}>
            <BoardGrid
              scale={scale}
              height={h}
              currentSprint
              rowsBands={[{ top: 0, height: h, sprints: sprintsOf(lane.team) }]}
            />
          </div>
        )}
        <div className={s.labels}>
          <LaneLabel
            {...lane.label}
            {...(toggles && onToggleRow
              ? {
                  action: {
                    text: open ? labels.showLess : labels.showMore,
                    onClick: () => onToggleRow(lane.key),
                  },
                }
              : {})}
          />
        </div>
        {lane.cells.map((cell) => {
          const x = lw + (cell.x ?? cell.col * colW);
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
                    <span className={s.dropLabel} role="status">
                      {drop.label}
                    </span>
                  )}
                </span>
                {cell.meter && (
                  <div className={s.meter} style={{ left: x + GAP, top: PAD, width: cardW }}>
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
                    top={PAD + meterH + index * (ITEM_H + GAP)}
                    width={cardW}
                    dragging={dragId === model.id}
                    pending={pending?.has(model.id) ?? false}
                    ctx={ctx}
                  />
                ))}
                {hidden > 0 && (
                  <div
                    className={s.moreSlot}
                    style={{
                      left: x + GAP,
                      top: PAD + meterH + cards.length * (ITEM_H + GAP),
                    }}
                  >
                    <Button
                      variant="ghost"
                      compact
                      title={labels.moreTip}
                      onClick={() => onToggleRow?.(lane.key)}
                    >
                      <span className={cx(over && s.over)}>
                        {labels.more(hidden, over && cell.meter ? overText(cell.meter) : undefined)}
                      </span>
                    </Button>
                  </div>
                )}
              </div>
            </RenderCount>
          );
        })}
      </>
    </RenderCount>
  );
});

/** A group's header row, sticky under the axis (and under its section's header). */
const GroupRail = memo(function GroupRail({
  group,
  folded,
  stickyTop,
  ctx,
}: {
  group: PeopleGroupModel;
  folded: boolean;
  stickyTop: number;
  ctx: BoardCtx;
}) {
  const { lw, width, labels, teamColumn, resizable, railNowX, onToggleFold } = ctx;
  const bandH = bandHOf(group, teamColumn);
  const { fold } = group;
  const sprintsLine = teamColumn && group.section;
  // By person: the caret closes the label, at its right (the name is cropped before it).
  const caretEnd = !!group.section && !teamColumn;
  const caret =
    typeof fold === "string" ? (
      <span className={cx(s.caret, caretEnd && s.caretEnd)} aria-hidden="true">
        {folded ? "▸" : "▾"}
      </span>
    ) : (
      fold === null && <span className={cx(s.caret, caretEnd && s.caretEnd)} aria-hidden="true" />
    );
  const text = sprintsLine ? (
    <span className={s.sprintsLabel}>{labels.teamSprints ?? "Team sprints"}</span>
  ) : (
    <>
      {!caretEnd && caret}
      {group.lead}
      <span className={cx(s.groupName, group.warn && s.warn)}>{group.name}</span>
      {group.sub && <span className={s.groupSub}>{group.sub}</span>}
      {caretEnd && caret}
    </>
  );
  return (
    <div
      className={cx(
        s.rail,
        group.section && s.sectionRow,
        sprintsLine && s.sprintsRow,
        typeof fold === "string" && s.foldable,
      )}
      style={{ top: stickyTop, height: bandH, width }}
      {...(typeof fold === "string"
        ? {
            // A click anywhere in the row, the load meters included (they only show a hover card), except real buttons and links.
            onClick: (e: MouseEvent<HTMLDivElement>) => {
              if (e.target instanceof Element && e.target.closest("button:not([data-fold]), a"))
                return;
              onToggleFold?.(fold);
            },
          }
        : {})}
    >
      {railNowX !== undefined && <NowLine x={railNowX} />}
      <RenderCount id="Cap.Person">
        <div
          className={cx(s.group, resizable && !teamColumn && group.section && s.fixedLabel)}
          style={{ height: bandH - 1 }}
        >
          {typeof fold === "string" ? (
            <Button
              variant="raw"
              inline
              data-fold=""
              folds={folded ? "closed" : "open"}
              title="Click to fold or unfold the group"
            >
              <span className={s.groupButton}>{text}</span>
            </Button>
          ) : (
            text
          )}
          {group.action && (
            <span className={s.setActivities}>
              <Button compact onClick={group.action.onClick}>
                {group.action.text}
              </Button>
            </span>
          )}
        </div>
      </RenderCount>
      {group.starts?.map((st) => (
        <span
          key={st.key}
          className={cx(s.start, st.w !== undefined && s.startBox)}
          style={{
            left: lw + st.x + (st.w === undefined ? GAP : 0),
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
        <div key={m.key} className={s.bar} style={{ left: lw + m.x + GAP, width: m.w - 2 * GAP }}>
          <RailMeter meter={m.meter} bare={m.w - 2 * GAP < BARE_METER_WIDTH} />
        </div>
      ))}
    </div>
  );
});

/** One group: its header row, then its lanes. */
const GroupView = memo(
  function GroupView({
    group,
    folded,
    stickyTop,
    open,
    dragging,
    inView,
    ctx,
  }: {
    group: PeopleGroupModel;
    folded: boolean;
    stickyTop: number;
    open: Folds;
    dragging: Dragging;
    inView: ReadonlySet<string> | undefined;
    ctx: BoardCtx;
  }) {
    const { reduceMotion } = ctx;
    const placed = useMemo(() => placeLanes(group.lanes, 0, open), [group, open]);
    const lanesH = placed.reduce((n, p) => n + p.h + GAP_LANES, 0);
    const mounted = (key: string): boolean => inView === undefined || inView.has(key);
    return (
      <>
        <GroupRail group={group} folded={folded} stickyTop={stickyTop} ctx={ctx} />
        <AnimatePresence initial={false} presenceAffectsLayout={false}>
          {placed.length > 0 && (
            <motion.div
              key="lanes"
              className={s.lanes}
              initial={{ height: 0 }}
              animate={{ height: lanesH }}
              exit={{ height: 0 }}
              transition={{ duration: reduceMotion ? 0.1 : 0.2, ease: EASE }}
              // clip, not hidden: the sticky label column must keep its horizontal scroll parent
              style={{ overflow: "clip" }}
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
                    ctx={ctx}
                  />
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  },
  (a, b) =>
    a.group === b.group &&
    a.folded === b.folded &&
    a.stickyTop === b.stickyTop &&
    a.open === b.open &&
    a.dragging === b.dragging &&
    a.ctx === b.ctx &&
    sameWindow(a.inView, b.inView, [a.group]),
);

/** A section (a team, By team) holds the groups after it, so its header stays on top while they scroll. */
const TreeNode = memo(
  function TreeNode({
    group,
    kids,
    open,
    dragging,
    inView,
    ctx,
  }: {
    group: PeopleGroupModel;
    kids: readonly PeopleGroupModel[];
    open: Folds;
    dragging: Dragging;
    inView: ReadonlySet<string> | undefined;
    ctx: BoardCtx;
  }) {
    const { teamColumn, axisH, width } = ctx;
    const bandHeight = (g: PeopleGroupModel): number =>
      bandHOf(g, teamColumn) +
      g.lanes.reduce((n, lane) => n + sizeOf(lane, lane.key in open).h + GAP_LANES, 0);
    const bandMounted = (g: PeopleGroupModel): boolean =>
      g.lanes.length === 0 || g.lanes.some((lane) => inView === undefined || inView.has(lane.key));
    const total = [group, ...kids].reduce((n, g) => n + bandHeight(g), 0);
    if (!(bandMounted(group) || kids.some(bandMounted))) return <div style={{ height: total }} />;
    const rows = (
      <>
        <GroupView
          group={group}
          folded={foldedGroups.has(group)}
          stickyTop={axisH}
          open={open}
          dragging={dragging}
          inView={inView}
          ctx={ctx}
        />
        {kids.map((child) =>
          bandMounted(child) ? (
            <div key={child.key} className={s.band}>
              <GroupView
                group={child}
                folded={foldedGroups.has(child)}
                stickyTop={axisH + bandHOf(group, teamColumn)}
                open={open}
                dragging={dragging}
                inView={inView}
                ctx={ctx}
              />
            </div>
          ) : (
            <div key={child.key} style={{ height: bandHeight(child) }} />
          ),
        )}
      </>
    );
    return teamColumn && group.section ? (
      <TeamBand group={group} stickyTop={axisH} short={total < SHORT_TEAM_H} width={width}>
        {rows}
      </TeamBand>
    ) : (
      <div className={s.band}>
        <RenderCount id="Cap.Group">{rows}</RenderCount>
      </div>
    );
  },
  (a, b) =>
    a.group === b.group &&
    a.kids.length === b.kids.length &&
    a.kids.every((k, i) => k === b.kids[i]) &&
    a.open === b.open &&
    a.dragging === b.dragging &&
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
  axisLabel = "",
  colW = 160,
  groups,
  labelWidth,
  onLabelWidth,
  teamColumn = false,
  folds = NO_FOLDS,
  revealed = NO_FOLDS,
  onToggleFold,
  labels,
  loading,
  note,
  overText = defaultOver,
  openRows,
  onToggleRow,
  onFoldAll,
  onOpen,
  onSelect,
  onDragStart,
  dragging,
  pending,
  moved = false,
  onEstimate,
  renderEstimate,
  overlay,
  scroller,
}: PeopleBoardProps) {
  const root = useRef<HTMLDivElement>(null);
  const resizable = onLabelWidth !== undefined;
  const off = teamColumn ? TEAM_COL_W : 0;
  const [panelWidth, setPanelWidth] = useState(() =>
    typeof window === "undefined" ? 1000 : window.innerWidth,
  );
  const [liveW, setLiveW] = useState(labelWidth ?? PINNED_MIN_W);
  // A new width from the page (a view switch) is taken in the same draw, not by an effect that draws again (056/D6).
  const [liveFrom, setLiveFrom] = useState(labelWidth);
  if (liveFrom !== labelWidth) {
    setLiveFrom(labelWidth);
    setLiveW(labelWidth ?? PINNED_MIN_W);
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
  // A card given to another person changes lane (another parent): measured from the board.
  // The groups as shown: a folded one has no lanes (056/D2: the model keeps them, so a fold does not rebuild it).
  const shownGroups = useMemo(() => withFolds(groups, folds, revealed), [groups, folds, revealed]);
  useMoveMotion(root, shownGroups, moved, { fromRoot: true });
  // The open lanes by key: the page's (a Show more changes only these), or what each lane's `open` says.
  const open = useMemo<Folds>(() => {
    if (openRows) return openRows;
    const rec: Record<string, true> = {};
    for (const g of groups) for (const lane of g.lanes) if (lane.open) rec[lane.key] = true;
    return rec;
  }, [openRows, groups]);
  const { bands, height } = useMemo(
    () => layoutBands(shownGroups, teamColumn, open),
    [shownGroups, teamColumn, open],
  );
  // One virtual item per lane; the header row of its band is counted in the band's first lane.
  const flat = useMemo(() => {
    let carry = 0;
    const out: { key: string; size: number }[] = [];
    for (const { bandH, placed } of bands) {
      carry += bandH;
      for (const p of placed) {
        out.push({ key: p.lane.key, size: p.h + GAP_LANES + carry });
        carry = 0;
      }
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
    estimateSize: (i) => flat[i]?.size ?? MIN_LANE_H,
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
  const railNowX =
    dates?.today !== undefined && dates.today >= dates.start && dates.today <= dates.end
      ? lw + (scale?.x(nowAt) ?? (nowAt - dates.start) * pxPerDay)
      : undefined;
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
      lw,
      colW,
      width,
      axisH,
      teamColumn,
      resizable,
      reduceMotion,
      railNowX,
      scale,
      sprintsOf,
      labels,
      overText,
      onToggleRow,
      onToggleFold,
      onOpen,
      onSelect,
      onDragStart,
      onEstimate,
      renderEstimate,
      pending,
    }),
    [
      lw,
      colW,
      width,
      axisH,
      teamColumn,
      resizable,
      reduceMotion,
      railNowX,
      scale,
      sprintsOf,
      labels,
      overText,
      onToggleRow,
      onToggleFold,
      onOpen,
      onSelect,
      onDragStart,
      onEstimate,
      renderEstimate,
      pending,
    ],
  );
  if (loading) return <PlannerSkeleton label={labels.loading} />;
  if (note) {
    return (
      <div className={s.note} role="status" data-kind={note.kind}>
        <b>{note.title}</b>
        {note.text && <span>{note.text}</span>}
      </div>
    );
  }
  const anyOpen = bands.some(({ placed }) => placed.some((p) => p.open));
  const hides = bands.some(({ placed }) =>
    placed.some(
      ({ open: isOpen, more }) => !isOpen && [...more.values()].some((count) => count > 0),
    ),
  );
  const foldMode = hides ? "unfold" : anyOpen ? "fold" : undefined;
  const foldLabel = foldMode === "unfold" ? (labels.unfoldAll ?? "Unfold all") : labels.foldAll;
  const boxes = new Map<number, { x: number; y: number; w: number; h: number }>();
  // From the layout, not from what is mounted: an arrow to a card that is not drawn still has its place.
  for (const { placed } of bands) {
    for (const { lane, y: top, shown } of placed) {
      for (const cell of lane.cells) {
        const x = lw + (cell.x ?? cell.col * colW);
        const cardW = (cell.w ?? colW) - 2 * GAP;
        const meterH = cell.meter ? METER_H + GAP : 0;
        (shown.get(cell.col) ?? []).forEach((model, index) => {
          boxes.set(model.id, {
            x: off + x + GAP,
            y: top + PAD + meterH + index * (ITEM_H + GAP),
            w: cardW,
            h: ITEM_H,
          });
        });
      }
    }
  }
  const vars = {
    "--label-width": `${String(lw)}px`,
    "--axis-height": `${String(AXIS_H)}px`,
    "--team-col": `${String(off)}px`,
    width: width + off,
  } as CSSProperties;
  const foldButton =
    foldMode && onFoldAll ? (
      <Button
        variant="icon"
        compact
        label={foldLabel}
        icon={foldMode === "unfold" ? "unfold-level" : "fold-level"}
        onClick={() => onFoldAll(foldMode)}
      />
    ) : null;
  // A section (a team, By team) holds the groups after it, so its header stays on top while they scroll.
  const tree: { group: PeopleGroupModel; kids: PeopleGroupModel[] }[] = [];
  for (const { group } of bands) {
    const last = tree[tree.length - 1];
    if (!group.section && last?.group.section) last.kids.push(group);
    else tree.push({ group, kids: [] });
  }
  return (
    <div ref={root} className={s.board} style={vars}>
      {resizable && (
        // The column's edge, over the whole board's height and pinned at the left, as Members capacity's.
        <div className={s.edge} style={{ ["--label-width" as string]: `${String(pinned)}px` }}>
          <div className={s.edgeSpan} style={{ height: axisH + height + PAD }}>
            <LabelResizer
              width={pinned}
              defaultWidth={PINNED_MIN_W}
              minWidth={PINNED_MIN_W}
              panelWidth={panelWidth}
              onResize={setLiveW}
              onCommit={(w) => {
                setLiveW(w);
                onLabelWidth(w);
              }}
            />
          </div>
        </div>
      )}
      {!scale || !dates ? (
        <div className={s.axis} style={{ height: AXIS_H }}>
          <div className={s.corner} style={{ width: lw + off }}>
            {foldButton}
          </div>
        </div>
      ) : (
        <div className={s.axisRows}>
          <BoardAxis
            scale={scale}
            rows={axisRows}
            labelWidth={lw + off}
            {...(dates.today === undefined ? {} : { today: dates.today })}
            {...(railNowX === undefined || dates.today === undefined ? {} : { now: nowAt })}
            rowSlot={(row) =>
              row.teams.map((team) => <TeamBadge key={team} name={team} size="sm" />)
            }
            dateSlot={
              <>
                <span className={s.axisLabel}>{axisLabel}</span>
                <span className={s.cornerFold}>{foldButton}</span>
              </>
            }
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
            dragging={dragging}
            inView={inView}
            ctx={ctx}
          />
        ))}
        {dates?.today !== undefined && dates.today >= dates.start && dates.today <= dates.end && (
          // Ends at the last lane: the body has PAD below it. The header rows draw their own piece (GroupView).
          <div style={{ position: "absolute", top: 0, left: 0, width: 0, height }}>
            <NowLine x={off + lw + (scale?.x(nowAt) ?? 0)} overCards />
          </div>
        )}
        {overlay && (
          <div className={s.overlay}>{overlay({ width: width + off, height, boxes })}</div>
        )}
      </div>
    </div>
  );
}
