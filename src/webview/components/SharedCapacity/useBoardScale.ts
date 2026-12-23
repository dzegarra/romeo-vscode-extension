import { useMemo } from "react";
import { rowsOfCadences, rowSprintsFor } from "../../../core/board/sprintRows.ts";
import { buildTimeScale } from "../../../core/board/timeScale.ts";
import type { SharedModel } from "./model.ts";
import type { LaneGrid } from "./shared.ts";

/**
 * The days of Members capacity on the shared scale (058), the rows of its axis (sprints end on their last day: the
 * days matter here) and what the grid behind each lane needs.
 */
export function useBoardScale(model: SharedModel | undefined, pxPerDay: number) {
  const from = model?.from;
  const to = model?.to;
  const scale = useMemo(
    () =>
      from !== undefined && to !== undefined ? buildTimeScale({ from, to, pxPerDay }) : undefined,
    [from, to, pxPerDay],
  );
  const cadences = model?.cadences;
  const today = model?.today;
  const axisRows = useMemo(
    () =>
      cadences
        ? rowsOfCadences(cadences, { exactEnds: true, ...(today === undefined ? {} : { today }) })
        : [],
    [cadences, today],
  );
  const grid = useMemo<LaneGrid | undefined>(
    () => (scale ? { scale, sprintsOf: (team) => rowSprintsFor(axisRows, team) } : undefined),
    [scale, axisRows],
  );
  return { scale, axisRows, grid };
}
