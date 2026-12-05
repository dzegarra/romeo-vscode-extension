import type { CSSProperties, ReactNode, Ref } from "react";
import type { CadenceSprint } from "../../../core/planner/cadences.ts";
import { dayX, isEagle, LABEL_W } from "../../../core/planner/geometry.ts";
import type { LaneBox } from "../../../core/planner/layout.ts";
import { PlannerAxis, type PlannerAxisProps } from "../PlannerAxis/PlannerAxis.tsx";
import { NowLine } from "../PlannerAxis/NowLine.tsx";
import { PlannerCells } from "../PlannerCells/PlannerCells.tsx";
import s from "./PlannerBoard.module.css";

/** A lane of the board: its box from the layout, the sprints of its team (the backdrop) and its label. */
export interface BoardLane {
  box: LaneBox;
  /** The lane's own team's sprints; none for a team with no sprints. */
  sprints: readonly CadenceSprint[];
  /** The `LaneLabel` (sticks at the left). */
  label: ReactNode;
  /** Centred in the days area of the lane: "no sprints", "not read". */
  note?: ReactNode;
}

export interface PlannerBoardProps extends PlannerAxisProps {
  lanes: readonly BoardLane[];
  /** Height of the lanes under the axis (`layout.height`). */
  height: number;
  /** The cards: boxes positioned from the left of the board and the top of the lanes. */
  children?: ReactNode;
  /** The board's root element (the move animation reads its boxes). */
  rootRef?: Ref<HTMLDivElement>;
}

/** Height of the sticky axis: a header row per cadence (44 px in the eagle view, 30 otherwise) and the date row. */
export const axisHeight = (cadenceCount: number, pxPerWeek: number): number =>
  cadenceCount * (isEagle(pxPerWeek) ? 44 : 30) + 20;

/** Width of the board: the labels and every day of the release; the axis, the lanes and the backdrop end together. */
export const boardWidth = (releaseStart: number, releaseEnd: number, pxPerWeek: number): number =>
  LABEL_W + dayX(releaseEnd + 1, releaseStart, pxPerWeek);

/**
 * The frame of the Release planner's board (032 T018): the sticky axis, then the lanes, each with its sprint
 * backdrop, today's line and its label pinned at the left. The cards of the layout are the children.
 */
export function PlannerBoard({ lanes, height, children, rootRef, ...axis }: PlannerBoardProps) {
  const { releaseStart, releaseEnd, pxPerWeek, today } = axis;
  const showToday = today !== undefined && today >= releaseStart && today <= releaseEnd;
  const vars = {
    "--label-width": `${String(LABEL_W)}px`,
    "--axis-height": `${String(axisHeight(axis.cadences.length, pxPerWeek))}px`,
    width: boardWidth(releaseStart, releaseEnd, pxPerWeek),
  } as CSSProperties;
  return (
    <div className={s.board} style={vars} ref={rootRef}>
      <div className={s.axis}>
        <PlannerAxis {...axis} />
      </div>
      <div className={s.body} style={{ height }}>
        {lanes.map(({ box, sprints, label, note }) => (
          <div
            key={box.key}
            className={s.lane}
            style={{ top: box.y, height: box.h }}
            data-lane={box.name}
            data-flip={`lane|${box.key}`}
            data-flip-size=""
          >
            <div className={s.labels}>{label}</div>
            <div className={s.days}>
              <PlannerCells
                sprints={sprints}
                releaseStart={releaseStart}
                pxPerWeek={pxPerWeek}
                {...(today === undefined ? {} : { today })}
              />
              {note && <div className={s.note}>{note}</div>}
            </div>
          </div>
        ))}
        {children}
        {/* One line down all the lanes and the gaps between them: the days area starts after the lane's 1 px border and the label. */}
        {showToday && (
          <div
            className={s.today}
            style={{ height: Math.max(0, ...lanes.map(({ box }) => box.y + box.h)) }}
          >
            <NowLine x={1 + LABEL_W + dayX(today + 0.5, releaseStart, pxPerWeek)} overCards />
          </div>
        )}
      </div>
    </div>
  );
}
