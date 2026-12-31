import { useMemo, type CSSProperties, type ReactNode, type Ref } from "react";
import { rowSprintsFor, rowsOfCadences } from "../../../core/board/sprintRows.ts";
import { buildTimeScale, precisionOf, type TimeScale } from "../../../core/board/timeScale.ts";
import type { Cadence } from "../../../core/planner/cadences.ts";
import type { Day } from "../../../core/planner/dates.ts";
import { LABEL_W } from "../../../core/planner/geometry.ts";
import type { LaneBox } from "../../../core/planner/layout.ts";
import {
  AXIS_DATE_H,
  BoardAxis,
  laneHeight,
  type AxisRange,
  type BoardAxisProps,
} from "../BoardAxis/BoardAxis.tsx";
import { NowLine } from "../BoardAxis/NowLine.tsx";
import { teamColour } from "../../../core/cards/teamInitials.ts";
import { useTeamEntry } from "../../teamPalette.tsx";
import type { Fold } from "../Board/fold.tsx";
import { SectionHeader } from "../Board/SectionHeader.tsx";
import { BoardGrid } from "../BoardGrid/BoardGrid.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import s from "./PlannerBoard.module.css";

/** The part of a drop the axis shows: the team, the day that picks its cell, and whether the drop is refused. */
export interface AxisDrop {
  team: string;
  day: Day;
  refused: boolean;
}

export interface PlannerBoardAxisProps {
  /** One header row per cadence, the first planner team's first. */
  cadences: readonly Cadence[];
  /** The days of the release, inclusive. */
  releaseStart: Day;
  releaseEnd: Day;
  pxPerWeek: number;
  /** The user's local day: the current sprint follows it. */
  today?: Day;
  /** Where now is on the axis (`nowPosition`): the line. By default the middle of today. */
  now?: number;
  /** The palette index of a team (`romeo-azdo.teams.colors` is applied by the caller); by default from its name. */
  colours?: Readonly<Record<string, number>>;
  /** The date row of the pinned column (`BoardCorner`). */
  corner?: ReactNode;
  /** Text after a cadence's badges ("Team A · 2 weeks"); none: the badges only. */
  cadenceText?: (cadence: Cadence) => string | undefined;
  /** A drag is over a lane: the cell of that team's cadence that holds `day` turns blue, or red when refused; a gap there turns red. */
  drop?: AxisDrop | readonly AxisDrop[];
  /** More ranges of the axis (the cells being created). */
  axisRanges?: readonly AxisRange[];
  /** A control in a sprint cell of the axis (`BoardAxis`). */
  cellAction?: BoardAxisProps["cellAction"];
}

/** A lane of the board: its box from the layout and what its section header says (the backdrop shows its team's sprints). */
export interface BoardLane {
  box: LaneBox;
  /** The team's name; by default the lane's. */
  title?: string;
  /** The lane folds: the shell draws the chevron and the keys. Left out: it cannot fold. */
  fold?: Fold;
  /** Under the name: the lane's sub-title, stats and progress. */
  meta?: ReactNode;
  /** Centred in the days area of the lane: "no sprints", "not read". */
  note?: ReactNode;
}

export interface PlannerBoardProps extends PlannerBoardAxisProps {
  lanes: readonly BoardLane[];
  /** Height of the lanes under the axis (`layout.height`). */
  height: number;
  /** The cards: boxes positioned from the left of the board and the top of the lanes. */
  children?: ReactNode;
  /** The board's root element (the move animation reads its boxes). */
  rootRef?: Ref<HTMLDivElement>;
  /** A search is on (042/FR-004): `data-finding` on the root, from which the cards' CSS fades. */
  finding?: boolean;
}

/** Height of the sticky axis: a lane per cadence (taller at month precision) and the date row. */
export const axisHeight = (cadenceCount: number, pxPerWeek: number): number =>
  cadenceCount * laneHeight(precisionOf(pxPerWeek / 7)) + AXIS_DATE_H;

/** Width of the board: the labels and every day of the release; the axis, the lanes and the backdrop end together. */
export const boardWidth = (releaseStart: number, releaseEnd: number, pxPerWeek: number): number =>
  LABEL_W + ((releaseEnd + 1 - releaseStart) * pxPerWeek) / 7;

/** One lane: a section header in its column, its first row a thin strip, the sprint backdrop under the cards. */
function Lane({
  lane: { box, title, fold, meta, note },
  scale,
  rows,
  colours,
}: {
  lane: BoardLane;
  scale: TimeScale;
  rows: ReturnType<typeof rowsOfCadences>;
  colours: PlannerBoardAxisProps["colours"];
}) {
  const name = title ?? box.name;
  const entry = useTeamEntry(box.name);
  const index = entry?.colour ?? colours?.[box.name] ?? teamColour(box.name);
  const colour = entry?.override ?? `var(--team-${String(index)})`;
  const grid = (
    <BoardGrid
      scale={scale}
      currentSprint
      rowsBands={[{ top: 0, height: box.h, sprints: rowSprintsFor(rows, box.name) }]}
    />
  );
  return (
    <SectionHeader
      placement="column"
      title={name}
      colour={colour}
      lead={
        <TeamBadge
          name={box.name}
          {...(colours?.[box.name] !== undefined ? { colour: colours[box.name] } : {})}
        />
      }
      {...(fold ? { fold } : {})}
      {...(meta ? { meta } : {})}
      // Folded, the first row is the whole lane, so it carries the sprints.
      lane={box.folded ? grid : null}
      style={{ top: box.y, height: box.h }}
      className={s.lane}
      data-lane={box.name}
      data-flip={`lane|${box.key}`}
      data-flip-size=""
    >
      <div className={s.days}>
        {box.folded ? null : grid}
        {note && <div className={s.note}>{note}</div>}
      </div>
    </SectionHeader>
  );
}

/**
 * The frame of the Release planner's board (032 T018): the sticky axis, then the lanes, each with its sprint
 * backdrop, today's line and its label pinned at the left. The cards of the layout are the children.
 */
export function PlannerBoard({
  lanes,
  height,
  children,
  rootRef,
  finding,
  cadences,
  releaseStart,
  releaseEnd,
  pxPerWeek,
  today,
  now,
  colours,
  corner,
  cadenceText,
  drop,
  axisRanges,
  cellAction,
}: PlannerBoardProps) {
  // No hidden days: a day is a seventh of a week, so `scale.x(day)` is where the board has always put it.
  const scale = useMemo(
    () => buildTimeScale({ from: releaseStart, to: releaseEnd, pxPerDay: pxPerWeek / 7 }),
    [releaseStart, releaseEnd, pxPerWeek],
  );
  const rows = useMemo(
    () => rowsOfCadences(cadences, today === undefined ? {} : { today }),
    [cadences, today],
  );
  const nowIn = now ?? (today === undefined ? undefined : today + 0.5);
  const nowAt =
    nowIn !== undefined && nowIn >= releaseStart && nowIn < releaseEnd + 1 ? nowIn : undefined;
  const drops = drop === undefined ? [] : "team" in drop ? [drop] : drop;
  const ranges: AxisRange[] = drops.flatMap((d) => {
    const row = rows.find((r) => r.teams.includes(d.team));
    return row
      ? [
          {
            kind: "highlight" as const,
            row: row.key,
            from: d.day,
            to: d.day + 1,
            tone: d.refused ? ("no" as const) : ("ok" as const),
          },
        ]
      : [];
  });
  const vars = {
    // The section's cell is the whole pinned column (`LABEL_W`); there is no row-label column.
    "--section-col": `${String(LABEL_W)}px`,
    "--label-width": "0px",
    "--axis-height": `${String(axisHeight(cadences.length, pxPerWeek))}px`,
    width: boardWidth(releaseStart, releaseEnd, pxPerWeek),
  } as CSSProperties;
  return (
    <div className={s.board} style={vars} ref={rootRef} data-finding={finding || undefined}>
      <div className={s.axis}>
        <BoardAxis
          scale={scale}
          rows={rows}
          labelWidth={LABEL_W}
          {...(today === undefined ? {} : { today })}
          {...(nowAt === undefined ? {} : { now: nowAt })}
          ranges={axisRanges ? [...axisRanges, ...ranges] : ranges}
          {...(cellAction ? { cellAction } : {})}
          dateSlot={corner}
          rowSlot={(row) => {
            const cadence = cadences.find((c) => c.key === row.key);
            const text = cadence && cadenceText?.(cadence);
            return (
              <>
                {row.teams.map((name) => (
                  <TeamBadge
                    key={name}
                    name={name}
                    {...(colours?.[name] !== undefined ? { colour: colours[name] } : {})}
                  />
                ))}
                {text && <span className={s.cadenceText}>{text}</span>}
              </>
            );
          }}
        />
      </div>
      <div className={s.body} style={{ height }}>
        {lanes.map((lane) => (
          <Lane key={lane.box.key} lane={lane} scale={scale} rows={rows} colours={colours} />
        ))}
        {children}
        {/* One line down all the lanes and the grooves between them: the days start after the section column. */}
        {nowAt !== undefined && (
          <div
            className={s.today}
            style={{ height: Math.max(0, ...lanes.map(({ box }) => box.y + box.h)) }}
          >
            <NowLine x={LABEL_W + scale.x(nowAt)} lanes />
          </div>
        )}
      </div>
    </div>
  );
}
