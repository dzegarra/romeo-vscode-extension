import { useLayoutEffect, useRef, type CSSProperties, type ReactNode, type Ref } from "react";
import type { Day } from "../../../core/planner/dates.ts";
import { LABEL_W, dayX } from "../../../core/planner/geometry.ts";
import { SIZES } from "../../../core/planner/layout.ts";
import { cx } from "../cx.ts";
import s from "./DragLayer.module.css";

/** What a drag would do where the pointer is: the lane, the days to tint, the header to pick and the words. */
export interface DropView {
  /** The lane (the team's name) under the pointer. */
  lane: string;
  /** The day under the pointer; a drop posts it. */
  day: Day;
  /** The days `[from, to)` of the lane to tint: the sprint's, or the gap's. None: nothing to tint. */
  zone?: { from: Day; to: Day };
  /** The day that picks the header (or the gap) in the lane's cadence row. */
  headerDay: Day;
  /** The drop would be refused (red). */
  refused: boolean;
  /** "Drop: Sprint 5 · 10 wd", or why the drop is refused. */
  text: string;
  /** Over a Feature card of the lane (033 FR-007): the card is outlined instead of the lane's days. */
  parent?: { id: number };
  /**
   * Several picked cards dragged (033 FR-010): the sprint each involved lane would take them to, once per lane. The
   * lane, zone and header of the view above are the ones under the pointer.
   */
  lanes?: readonly { lane: string; zone?: { from: Day; to: Day }; headerDay: Day }[];
}

/** The tint to draw: one view per involved lane of a group, or the view itself. */
export function dropLanes(view: DropView): DropView[] {
  if (!view.lanes) return [view];
  const { zone: _zone, lanes, ...rest } = view;
  return lanes.map((l) => ({
    ...rest,
    lane: l.lane,
    headerDay: l.headerDay,
    ...(l.zone ? { zone: l.zone } : {}),
  }));
}

/** The card in the hand and where it is, in the box that holds it. */
export interface DragGhostBox {
  left: number;
  top: number;
  width: number;
  /** The title of the item. */
  title: string;
  /** A Feature card in the hand (033): the outlined look of the old `featureGhost`. */
  feature?: true;
  /** Several picked cards go with it (033 FR-010): "+N", the number of the others. */
  count?: number;
}

export interface DragLayerProps {
  view: DropView;
  /** The lane box from the layout: the tint fills it under its first row (less 2 px above and below). */
  lane: { y: number; h: number };
  releaseStart: Day;
  pxPerWeek: number;
  /** Stories and tests: the card is drawn here. The page draws it apart (it follows every move of the pointer). */
  ghost?: DragGhostBox;
}

/** The label above the card: where it goes, or why it cannot. */
export function DragLabel({
  view,
  ref,
}: {
  view: Pick<DropView, "refused" | "text">;
  ref?: Ref<HTMLSpanElement>;
}): ReactNode {
  if (view.text === "") return null;
  return (
    <span
      ref={ref}
      className={cx(s.label, view.refused ? s.no : s.ok)}
      role={view.refused ? "status" : undefined}
    >
      {view.text}
    </span>
  );
}

/** The card that follows the pointer, with the label above it. */
export function DragGhost({ ghost, view }: { ghost: DragGhostBox; view?: DropView | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  // A label the panel's right edge would cut lines up with the card's right edge. Set before paint: no jump.
  useLayoutEffect(() => {
    const el = label.current;
    const panel = box.current?.offsetParent;
    if (!el || !panel) return;
    el.toggleAttribute("data-flip", ghost.left + el.offsetWidth > panel.clientWidth);
  });
  return (
    <div
      ref={box}
      className={cx(s.ghost, ghost.feature && s.ghostFeature)}
      style={{ left: ghost.left, top: ghost.top, width: ghost.width }}
      data-testid="drag-ghost"
    >
      {view && <DragLabel ref={label} view={view} />}
      {ghost.title}
      {ghost.count !== undefined && ghost.count > 0 && (
        <span className={s.count} aria-label={`${String(ghost.count + 1)} work items`}>
          +{ghost.count}
        </span>
      )}
    </div>
  );
}

/**
 * What a drag shows over the board (032 T027, board "Release planner drop target"): the days of the lane's own sprint
 * dashed in blue, or in red where the drop is refused (a gap, the sprint it is in already). The
 * header of that sprint turns the same colour: `dropAxis` gives the board the axis part. Positioned as a child of the
 * board's lanes.
 */
export function DragLayer({ view, lane, releaseStart, pxPerWeek, ghost }: DragLayerProps) {
  const zone = view.zone;
  const x = (day: Day): number => dayX(day, releaseStart, pxPerWeek);
  const style: CSSProperties | undefined = zone
    ? {
        // The lane has a 1 px border: its days start after the label column and that border.
        left: LABEL_W + 1 + x(zone.from),
        width: x(zone.to) - x(zone.from),
        top: lane.y + SIZES.laneHead + 2,
        height: lane.h - SIZES.laneHead - 4,
      }
    : undefined;
  return (
    <>
      {style && (
        <div
          className={cx(s.zone, view.refused ? s.zoneNo : s.zoneOk)}
          style={style}
          aria-hidden="true"
          data-testid="drop-zone"
        />
      )}
      {ghost && <DragGhost ghost={ghost} view={view} />}
    </>
  );
}

/** What the header row of the lane's cadence needs of a drop: the team, the day that picks the header, red or blue. */
export const dropAxis = (view: DropView): { team: string; day: Day; refused: boolean }[] =>
  dropLanes(view).map((v) => ({ team: v.lane, day: v.headerDay, refused: v.refused }));
