// Cadences (FR-003): planner teams whose dated sprints in the release have exactly the same start
// and finish dates share one header row. Projected sprints run on to the release end. Pure.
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
const nextLabel = (label: string, step: number): string => {
  const m = NAME_END.exec(label);
  return m ? `${m[1] ?? ""}${String(Number(m[2]) + step)}${m[3] ?? ""}` : "";
};

/**
 * Projected sprints of the length of the last one, at the period of the last two starts (so the weekend gap
 * is kept; the length when there is only one), while they start by `releaseEnd`.
 */
function project(
  last: CadenceSprint,
  before: CadenceSprint | undefined,
  releaseEnd: Day,
): CadenceSprint[] {
  const length = last.end - last.start + 1;
  const period = before ? last.start - before.start : length;
  const out: CadenceSprint[] = [];
  for (let start = last.start + period, k = 1; start <= releaseEnd; start += period, k++) {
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
    const last = created.at(-1);
    return {
      key,
      teams,
      // Nothing is projected after the release iteration (060/FR-003).
      sprints:
        last && !last.members.some((m) => m.wholeRelease)
          ? [...created, ...project(last, created.at(-2), releaseEnd)]
          : created,
    };
  });
}
