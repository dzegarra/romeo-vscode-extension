import { useVirtualizer } from "@tanstack/react-virtual";
import { AnimatePresence, motion, useReducedMotion } from "motion/react-sync";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import type { Day } from "../../../core/planner/dates.ts";
import { LABEL_W, PERSON_LABEL_W, TEAM_COL_W } from "../../../core/planner/geometry.ts";
import { clampLabelWidth } from "../../../core/timeline/labelWidth.ts";
import { LabelResizer } from "../../LabelResizer.tsx";
import { teamColour } from "../../../core/cards/teamInitials.ts";
import { cx } from "../cx.ts";
import { EASE } from "../../motion.tsx";
import { useTeamEntry } from "../../teamPalette.tsx";
import { RenderCount } from "../../pageStore.ts";
import { Glyph } from "../icons.tsx";
import { LaneLabel, type LaneLabelProps } from "../LaneLabel/LaneLabel.tsx";
import { BARE_METER_WIDTH, LoadMeter, type LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import type { PlanCardCallbacks, PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { AxisDates } from "../PlannerAxis/PlannerAxis.tsx";
import { NowLine } from "../PlannerAxis/NowLine.tsx";
import { PlanCardItem } from "../PlanCardItem/PlanCardItem.tsx";
import { PlannerSkeleton } from "../PlannerSkeleton/PlannerSkeleton.tsx";
import { SprintPeople, type SprintPeopleProps } from "./SprintPeople.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { OVERSCAN, shouldVirtualize } from "../../virtual/threshold.ts";
import { useMoveMotion } from "../TeamsBoard/useMoveMotion.ts";
import s from "./PeopleBoard.module.css";

/** The cards a closed row shows in a cell; the rest are behind "+N more". */
export const CLOSED_ITEMS = 2;

const AXIS_H = 28;
/** The date row under the sprint rows: months and today (as the Release planner's). */
const DATE_H = 20;
/** The board's days run at the Capacity planner's scale: a 14-day sprint is 180 px. */
export const PEOPLE_PX_PER_WEEK = 90;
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
  /** What the label says; `action` is added by the board ("Show more", "Show less"). */
  label: Omit<LaneLabelProps, "action" | "onToggle" | "folded">;
  /** A pool of unassigned items: a quiet frame. */
  pool?: boolean;
  /** The row shows all its cards. */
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
   * Folding (051/FR-001): `onToggle` makes the header row a toggle (a click anywhere in it, Enter or Space on its label)
   * with LaneLabel's caret; `folded` shows ▸ and the group's lanes are not built (the model carries none). `folded`
   * without `onToggle`: nothing to fold, the caret's room stays so the name keeps its place.
   */
  folded?: boolean;
  onToggle?: () => void;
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

/** One row of the axis: the sprints of one cadence, led by the badges of its teams. */
export interface PeopleAxisRow {
  key: string;
  /** The teams that share the cadence (the same sprint dates): a badge each. */
  teams: readonly string[];
  columns: readonly PeopleColumn[];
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
  /** One axis row per cadence, each sprint at its own `x` and `w`: replaces the single row of `columns`. */
  axisRows?: readonly PeopleAxisRow[];
  /** The days of the axis: months and today in the date row, and the Now line down the lanes. */
  dates?: PeopleDates;
  /** The line under the axis rows in the corner ("2 teams"), where the fold icon sits. */
  axisLabel?: string;
  /** Width of a column (px). */
  colW?: number;
  groups: readonly PeopleGroupModel[];
  /** The width of the pinned label column, px (default `LABEL_W`). */
  labelWidth?: number;
  /**
   * Makes the label column resizable (By person; not with `teamColumn`): a handle in the header corner. Called with the
   * width at the end of a drag, a double-click and after the last key, so the caller can keep it.
   */
  onLabelWidth?: (width: number) => void;
  /**
   * By team (051/FR-006): each `section` group is a cell of a column (`TEAM_COL_W`) left of the labels, spanning its
   * groups, in the team colour, sticky left; its content sticks under the axis. The section's own row is the
   * "Team sprints" line (the `starts`), sticky under the axis; the groups' headers stick under it.
   */
  teamColumn?: boolean;
  labels: PeopleBoardLabels;
  /** Loading: a skeleton. */
  loading?: boolean;
  /** No release to show or no mode chosen: a note, no lanes. */
  note?: PeopleBoardNote;
  /** The days over of a cell, as text ("1.5d"); the board adds " over". */
  overText?: (meter: LoadMeterModel) => string;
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
  y: number;
  h: number;
  shown: Map<number, readonly PlanItemModel[]>;
  more: Map<number, number>;
}

/** The bands of the layout, each lane placed: pure, from the groups. */
function layoutBands(
  groups: readonly PeopleGroupModel[],
  teamColumn: boolean,
): { bands: Band[]; height: number } {
  let y = 0;
  const bands = groups.map((group): Band => {
    const top = y;
    const bandH = group.section ? (teamColumn ? SPRINTS_H : SECTION_H) : GROUP_H;
    y += bandH;
    const placed = group.lanes.map((lane) => {
      const box = place(lane, y);
      y += box.h + GAP_LANES;
      return box;
    });
    return { group, top, bandH, placed };
  });
  return { bands, height: y };
}

const defaultOver = (meter: LoadMeterModel): string =>
  `${String(Math.round((meter.planned + (meter.done ?? 0) - meter.capacity) * 10) / 10)}d`;

/**
 * A team with a team column (051/FR-006): its cell in the team colour (--t, also the tint of its rows), badge, name
 * (2 lines), people count; the content sticks under the axis. `children` are the team's rows.
 */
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

/** The room of a lane: the tallest cell (meter, cards, "+N more"). */
function place(lane: PeopleLaneModel, y: number): PlacedLane {
  const shown = new Map<number, readonly PlanItemModel[]>();
  const more = new Map<number, number>();
  let tallest = 0;
  for (const cell of lane.cells) {
    const visible = lane.open ? cell.items : cell.items.slice(0, CLOSED_ITEMS);
    const hidden = cell.items.length - visible.length;
    shown.set(cell.col, visible);
    more.set(cell.col, hidden);
    const meter = cell.meter ? METER_H + GAP : 0;
    const cards = visible.length * (ITEM_H + GAP);
    tallest = Math.max(tallest, meter + cards + (hidden > 0 ? MORE_H : 0));
  }
  return { lane, y, h: Math.max(MIN_LANE_H, PAD * 2 + tallest), shown, more };
}

/**
 * The lanes of the People layout (035): a band per group, a lane per person and one per pool of unassigned items;
 * in each sprint a load meter and one or two cards, the rest behind "+N more" (a click opens the whole row). Only the
 * people, the cards and the sentences come in as props: no level or activity name is fixed here.
 */
export function PeopleBoard({
  columns,
  axisRows,
  dates,
  axisLabel = "",
  colW = 160,
  groups,
  labelWidth,
  onLabelWidth,
  teamColumn = false,
  labels,
  loading,
  note,
  overText = defaultOver,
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
  const resizable = onLabelWidth !== undefined && !teamColumn;
  const [panelWidth, setPanelWidth] = useState(() =>
    typeof window === "undefined" ? 1000 : window.innerWidth,
  );
  const [liveW, setLiveW] = useState(labelWidth ?? LABEL_W);
  useEffect(() => setLiveW(labelWidth ?? LABEL_W), [labelWidth]);
  useEffect(() => {
    if (!resizable) return;
    if (!scroller) {
      const onResize = () => setPanelWidth(window.innerWidth);
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }
    const ro = new ResizeObserver(() => setPanelWidth(scroller.clientWidth || window.innerWidth));
    ro.observe(scroller);
    setPanelWidth(scroller.clientWidth || window.innerWidth);
    return () => ro.disconnect();
  }, [resizable, scroller]);
  /** The live width of the label column: the one every x of the board counts from. */
  const lw = resizable ? clampLabelWidth(liveW, panelWidth) : (labelWidth ?? LABEL_W);
  // A card given to another person changes lane (another parent): measured from the board.
  useMoveMotion(root, groups, moved, { fromRoot: true });
  const { bands, height } = useMemo(() => layoutBands(groups, teamColumn), [groups, teamColumn]);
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
  const axisTotal = (axisRows?.length ?? 0) > 0 ? axisRows!.length * AXIS_H + DATE_H : AXIS_H;
  const virtual = !!scroller && !loading && !note && shouldVirtualize(flat.length);
  const virtualizer = useVirtualizer({
    count: virtual ? flat.length : 0,
    getScrollElement: () => scroller ?? null,
    estimateSize: (i) => flat[i]?.size ?? MIN_LANE_H,
    getItemKey: (i) => flat[i]?.key ?? i,
    overscan: OVERSCAN,
    scrollMargin: axisTotal,
  });
  const inView = virtual
    ? new Set(virtualizer.getVirtualItems().map((v) => flat[v.index]!.key))
    : undefined;
  // The lane of the card in the hand stays, so the drag keeps its pointer target while the edges scroll.
  if (inView && dragging) {
    for (const { placed } of bands) {
      for (const p of placed) {
        if ([...p.shown.values()].some((cards) => cards.some((c) => c.id === dragging.id))) {
          inView.add(p.lane.key);
        }
      }
    }
  }
  const reduceMotion = useReducedMotion() ?? false;
  const laneTransition = { duration: reduceMotion ? 0.1 : 0.2, ease: EASE };
  const mounted = (key: string): boolean => inView === undefined || inView.has(key);
  if (loading) return <PlannerSkeleton label={labels.loading} />;
  if (note) {
    return (
      <div className={s.note} role="status" data-kind={note.kind}>
        <b>{note.title}</b>
        {note.text && <span>{note.text}</span>}
      </div>
    );
  }
  const spanEnds = [
    columns.length * colW,
    ...(axisRows ?? []).flatMap((row) =>
      row.columns.map((c, i) => (c.x ?? i * colW) + (c.w ?? colW)),
    ),
    ...groups.flatMap((g) => [
      ...(g.meters ?? []).map((m) => m.x + m.w),
      ...g.lanes.flatMap((lane) => lane.cells.map((c) => (c.x ?? c.col * colW) + (c.w ?? colW))),
    ]),
  ];
  const off = teamColumn ? TEAM_COL_W : 0;
  /** The rows of a team (labels and days); the team cell is `off` more at the left. */
  const width = lw + Math.max(...spanEnds);
  const anyOpen = groups.some((group) => group.lanes.some((lane) => lane.open));
  const hides = bands.some(({ placed }) =>
    placed.some(({ lane, more }) => !lane.open && [...more.values()].some((count) => count > 0)),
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
  const rows: readonly PeopleAxisRow[] = axisRows ?? [];
  const foldButton =
    foldMode && onFoldAll ? (
      <button
        type="button"
        className={s.fold}
        aria-label={foldLabel}
        title={foldLabel}
        onClick={() => onFoldAll(foldMode)}
      >
        <Glyph name={foldMode === "unfold" ? "unfold-level" : "fold-level"} size={14} />
      </button>
    ) : null;
  // Today in a header row (its x starts after the team column): the opaque rail covers the board's line, so it draws
  // its own piece, under its sticky label.
  const railNowX =
    dates?.today !== undefined && dates.today >= dates.start && dates.today <= dates.end
      ? lw + ((dates.today + 0.5 - dates.start) * PEOPLE_PX_PER_WEEK) / 7
      : undefined;
  /** A header row, sticky under the axis (and under its section's header), then its lanes. */
  const renderRail = ({ group, bandH }: Band, stickyTop: number): ReactNode => {
    const { onToggle, folded = false } = group;
    const sprintsLine = teamColumn && group.section;
    // By person: the caret closes the label, at its right (the name is cropped before it).
    const caretEnd = !!group.section && !teamColumn;
    const caret = onToggle ? (
      <span className={cx(s.caret, caretEnd && s.caretEnd)} aria-hidden="true">
        {folded ? "▸" : "▾"}
      </span>
    ) : (
      group.folded !== undefined && (
        <span className={cx(s.caret, caretEnd && s.caretEnd)} aria-hidden="true" />
      )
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
          onToggle && s.foldable,
        )}
        style={{ top: stickyTop, height: bandH, width }}
        {...(onToggle
          ? {
              // A click anywhere in the row, the load meters included (they only show a hover card), except real buttons and links.
              onClick: (e: MouseEvent<HTMLDivElement>) => {
                if (e.target instanceof Element && e.target.closest("button:not([data-fold]), a"))
                  return;
                onToggle();
              },
            }
          : {})}
      >
        {railNowX !== undefined && <NowLine x={railNowX} />}
        <RenderCount id="Cap.Person">
          <div
            className={cx(s.group, resizable && group.section && s.fixedLabel)}
            style={{ height: bandH - 1 }}
          >
            {onToggle ? (
              <button
                type="button"
                data-fold=""
                className={s.groupButton}
                aria-expanded={!folded}
                title="Click to fold or unfold the group"
              >
                {text}
              </button>
            ) : (
              text
            )}
            {group.action && (
              <button type="button" className={s.setActivities} onClick={group.action.onClick}>
                {group.action.text}
              </button>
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
            <RenderCount id="Cap.Meter">
              <LoadMeter
                model={
                  m.w - 2 * GAP < BARE_METER_WIDTH ? { ...m.meter, hideNumbers: true } : m.meter
                }
                size="thick"
              />
            </RenderCount>
          </div>
        ))}
      </div>
    );
  };
  const renderLanes = ({ top: bandTop, bandH, placed }: Band): ReactNode => {
    const origin = bandTop + bandH;
    const lanesH = placed.reduce((n, p) => n + p.h + GAP_LANES, 0);
    return (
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
            {placed.map(({ lane, y: top, h, shown, more }) => {
              if (!mounted(lane.key)) return null;
              const toggles = lane.open || [...more.values()].some((count) => count > 0);
              return (
                <RenderCount key={lane.key} id="Cap.Lane">
                  <motion.div
                    className={cx(
                      s.lane,
                      lane.pool && s.pool,
                      dragging?.drop?.lane === lane.key &&
                        (dragging.drop.refused ? s.dropNo : s.dropOk),
                    )}
                    initial={false}
                    animate={{ top: top - origin, height: h }}
                    transition={laneTransition}
                    data-lane={lane.key}
                    data-open={lane.open || undefined}
                  >
                    <div className={s.labels}>
                      <LaneLabel
                        {...lane.label}
                        {...(toggles && onToggleRow
                          ? {
                              action: {
                                text: lane.open ? labels.showLess : labels.showMore,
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
                      return (
                        <RenderCount key={cell.col} id="Cap.Cell">
                          <div>
                            <span
                              className={cx(
                                s.zone,
                                dragging?.drop?.lane === lane.key &&
                                  dragging.drop.col === cell.col &&
                                  s.zoneOn,
                              )}
                              style={{ left: x, width: cell.w ?? colW }}
                              data-cell={cell.col}
                              aria-hidden="true"
                            >
                              {dragging?.drop?.lane === lane.key &&
                                dragging.drop.col === cell.col && (
                                  <span className={s.dropLabel} role="status">
                                    {dragging.drop.label}
                                  </span>
                                )}
                            </span>
                            {cell.x !== undefined && cell.x > 0 && (
                              <span className={s.divider} style={{ left: x }} aria-hidden="true" />
                            )}
                            {cell.meter && (
                              <div
                                className={s.meter}
                                style={{ left: x + GAP, top: PAD, width: cardW }}
                              >
                                <RenderCount id="Cap.Meter">
                                  <LoadMeter model={cell.meter} />
                                </RenderCount>
                              </div>
                            )}
                            {cards.map((model, index) => {
                              const cardY = PAD + meterH + index * (ITEM_H + GAP);
                              return (
                                <RenderCount key={model.id} id="Cap.Card">
                                  <div
                                    className={s.item}
                                    style={{ left: x + GAP, top: cardY, width: cardW }}
                                    data-flip={`item|${String(model.id)}`}
                                  >
                                    <PlanCardItem
                                      model={{
                                        ...model,
                                        width: cardW,
                                        ...(dragging?.id === model.id ? { dragging: true } : {}),
                                        ...(pending?.has(model.id)
                                          ? { pending: "move" as const, spinner: true }
                                          : {}),
                                      }}
                                      {...(onOpen ? { onOpen } : {})}
                                      {...(onSelect ? { onSelect } : {})}
                                      {...(onDragStart ? { onDragStart } : {})}
                                      {...(onEstimate ? { onEstimate } : {})}
                                      {...(renderEstimate
                                        ? { estimateEditor: renderEstimate(model.id) }
                                        : {})}
                                    />
                                  </div>
                                </RenderCount>
                              );
                            })}
                            {hidden > 0 && (
                              <div
                                className={s.moreSlot}
                                style={{
                                  left: x + GAP,
                                  top: PAD + meterH + cards.length * (ITEM_H + GAP),
                                }}
                              >
                                <button
                                  type="button"
                                  className={cx(s.more, over && s.over)}
                                  title={labels.moreTip}
                                  onClick={() => onToggleRow?.(lane.key)}
                                >
                                  {labels.more(
                                    hidden,
                                    over && cell.meter ? overText(cell.meter) : undefined,
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        </RenderCount>
                      );
                    })}
                  </motion.div>
                </RenderCount>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    );
  };
  // A section (a team, By team) holds the groups after it, so its header stays on top while they scroll.
  const tree: { band: Band; children: Band[] }[] = [];
  for (const band of bands) {
    const last = tree[tree.length - 1];
    if (!band.group.section && last?.band.group.section) last.children.push(band);
    else tree.push({ band, children: [] });
  }
  const bandHeight = ({ bandH, placed }: Band): number =>
    bandH + placed.reduce((n, p) => n + p.h + GAP_LANES, 0);
  const bandMounted = ({ placed }: Band): boolean =>
    placed.length === 0 || placed.some((p) => mounted(p.lane.key));
  const axisH = rows.length > 0 ? rows.length * AXIS_H + DATE_H : AXIS_H;
  /** The section's row, its own lanes and the groups after it. */
  const renderRows = (band: Band, children: Band[]): ReactNode => (
    <>
      {renderRail(band, axisH)}
      {renderLanes(band)}
      {children.map((child) =>
        bandMounted(child) ? (
          <div key={child.group.key} className={s.band}>
            {renderRail(child, axisH + band.bandH)}
            {renderLanes(child)}
          </div>
        ) : (
          <div key={child.group.key} style={{ height: bandHeight(child) }} />
        ),
      )}
    </>
  );
  return (
    <div ref={root} className={s.board} style={vars}>
      {resizable && (
        // The column's edge, over the whole board's height and pinned at the left, as Members capacity's.
        <div className={s.edge}>
          <div className={s.edgeSpan} style={{ height: axisH + height + PAD }}>
            <LabelResizer
              width={lw}
              defaultWidth={PERSON_LABEL_W}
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
      {rows.length === 0 ? (
        <div className={s.axis} style={{ height: AXIS_H }}>
          <div className={s.corner} style={{ width: lw + off }}>
            {foldButton}
          </div>
          {columns.map((column) => (
            <div key={column.key} className={s.column} style={{ width: colW }}>
              {column.label}
            </div>
          ))}
        </div>
      ) : (
        <div className={s.axisRows}>
          {rows.map((row) => (
            <div key={row.key} className={s.axis} style={{ height: AXIS_H }}>
              <div className={cx(s.corner, s.badges)} style={{ width: lw + off }}>
                {row.teams.map((team) => (
                  <TeamBadge key={team} name={team} size="sm" />
                ))}
              </div>
              <div className={s.span} style={{ width: width - lw }}>
                {row.columns.map((column, i) => (
                  <div
                    key={column.key}
                    className={cx(s.column, s.sprint, column.current && s.current)}
                    style={{ left: column.x ?? i * colW, width: column.w ?? colW }}
                  >
                    <b>{column.label}</b>
                    {column.sub && <span>{column.sub}</span>}
                  </div>
                ))}
              </div>
            </div>
          ))}
          <div className={cx(s.axis, s.dateRow)} style={{ height: DATE_H }}>
            <div className={s.corner} style={{ width: lw + off }}>
              <span className={s.axisLabel}>{axisLabel}</span>
              <span className={s.cornerFold}>{foldButton}</span>
            </div>
            {dates && (
              <AxisDates
                releaseStart={dates.start}
                releaseEnd={dates.end}
                pxPerWeek={PEOPLE_PX_PER_WEEK}
                mondays={false}
                {...(dates.today === undefined ? {} : { today: dates.today })}
              />
            )}
          </div>
        </div>
      )}
      <div className={s.body} style={{ height: height + PAD }}>
        {tree.map(({ band, children }) =>
          bandMounted(band) || children.some(bandMounted) ? (
            teamColumn && band.group.section ? (
              <TeamBand
                key={band.group.key}
                group={band.group}
                stickyTop={axisH}
                short={[band, ...children].reduce((n, b) => n + bandHeight(b), 0) < SHORT_TEAM_H}
                width={width}
              >
                {renderRows(band, children)}
              </TeamBand>
            ) : (
              <div key={band.group.key} className={s.band}>
                <RenderCount id="Cap.Group">{renderRows(band, children)}</RenderCount>
              </div>
            )
          ) : (
            <div
              key={band.group.key}
              style={{ height: [band, ...children].reduce((n, b) => n + bandHeight(b), 0) }}
            />
          ),
        )}
        {dates?.today !== undefined && dates.today >= dates.start && dates.today <= dates.end && (
          // Ends at the last lane: the body has PAD below it. The header rows draw their own piece (renderRail).
          <div style={{ position: "absolute", top: 0, left: 0, width: 0, height }}>
            <NowLine
              x={off + lw + ((dates.today + 0.5 - dates.start) * PEOPLE_PX_PER_WEEK) / 7}
              overCards
            />
          </div>
        )}
        {overlay && (
          <div className={s.overlay}>{overlay({ width: width + off, height, boxes })}</div>
        )}
      </div>
    </div>
  );
}
