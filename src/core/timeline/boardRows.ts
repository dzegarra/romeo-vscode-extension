// What the Sprint timeline gives the shared board pieces (058): its scale (the axis days, index for index) and the
// sprint rows of its chosen iterations. Pure.
import { buildSprintRows, type SprintRow } from "../board/sprintRows";
import { buildTimeScale, type TimeScale } from "../board/timeScale";
import { parseDay, type Day } from "../planner/dates";
import type { TeamSprint } from "../planner/release";
import type { AxisDay, IterationChoice } from "./types";

/**
 * The scale of the axis days: `scale.days[i]` is `days[i]`, so a bar at index `i` is at `i * pxPerDay`. The days between
 * the first and the last that the axis does not draw (weekends, days off) are hidden. Undefined without days.
 */
export function axisScale(
  days: readonly Pick<AxisDay, "date">[],
  pxPerDay: number,
): TimeScale | undefined {
  const ds = days.flatMap((d) => parseDay(d.date) ?? []);
  const first = ds[0];
  const last = ds.at(-1);
  if (first === undefined || last === undefined) return undefined;
  const drawn = new Set(ds);
  return buildTimeScale({ from: first, to: last, pxPerDay, hideDay: (day) => !drawn.has(day) });
}

/** The days `[from, to)` of the axis days `[from, to)` (indexes): the `Day`s the board pieces take. */
export const spanDays = (scale: TimeScale, from: number, to: number): { from: Day; to: Day } => ({
  from: scale.days[Math.max(0, from)]?.day ?? 0,
  to: (scale.days[Math.min(scale.days.length, to) - 1]?.day ?? 0) + 1,
});

/** The sprints of the chosen, dated iterations; an iteration two teams share is one sprint (the first team's). */
export function chosenSprints(iterations: readonly IterationChoice[]): TeamSprint[] {
  const seen = new Set<string>();
  return iterations.flatMap((it) => {
    const start = parseDay(it.start);
    const end = parseDay(it.finish);
    if (!it.chosen || start === undefined || end === undefined || end < start) return [];
    if (seen.has(it.id)) return [];
    seen.add(it.id);
    return [{ team: it.team, path: it.path ?? it.id, name: it.name, start, end }];
  });
}

/**
 * The sprint rows of the timeline: sprints that overlap stack, sprints with the same dates merge (or not, the
 * `romeo-azdo.timeline.mergeSprints` setting), each sprint ends on its last day. A row's teams are those of every
 * iteration its cells are made of (a shared iteration belongs to each of its teams).
 */
export function timelineRows(
  iterations: readonly IterationChoice[],
  opts: { merge: boolean; today?: Day },
): SprintRow[] {
  const sprints = chosenSprints(iterations);
  const teamOrder = [...new Set(sprints.map((s) => s.team))];
  const allTeams = [...new Set(iterations.map((it) => it.team))];
  const teamsOf = new Map<string, Set<string>>();
  for (const it of iterations) {
    const path = it.path ?? it.id;
    teamsOf.set(path, (teamsOf.get(path) ?? new Set()).add(it.team));
  }
  return buildSprintRows({
    sprints,
    teamOrder,
    ...(opts.today === undefined ? {} : { today: opts.today }),
    overlaps: "stack",
    exactEnds: true,
    merge: opts.merge,
  }).map((row) => {
    if (row.teams.length === 0) return row;
    const own = new Set(
      row.lanes
        .flat()
        .flatMap((c) =>
          c.kind === "sprint" ? c.paths.flatMap((p) => [...(teamsOf.get(p) ?? [])]) : [],
        ),
    );
    const teams = [...new Set([...row.teams, ...allTeams.filter((t) => own.has(t))])];
    return { ...row, teams };
  });
}
