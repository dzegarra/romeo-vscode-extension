// The sprint rows the shared axis draws (058): cadences (teams with the same sprint dates share a row) as
// lanes of cells, from `buildCadences` and `cadenceSlots`. Pure, in days; a cell spans `[from, to)`.
import { buildCadences, type Cadence, type CadenceSprint } from "../planner/cadences";
import { dayToIso, isWeekday, workingDaysBetween, type Day } from "../planner/dates";
import { withSprintLabels, type TeamSprint } from "../planner/release";
import { cadenceSlots } from "../planner/slots";
import { mergeSprints } from "../timeline/sprintMerge";
import { sprintShort } from "../timeline/sprintShort";

export interface SprintCellSprint {
  kind: "sprint";
  /** Drawn extent, `[from, to)`: over the weekend after the sprint unless `exactEnds`. */
  from: Day;
  to: Day;
  /** The real dates, inclusive. */
  start: Day;
  end: Day;
  label: string;
  /** "S41". */
  short: string;
  /** Every member's name when sprints with the same dates merged. */
  names?: string[];
  paths: string[];
  projected: boolean;
  current: boolean;
  /** Working days of the sprint's team (the first team of a row). */
  workingDays: number;
}

export interface SprintCellGap {
  kind: "gap";
  from: Day;
  to: Day;
}

export type SprintCell = SprintCellSprint | SprintCellGap;

export interface SprintRow {
  key: string;
  /** The teams of the row, in order; empty for sprints with no team known. */
  teams: string[];
  /** Lane 0 holds the gaps; further lanes hold overlapping (or unmerged same-date) sprints. */
  lanes: SprintCell[][];
}

export interface SprintRowsInput {
  sprints: readonly TeamSprint[];
  teamOrder: readonly string[];
  today?: Day;
  /** The release end; sprints are projected up to it. No projection when absent. */
  projectUntil?: Day;
  /** "trim" (default): an overlapping sprint starts where the earlier ends; "stack": overlaps go to extra lanes. */
  overlaps?: "trim" | "stack";
  /** A sprint ends on its last day instead of running over the weekend. */
  exactEnds?: boolean;
  /** Default true: same-date sprints draw one cell; false: one cell each, in stacked lanes. */
  merge?: boolean;
  workingDays?: (team: string) => readonly string[];
}

const byOrder = (a: TeamSprint, b: TeamSprint): number =>
  a.start - b.start || a.end - b.end || a.path.toLowerCase().localeCompare(b.path.toLowerCase());

/** The dated sprints of a row's teams as the cadence would hold them, but not trimmed. */
function untrimmed(all: readonly TeamSprint[], cadence: Cadence): CadenceSprint[] {
  const own = all.filter((s) => cadence.teams.includes(s.team) && !s.projected && s.end >= s.start);
  const merged = mergeSprints(
    [...own].sort(byOrder).map((m) => ({
      id: m.path,
      name: m.name,
      ...(m.label === undefined ? {} : { label: m.label }),
      start: dayToIso(m.start),
      finish: dayToIso(m.end),
      sprint: m,
    })),
  );
  return merged.map((g) => {
    const members = g.members.map((m) => m.sprint);
    const first = members[0] as TeamSprint;
    return {
      start: first.start,
      end: first.end,
      label: g.label,
      ...(g.names ? { names: g.names } : {}),
      members,
    };
  });
}

/** Greedy lanes: a cell goes to the first lane whose last cell ends by its start. */
function toLanes(cells: readonly SprintCellSprint[]): SprintCellSprint[][] {
  const lanes: SprintCellSprint[][] = [];
  for (const c of [...cells].sort((a, b) => a.from - b.from || a.to - b.to)) {
    const lane = lanes.find((l) => (l.at(-1) as SprintCellSprint).to <= c.from);
    if (lane) lane.push(c);
    else lanes.push([c]);
  }
  return lanes;
}

/** The rows of the axis: one per cadence (named teams in order), then one for sprints with no team. */
export function buildSprintRows(input: SprintRowsInput): SprintRow[] {
  const { teamOrder, today, projectUntil, exactEnds = false, merge = true } = input;
  const stack = input.overlaps === "stack";
  const until = projectUntil ?? Number.NEGATIVE_INFINITY;
  const all = withSprintLabels(input.sprints);
  const named = all.filter((s) => s.team !== "");
  const groups: { cadence: Cadence; teams: string[] }[] = [
    ...buildCadences(named, teamOrder, until).map((cadence) => ({ cadence, teams: cadence.teams })),
    ...buildCadences(
      all.filter((s) => s.team === ""),
      [""],
      until,
    ).map((cadence) => ({ cadence, teams: [] })),
  ];

  return groups.map(({ cadence, teams }) => {
    const sprints = stack
      ? [...untrimmed(all, cadence), ...cadence.sprints.filter((s) => s.projected)]
      : cadence.sprints;
    return rowOf(cadence, teams, sprints, {
      today,
      exactEnds,
      stack,
      merge,
      workingDays: input.workingDays,
    });
  });
}

interface RowOptions {
  today: Day | undefined;
  exactEnds: boolean;
  stack: boolean;
  merge: boolean;
  workingDays: ((team: string) => readonly string[]) | undefined;
}

/** One row: the cadence's sprints as lanes of cells, with the gaps between them in lane 0. */
function rowOf(
  cadence: Cadence,
  teams: string[],
  sprints: readonly CadenceSprint[],
  o: RowOptions,
): SprintRow {
  const { today, exactEnds, stack, merge } = o;
  const owner = cadence.teams[0] ?? "";
  const days = (start: Day, end: Day, team = owner): number =>
    workingDaysBetween(start, end, o.workingDays?.(team));
  // Where each sprint is drawn: as the Release planner does, unless the sprint ends exactly or overlaps stack.
  const extents = new Map<CadenceSprint, [Day, Day]>();
  if (stack || exactEnds) {
    for (const s of sprints) {
      let to = s.end + 1;
      if (!exactEnds) while (!isWeekday(to)) to++;
      extents.set(s, [s.start, to]);
    }
  } else {
    for (const slot of cadenceSlots(sprints).slots) extents.set(slot.sprint, [slot.from, slot.to]);
  }

  const cells: SprintCellSprint[] = sprints.flatMap((s) => {
    const [from, to] = extents.get(s) as [Day, Day];
    const make = (
      label: string,
      paths: string[],
      team: string,
      names?: string[],
    ): SprintCellSprint => ({
      kind: "sprint",
      from,
      to,
      start: s.start,
      end: s.end,
      label,
      short: sprintShort(label),
      ...(names ? { names } : {}),
      paths,
      projected: !!s.projected,
      current: today !== undefined && today >= s.start && today <= s.end,
      workingDays: days(s.start, s.end, team),
    });
    if (merge || s.projected || s.members.length < 2) {
      return [
        make(
          s.label,
          s.members.map((m) => m.path),
          owner,
          s.names,
        ),
      ];
    }
    const seen = new Set<string>();
    return s.members
      .filter((m) => !seen.has(m.path) && !!seen.add(m.path))
      .map((m) => make(m.label ?? m.name, [m.path], m.team));
  });

  const lanes: SprintCell[][] = toLanes(cells);
  const lane0 = lanes[0] ?? [];
  // A gap fills the days between a sprint's drawn end and the next sprint's start (lane 0 only).
  const withGaps: SprintCell[] = [];
  lane0.forEach((c, i) => {
    withGaps.push(c);
    const next = lane0[i + 1];
    if (!next || c.kind !== "sprint") return;
    // As `cadenceSlots`: a gap starts at the sprint's slot end (the next working day), also with `exactEnds`.
    let slotEnd = c.end + 1;
    while (!isWeekday(slotEnd)) slotEnd++;
    const from = Math.max(c.to, slotEnd);
    if (next.from > from) withGaps.push({ kind: "gap", from, to: next.from });
  });
  if (lanes.length > 0) lanes[0] = withGaps;
  return { key: teams.length === 0 ? `|${cadence.key}` : cadence.key, teams: [...teams], lanes };
}

/** The rows of cadences that are built already (the Release planner holds them): the same rows `buildSprintRows` gives. */
export function rowsOfCadences(
  cadences: readonly Cadence[],
  opts: {
    today?: Day;
    exactEnds?: boolean;
    workingDays?: (team: string) => readonly string[];
  } = {},
): SprintRow[] {
  return cadences.map((cadence) =>
    rowOf(cadence, cadence.teams, cadence.sprints, {
      today: opts.today,
      exactEnds: opts.exactEnds ?? false,
      stack: false,
      merge: true,
      workingDays: opts.workingDays,
    }),
  );
}

/** The sprint cells of the row a team belongs to (the grid draws the row's sprint lines from them). */
export function rowSprintsFor(rows: readonly SprintRow[], team: string): SprintCellSprint[] {
  const row = rows.find((r) => r.teams.includes(team));
  return (row?.lanes.flat() ?? []).filter((c): c is SprintCellSprint => c.kind === "sprint");
}
