import type { CSSProperties, ReactNode } from "react";
import { LABEL_W } from "../../../core/planner/geometry.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { LaneLabel, type LaneLabelProps } from "../LaneLabel/LaneLabel.tsx";
import { BARE_METER_WIDTH, LoadMeter, type LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import type { PlanCardCallbacks, PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { PlanCardItem } from "../PlanCardItem/PlanCardItem.tsx";
import { PlannerSkeleton } from "../PlannerSkeleton/PlannerSkeleton.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import s from "./PeopleBoard.module.css";

/** The cards a closed row shows in a cell; the rest are behind "+N more". */
export const CLOSED_ITEMS = 2;

const AXIS_H = 28;
const GROUP_H = 22;
/** A band that carries aggregate bars (a skill group, a person): room for the thick bar. */
const GROUP_BAR_H = 34;
const PAD = 8;
const METER_H = 16;
const ITEM_H = 46;
const GAP = 4;
const MORE_H = 18;
const MIN_LANE_H = 72;
const GAP_LANES = 6;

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
  /** The name in amber (a group of people with no skill). */
  warn?: boolean;
  action?: { text: string; onClick: () => void };
  /** Left of the name: an avatar or a team badge. */
  lead?: ReactNode;
  /** The aggregate bars (thick) of the band, each over the span `x`, `w` (px from the end of the label). */
  meters?: readonly { key: string; x: number; w: number; meter: LoadMeterModel }[];
  /** The sprint names of a team's header, at the start of each sprint (px from the end of the label). */
  starts?: readonly { key: string; x: number; label: string }[];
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

/** One row of the axis: the sprints of one cadence, led by the badge of its first team. */
export interface PeopleAxisRow {
  key: string;
  /** The team whose badge leads the row. */
  team: string;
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
  loading: string;
}

/** What the board draws in place of its lanes. */
export interface PeopleBoardNote {
  kind: "empty" | "noMode";
  title: string;
  text?: string;
}

export interface PeopleBoardProps {
  /** The sprints, in order: one column each. */
  columns: readonly { key: string; label: string }[];
  /** One axis row per cadence, each sprint at its own `x` and `w`: replaces the single row of `columns`. */
  axisRows?: readonly PeopleAxisRow[];
  /** The line under the axis rows in the corner ("2 teams"), where the fold icon sits. */
  axisLabel?: string;
  /** Width of a column (px). */
  colW?: number;
  groups: readonly PeopleGroupModel[];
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
  /**
   * Hook-in point of the arrows (and anything else drawn over the cards): it gets the size of the board in pixels
   * and the box of every card by id, in the same pixels, and returns a layer drawn over the cards.
   */
  overlay?: (frame: PeopleFrame) => ReactNode;
}

/** The pixels of the board, for the layer drawn over it. */
export interface PeopleFrame {
  width: number;
  height: number;
  /** Boxes of the cards drawn, by work item id (a card in two cells: the last). */
  boxes: ReadonlyMap<number, { x: number; y: number; w: number; h: number }>;
}

interface PlacedLane {
  lane: PeopleLaneModel;
  y: number;
  h: number;
  shown: Map<number, readonly PlanItemModel[]>;
  more: Map<number, number>;
}

const defaultOver = (meter: LoadMeterModel): string =>
  `${String(Math.round((meter.planned - meter.capacity) * 10) / 10)}d`;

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
 * people, the cards and the sentences come in as props: no level or skill name is fixed here.
 */
export function PeopleBoard({
  columns,
  axisRows,
  axisLabel = "",
  colW = 160,
  groups,
  labels,
  loading,
  note,
  overText = defaultOver,
  onToggleRow,
  onFoldAll,
  onOpen,
  onSelect,
  overlay,
}: PeopleBoardProps) {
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
  const width = LABEL_W + Math.max(...spanEnds);
  let y = 0;
  const bands = groups.map((group) => {
    const top = y;
    const bandH = group.meters?.length ? GROUP_BAR_H : GROUP_H;
    y += bandH;
    const placed = group.lanes.map((lane) => {
      const box = place(lane, y);
      y += box.h + GAP_LANES;
      return box;
    });
    return { group, top, bandH, placed };
  });
  const height = y;
  const anyOpen = groups.some((group) => group.lanes.some((lane) => lane.open));
  const hides = bands.some(({ placed }) =>
    placed.some(({ lane, more }) => !lane.open && [...more.values()].some((count) => count > 0)),
  );
  const foldMode = hides ? "unfold" : anyOpen ? "fold" : undefined;
  const foldLabel = foldMode === "unfold" ? (labels.unfoldAll ?? "Unfold all") : labels.foldAll;
  const boxes = new Map<number, { x: number; y: number; w: number; h: number }>();
  const vars = {
    "--label-width": `${String(LABEL_W)}px`,
    "--axis-height": `${String(AXIS_H)}px`,
    width,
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
  return (
    <div className={s.board} style={vars}>
      {rows.length === 0 ? (
        <div className={s.axis} style={{ height: AXIS_H }}>
          <div className={s.corner} style={{ width: LABEL_W }}>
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
              <div className={s.corner} style={{ width: LABEL_W }}>
                <TeamBadge name={row.team} size="sm" />
              </div>
              <div className={s.span} style={{ width }}>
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
          <div className={s.axis} style={{ height: AXIS_H }}>
            <div className={s.corner} style={{ width: LABEL_W }}>
              <span className={s.axisLabel}>{axisLabel}</span>
              <span className={s.cornerFold}>{foldButton}</span>
            </div>
          </div>
        </div>
      )}
      <div className={s.body} style={{ height: height + PAD }}>
        {bands.map(({ group, top, bandH, placed }) => (
          <div key={group.key}>
            <div className={s.rail} style={{ top, height: bandH, width }}>
              <div className={s.group} style={{ height: bandH }}>
                {group.lead}
                <span className={cx(s.groupName, group.warn && s.warn)}>{group.name}</span>
                {group.sub && <span className={s.groupSub}>{group.sub}</span>}
                {group.action && (
                  <button type="button" className={s.setSkills} onClick={group.action.onClick}>
                    {group.action.text}
                  </button>
                )}
              </div>
              {group.starts?.map((st) => (
                <span key={st.key} className={s.start} style={{ left: LABEL_W + st.x + GAP }}>
                  {st.label}
                </span>
              ))}
              {group.meters?.map((m) => (
                <div
                  key={m.key}
                  className={s.bar}
                  style={{ left: LABEL_W + m.x + GAP, width: m.w - 2 * GAP }}
                >
                  <LoadMeter
                    model={
                      m.w - 2 * GAP < BARE_METER_WIDTH ? { ...m.meter, hideNumbers: true } : m.meter
                    }
                    size="thick"
                  />
                </div>
              ))}
            </div>
            {placed.map(({ lane, y: top, h, shown, more }) => {
              const toggles = lane.open || [...more.values()].some((count) => count > 0);
              return (
                <div
                  key={lane.key}
                  className={cx(s.lane, lane.pool && s.pool)}
                  style={{ top, height: h }}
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
                    const x = LABEL_W + (cell.x ?? cell.col * colW);
                    const cardW = (cell.w ?? colW) - 2 * GAP;
                    const cards = shown.get(cell.col) ?? [];
                    const hidden = more.get(cell.col) ?? 0;
                    const meterH = cell.meter ? METER_H + GAP : 0;
                    const over = cell.meter && cell.meter.planned > cell.meter.capacity;
                    return (
                      <div key={cell.col}>
                        {cell.x !== undefined && cell.x > 0 && (
                          <span className={s.divider} style={{ left: x }} aria-hidden="true" />
                        )}
                        {cell.meter && (
                          <div
                            className={s.meter}
                            style={{ left: x + GAP, top: PAD, width: cardW }}
                          >
                            <LoadMeter model={cell.meter} />
                          </div>
                        )}
                        {cards.map((model, index) => {
                          const cardY = PAD + meterH + index * (ITEM_H + GAP);
                          boxes.set(model.id, { x: x + GAP, y: top + cardY, w: cardW, h: ITEM_H });
                          return (
                            <div
                              key={model.id}
                              className={s.item}
                              style={{ left: x + GAP, top: cardY, width: cardW }}
                              data-flip={`item|${String(model.id)}`}
                            >
                              <PlanCardItem
                                model={{ ...model, width: cardW }}
                                {...(onOpen ? { onOpen } : {})}
                                {...(onSelect ? { onSelect } : {})}
                              />
                            </div>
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
                    );
                  })}
                </div>
              );
            })}
          </div>
        ))}
        {overlay && <div className={s.overlay}>{overlay({ width, height, boxes })}</div>}
      </div>
    </div>
  );
}
