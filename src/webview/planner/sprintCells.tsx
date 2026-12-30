// What the Release planner puts in the axis to create sprints (040): the button on each projected
// sprint and the cells of a running creation. The axis knows nothing of the planner.
import { rangeText } from "../../core/board/dateText.ts";
import type { AxisRange, BoardAxisProps } from "../components/BoardAxis/BoardAxis.tsx";
import {
  CreateSprintButton,
  CreateSprintMark,
} from "../components/CreateSprintButton/CreateSprintButton.tsx";
import { sprintActionTitle } from "../components/CreateSprintButton/sprintActionText.ts";
import type { Day } from "../../core/planner/dates.ts";
import type { Cadence } from "../plannerProtocol.ts";

/** A projected sprint: its cadence's key and its start. */
export interface SprintAt {
  cadence: string;
  start: Day;
}

export function createSprintAction(
  cadences: readonly Cadence[],
  opts: { opening?: SprintAt; onOpen: (cadence: string, start: Day) => void },
): NonNullable<BoardAxisProps["cellAction"]> {
  return (row, cell) => {
    const cadence = cadences.find((c) => c.key === row.key);
    if (!cadence || !cell.projected) return undefined;
    const opening = opts.opening?.cadence === cadence.key && opts.opening.start === cell.start;
    const range = rangeText(cell.start, cell.end);
    return {
      title: sprintActionTitle(cell.label, range, cadence.teams),
      mark: <CreateSprintMark opening={opening} />,
      busy: opening,
      content: opening ? undefined : (
        <CreateSprintButton
          label={cell.label}
          onClick={() => opts.onOpen(cadence.key, cell.start)}
        />
      ),
    };
  };
}

/** The projected sprints of the cadence being created: those of `starts`, or `count` from the one on `start`. */
export function creatingRanges(
  cadences: readonly Cadence[],
  creating: (SprintAt & { count: number; starts?: readonly Day[] }) | undefined,
): AxisRange[] {
  const cadence = cadences.find((c) => c.key === creating?.cadence);
  if (!cadence || !creating) return [];
  return cadence.sprints
    .filter(
      (s) =>
        s.projected &&
        (creating.starts ? creating.starts.includes(s.start) : s.start >= creating.start),
    )
    .slice(0, creating.count)
    .map((s) => ({ kind: "creating", row: cadence.key, from: s.start, to: s.start + 1 }));
}
