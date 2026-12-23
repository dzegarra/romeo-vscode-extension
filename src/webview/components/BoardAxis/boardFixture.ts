// Data for the stories of the board axis and grid: two teams on a two-week cadence, one on a three-week cadence
// with a gap, projected sprints at the end (stories only).
import { buildSprintRows, type SprintRow } from "../../../core/board/sprintRows.ts";
import { buildTimeScale, hiddenNonWorking, type TimeScale } from "../../../core/board/timeScale.ts";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import type { TeamSprint } from "../../../core/planner/release.ts";

export const day = (iso: string): Day => parseDay(iso) as Day;
export const FROM = day("2026-11-16");
export const TO = day("2027-02-07");
export const TODAY = day("2026-12-02");
export const LABEL_W = 200;

const sprint = (
  team: string,
  name: string,
  start: string,
  end: string,
  projected?: true,
): TeamSprint => ({
  team,
  path: `Project\\${name}`,
  name,
  start: day(start),
  end: day(end),
  ...(projected ? { projected } : {}),
});

export const SPRINTS: TeamSprint[] = [
  sprint("Team A", "Sprint 41", "2026-11-16", "2026-11-27"),
  sprint("Team A", "Sprint 42", "2026-11-30", "2026-12-11"),
  sprint("Team A", "Sprint 43", "2026-12-14", "2026-12-25"),
  sprint("Team A", "Sprint 44", "2026-12-28", "2027-01-08"),
  sprint("Team B", "Sprint 41", "2026-11-16", "2026-11-27"),
  sprint("Team B", "Sprint 42", "2026-11-30", "2026-12-11"),
  sprint("Team B", "Sprint 43", "2026-12-14", "2026-12-25"),
  sprint("Team B", "Sprint 44", "2026-12-28", "2027-01-08"),
  // A gap after the third iteration.
  sprint("Team C", "Iteration 12", "2026-11-09", "2026-11-27"),
  sprint("Team C", "Iteration 13", "2026-11-30", "2026-12-18"),
  sprint("Team C", "Iteration 14", "2027-01-11", "2027-01-29"),
];

export const rowsOf = (today: Day = TODAY, until: Day = TO): SprintRow[] =>
  buildSprintRows({
    sprints: SPRINTS,
    teamOrder: ["Team A", "Team B", "Team C"],
    today,
    projectUntil: until,
  });

/** A scale from `from` to `to` at a zoom in px a day; `hideDay` hides days (weekends). */
export const scaleOf = (
  pxPerDay: number,
  from: Day = FROM,
  to: Day = TO,
  hideDay?: (day: Day) => boolean,
): TimeScale => buildTimeScale({ from, to, pxPerDay, ...(hideDay ? { hideDay } : {}) });

/** Saturdays and Sundays hidden (what a board's `hiddenNonWorking` gives). */
export const NO_WEEKENDS = hiddenNonWorking([1, 2, 3, 4, 5], []);

/** The key of the row a team is in (what a `highlight` range names). */
export const rowKeyOf = (rows: readonly SprintRow[], team: string): string =>
  rows.find((r) => r.teams.includes(team))?.key ?? "";
