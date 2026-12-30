// Cadences (FR-003): planner teams whose dated sprints in the release have exactly the same start
// and finish dates share one header row. Projected sprints fill what is missing between the created ones and
// run on to the release end. Pure.
import { mergeSprints } from "../timeline/sprintMerge";
import { dayToIso, type Day } from "./dates";
import { withSprintLabels, type TeamSprint } from "./release";

export interface CadenceSprint {
  start: Day;
  /** Inclusive; the sprint spans `[start, end + 1)`. */
  end: Day;
  /** The name of the sprint, or 022's merged name when the teams' names differ. */
  label: string;
  /** Every member's full name, only when two or more teams' names merged. */
  names?: string[];
  /** The teams' sprints; empty when projected. */
  members: TeamSprint[];
  projected?: true;
}

export interface Cadence {
  /** The ordered (start, finish) of the sprints, as text; equal keys share a row. */
  key: string;
  /** In the order of the planner teams. */
  teams: string[];
  sprints: CadenceSprint[];
}

const byOrder = (a: TeamSprint, b: TeamSprint): number => {
  const pa = a.path.toLowerCase();
  const pb = b.path.toLowerCase();
  return a.start - b.start || a.end - b.end || (pa < pb ? -1 : pa > pb ? 1 : 0);
};

/** A team's dated, not projected sprints in the FR-001 order. */
const datedInOrder = (sprints: readonly TeamSprint[]): TeamSprint[] =>
  sprints.filter((s) => s.end >= s.start && !s.projected).sort(byOrder);

/**
 * One team's dated sprints in order. An overlapping sprint starts where the earlier one ends (the overlap is
 * not drawn twice); one inside the earlier one is dropped.
 */
export function teamSprintsInOrder(sprints: readonly TeamSprint[]): TeamSprint[] {
  const sorted = sprints.filter((s) => s.end >= s.start).sort(byOrder);
  const out: TeamSprint[] = [];
  for (const s of sorted) {
    const prev = out.at(-1);
    const start = prev && s.start <= prev.end ? prev.end + 1 : s.start;
    if (start > s.end) continue;
    out.push(start === s.start ? s : { ...s, start });
  }
  return out;
}

export interface SprintOverlap {
  team: string;
  kind: "same" | "partial" | "inside";
  /** Shown in full (first by FR-001). */
  kept: string;
  /** Trimmed or dropped, full paths. */
  others: string[];
  from: Day; // inclusive
  to: Day; // inclusive
}

/** Where one team's dated sprints overlap (FR-007); equal-dated runs fold into one entry. Undated and projected sprints never take part. */
export function teamOverlaps(team: string, sprints: readonly TeamSprint[]): SprintOverlap[] {
  const out: SprintOverlap[] = [];
  let kept: TeamSprint | undefined;
  let keptEnd = 0;
  let last: SprintOverlap | undefined;
  let lastOf: TeamSprint | undefined;
  for (const s of datedInOrder(sprints.filter((x) => x.team === team))) {
    if (!kept || s.start > keptEnd) {
      kept = s;
      keptEnd = s.end;
      last = undefined;
      continue;
    }
    const same = s.start === kept.start && s.end === kept.end;
    const kind = same ? "same" : s.end <= keptEnd ? "inside" : "partial";
    const to = Math.min(s.end, keptEnd);
    if (last && lastOf && lastOf.start === s.start && lastOf.end === s.end && last.kind === kind) {
      last.others.push(s.path);
    } else {
      last = { team, kind, kept: kept.path, others: [s.path], from: s.start, to };
      lastOf = s;
      out.push(last);
    }
    if (s.end > keptEnd) {
      // The later part of a partial overlap is drawn: a next overlap is with it.
      kept = s;
      keptEnd = s.end;
      last = undefined;
    }
  }
  return out;
}

const keyOf = (sprints: readonly TeamSprint[]): string =>
  sprints.map((s) => `${dayToIso(s.start)}..${dayToIso(s.end)}`).join(",");

const NAME_END = /^(.*?)(\d+)(\s*)$/;

/** The label with its final number raised by `step`, leading zeros kept; "" when it ends with none. */
export function nextLabel(label: string, step: number): string {
  const m = NAME_END.exec(label);
  if (!m) return "";
  const [, head = "", digits = "", tail = ""] = m;
  return `${head}${String(Number(digits) + step).padStart(digits.length, "0")}${tail}`;
}

const lengthOf = (s: CadenceSprint): number => s.end - s.start + 1;

/**
 * How many sprints on from `a` the created sprint `b` is: 2 when one between them is missing (040/FR-002). Their
 * final numbers say it, or the room between them when neither name has one; never more than the dates have room for.
 */
function stepsBetween(a: CadenceSprint, b: CadenceSprint): number {
  if ([...a.members, ...b.members].some((m) => m.wholeRelease)) return 1;
  const from = NAME_END.exec(a.label);
  const to = NAME_END.exec(b.label);
  const days = b.start - a.start;
  const steps =
    from && to
      ? from[1] === to[1]
        ? Number(to[2]) - Number(from[2])
        : 1
      : from || to
        ? 1
        : Math.floor(days / lengthOf(a));
  return steps > 1 && days >= steps * lengthOf(a) ? steps : 1;
}

/** Days from a start to the next: of the last two sprints with none missing between them (the weekend gap is kept). */
function periodOf(created: readonly CadenceSprint[]): number {
  let shared: number | undefined;
  for (let i = created.length - 1; i > 0; i--) {
    const a = created[i - 1] as CadenceSprint;
    const b = created[i] as CadenceSprint;
    const steps = stepsBetween(a, b);
    if (steps === 1) return b.start - a.start;
    shared ??= Math.round((b.start - a.start) / steps);
  }
  const last = created.at(-1);
  return shared ?? (last ? lengthOf(last) : 1);
}

/**
 * Projected sprints after `last`, of its length and at the cadence's period, while they start by `releaseEnd`.
 * With `next`, the created sprint that follows: only those missing between the two.
 */
function project(
  last: CadenceSprint,
  period: number,
  releaseEnd: Day,
  next?: CadenceSprint,
): CadenceSprint[] {
  const length = lengthOf(last);
  const count = next ? stepsBetween(last, next) - 1 : Infinity;
  const out: CadenceSprint[] = [];
  for (let start = last.start + period, k = 1; start <= releaseEnd; start += period, k++) {
    if (k > count || (next && start + length > next.start)) break;
    out.push({
      start,
      end: start + length - 1,
      label: nextLabel(last.label, k),
      members: [],
      projected: true,
    });
  }
  return out;
}

/**
 * The cadences of a release: `sprints` are the planner teams' sprints in it, `teamOrder` the planner teams in
 * order (the first row is the cadence of the first team that has sprints). A team with no dated sprints has
 * no cadence. Teams whose sprints match only partly are separate cadences.
 */
export function buildCadences(
  sprints: readonly TeamSprint[],
  teamOrder: readonly string[],
  releaseEnd: Day,
): Cadence[] {
  sprints = withSprintLabels(sprints);
  const byKey = new Map<string, { teams: string[]; per: TeamSprint[][] }>();
  for (const team of teamOrder) {
    const own = teamSprintsInOrder(sprints.filter((s) => s.team === team && !s.projected));
    if (own.length === 0) continue;
    const key = keyOf(own);
    const entry = byKey.get(key) ?? { teams: [], per: [] };
    entry.teams.push(team);
    entry.per.push(own);
    byKey.set(key, entry);
  }
  return [...byKey].map(([key, { teams, per }]) => {
    const created = (per[0] ?? []).map((first, i): CadenceSprint => {
      const members = per.flatMap((list) => list[i] ?? []);
      const [merged] = mergeSprints(
        members.map((m) => ({
          ...m,
          id: m.path,
          start: dayToIso(m.start),
          finish: dayToIso(m.end),
        })),
      );
      return {
        start: first.start,
        end: first.end,
        label: merged?.label ?? first.name,
        ...(merged?.names ? { names: merged.names } : {}),
        members,
      };
    });
    const period = periodOf(created);
    return {
      key,
      teams,
      // Nothing is projected after the release iteration (060/FR-003).
      sprints: created.flatMap((sprint, i) =>
        sprint.members.some((m) => m.wholeRelease)
          ? [sprint]
          : [sprint, ...project(sprint, period, releaseEnd, created[i + 1])],
      ),
    };
  });
}
