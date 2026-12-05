import type { CSSProperties, ReactNode } from "react";
import type { Day } from "../../../core/planner/dates.ts";
import { LABEL_W, dayX } from "../../../core/planner/geometry.ts";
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
}

/** The card in the hand and where it is, in the box that holds it. */
export interface DragGhostBox {
  left: number;
  top: number;
  width: number;
  /** The title of the item. */
  title: string;
}

export interface DragLayerProps {
  view: DropView;
  /** The lane box from the layout: the tint is as tall (less 3 px above and below). */
  lane: { y: number; h: number };
  releaseStart: Day;
  pxPerWeek: number;
  /** Stories and tests: the card is drawn here. The page draws it apart (it follows every move of the pointer). */
  ghost?: DragGhostBox;
}

/** The label above the card: where it goes, or why it cannot. */
export function DragLabel({ view }: { view: Pick<DropView, "refused" | "text"> }): ReactNode {
  if (view.text === "") return null;
  return (
    <span
      className={cx(s.label, view.refused ? s.no : s.ok)}
      role={view.refused ? "status" : undefined}
    >
      {view.text}
    </span>
  );
}

/** The card that follows the pointer, with the label above it. */
export function DragGhost({ ghost, view }: { ghost: DragGhostBox; view?: DropView | undefined }) {
  return (
    <div
      className={s.ghost}
      style={{ left: ghost.left, top: ghost.top, width: ghost.width }}
      data-testid="drag-ghost"
    >
      {view && <DragLabel view={view} />}
      {ghost.title}
    </div>
  );
}

/**
 * What a drag shows over the board (032 T027, board "Release planner drop target"): the days of the lane's own sprint
 * dashed in blue, or in red where the drop is refused (a gap, a projected sprint, the sprint it is in already). The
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
        top: lane.y + 3,
        height: lane.h - 6,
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
export const dropAxis = (view: DropView): { team: string; day: Day; refused: boolean } => ({
  team: view.lane,
  day: view.headerDay,
  refused: view.refused,
});
