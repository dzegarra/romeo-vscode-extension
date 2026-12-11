// The Members capacity view's model (045/FR-001–FR-007, FR-020): the host's `sharedData` and the lead's period
// edits turned into rows of hour blocks, holes, days off and what each team sprint gets. No logic of its own: it
// puts the pure functions of `core/planner/people/` side by side. Positions are days, an end is exclusive.
import type { Cadence, CadenceSprint } from "../../core/planner/cadences.ts";
import { dayToIso, parseDay, type Day } from "../../core/planner/dates.ts";
import {
  NO_MEMBERSHIP_EDITS,
  participantsWithEdits,
  takesPartIn,
  type MembershipEdits,
} from "../../core/planner/people/participation.ts";
import {
  cutRange,
  daysOffBeyond,
  mergedDaysOff,
  oneTeamWarnings,
} from "../../core/planner/people/sharedDaysOff.ts";
import {
  applyPeriodEdits,
  type CapacityDiff,
  periodsOf,
  splitPerson,
  totalsOf,
  unplannedDays,
  withProposals,
  workingDayList,
  type Period,
  type PeriodEdit,
  type SplitSprint,
} from "../../core/planner/people/sharedSplit.ts";
import { expandRanges, type DayRange } from "../../core/team/daysOff.ts";
import { monthDay, rangeText } from "../components/PlannerAxis/PlannerAxis.tsx";
import type {
  ActivityRow,
  DaysOffBeyondRow,
  DaysOffRow,
  BlockStatus,
  GetBox,
  Hole,
  HourBlock,
  OffBand,
  PersonRow,
  SharedModel,
  SnapSprint,
  StripPart,
  TeamGets,
  TeamPart,
} from "../components/SharedCapacity/model.ts";
import { sprintRunsText } from "../components/SharedCapacity/model.ts";
import type { ApplyPreview, SharedData, SharedEdits } from "../plannerProtocol.ts";
import type { CapacityApplyLabels } from "../components/CapacityApplyDialog/CapacityApplyDialog.tsx";

export interface SharedBoardInput {
  data: SharedData;
  today: Day;
  releaseEnd: Day;
  releaseName?: string;
  /** Display names by person key. */
  names?: Readonly<Record<string, string>>;
  /** Every activity of the process ("" is the unassigned activity), in order. */
  activities?: readonly string[];
  /** The lead's edits, per person, in the order made (kept until Apply). */
  edits?: Readonly<Record<string, readonly PeriodEdit[]>>;
  /** The lead's days-off lists: a person's whole list, replacing the ones read (T012). */
  daysOff?: Readonly<Record<string, readonly DayRange[]>>;
}

const round1 = (v: number): number => Math.round(v * 10) / 10;
const sum = (h: Readonly<Record<string, number>>): number =>
  round1(Object.values(h).reduce((a, b) => a + b, 0));
const hoursText = (h: number): string => `${String(h)} h`;

const statusOf = (p: Period): BlockStatus =>
  p.edited ? "edited" : p.proposed ? "proposed" : "ado";

/** The sprints (by team) the axis draws, teams with equal sprint dates sharing one cadence row. */
function cadencesOf(sprints: SharedData["sprints"]): Cadence[] {
  const teams = [...new Set(sprints.map((s) => s.teamId))];
  const rows = new Map<string, Cadence>();
  for (const id of teams) {
    const mine = sprints.filter((s) => s.teamId === id).sort((a, b) => a.start - b.start);
    const key = mine.map((s) => `${dayToIso(s.start)}..${dayToIso(s.end)}`).join(",");
    const name = mine[0]?.teamName ?? id;
    const row = rows.get(key);
    if (row) {
      row.teams.push(name);
      continue;
    }
    const list: CadenceSprint[] = mine.map((s) => ({
      start: s.start,
      end: s.end,
      label: s.name,
      members: [],
      ...(s.leftOut === "projected" ? { projected: true as const } : {}),
    }));
    rows.set(key, { key, teams: [name], sprints: list });
  }
  return [...rows.values()];
}

/** The model of the view; with no sprint it is empty (the screen says so). */
export function buildSharedModel(input: SharedBoardInput): SharedModel {
  const { data, today } = input;
  const releaseName = input.releaseName ?? "this release";
  const sprints = data.sprints;
  const current = sprints.filter((s) => s.start <= today && today <= s.end);
  const upcoming = sprints.filter((s) => s.end >= today);
  const from =
    current.length > 0
      ? Math.min(...current.map((s) => s.start))
      : upcoming.length > 0
        ? Math.min(...upcoming.map((s) => s.start))
        : today;
  const visible = sprints.filter((s) => s.end >= from);
  const to = visible.length > 0 ? Math.max(...visible.map((s) => s.end)) : from;
  const until = Math.min(Math.max(input.releaseEnd, from), to);
  const workingDays = sprints[0]?.workingDays;
  const wd = workingDays ? { workingDays } : {};
  const empty: SharedModel = {
    cadences: [],
    from,
    to,
    today,
    releaseEnd: input.releaseEnd,
    releaseName,
    people: [],
    unplanned: 0,
    activities: [],
    periods: {},
  };
  if (visible.length === 0) return empty;

  const teamName = (id: string): string => sprints.find((s) => s.teamId === id)?.teamName ?? id;
  const teamOrder = [...new Set(visible.map((s) => s.teamId))];
  const splitSprints: SplitSprint[] = data.capacities.map((c) => {
    const info = sprints.find((s) => s.teamId === c.teamId && s.sprintId === c.sprintId);
    const items = data.demand.find(
      (d) => d.teamId === c.teamId && d.sprintId === c.sprintId,
    )?.items;
    const off = data.teamDaysOff.find((d) => d.teamId === c.teamId && d.sprintId === c.sprintId);
    return {
      ...c,
      ...(items ? { items } : {}),
      ...(off ? { teamDaysOff: off.days } : {}),
      ...(info?.workingDays ? { workingDays: info.workingDays } : {}),
    };
  });
  const caps = splitSprints.filter((c) => c.end >= from);

  const personIds = [
    ...new Set([
      ...data.capacities.flatMap((c) => Object.keys(c.people)),
      ...Object.values(data.members ?? {}).flat(),
    ]),
  ];
  const teamsOfPerson = (id: string): { taking: string[]; member: string[]; all: string[] } => {
    const taking = teamOrder.filter((t) =>
      data.capacities.some((c) => c.teamId === t && takesPartIn(c.people, id)),
    );
    const member = Object.entries(data.members ?? {})
      .filter(([, people]) => people.includes(id))
      .map(([team]) => team);
    return {
      taking,
      member,
      all: teamOrder.filter((t) => taking.includes(t) || member.includes(t)),
    };
  };
  const memberTeams = Object.fromEntries(personIds.map((id) => [id, teamsOfPerson(id).all]));
  const periodEdits = input.edits ?? {};
  const totals = totalsOf({ capacities: caps, from, to: until, ...wd });
  const unplanned = unplannedDays({
    capacities: caps,
    memberTeams,
    from,
    to: until,
    edits: periodEdits,
    ...(input.daysOff ? { daysOffEdits: input.daysOff } : {}),
    ...wd,
  });
  const days = workingDayList(from, until, workingDays);
  const isWorking = (d: Day): boolean => workingDayList(d, d, workingDays).length > 0;
  /** The day after a period's last one, over the weekend to the next working day (the blocks are continuous). */
  const endOf = (iso: string): Day => {
    let d = (parseDay(iso) ?? from) + 1;
    while (d <= to && !isWorking(d)) d++;
    return Math.min(d, to + 1);
  };
  const activityKeys = [...(input.activities ?? [])];
  const nameOf = (id: string): string => input.names?.[id] ?? id;
  const periodsById: Record<string, Period[]> = {};

  const people: PersonRow[] = personIds.map((id): PersonRow => {
    const { taking, all } = teamsOfPerson(id);
    const byDay = withProposals({
      totals: totals[id],
      personId: id,
      from,
      to: until,
      past: data.pastCapacities,
      memberTeams: memberTeams[id] ?? [],
      ...wd,
    });
    const periods = applyPeriodEdits({
      periods: periodsOf(byDay, days),
      edits: periodEdits[id] ?? [],
      from,
      to: until,
      ...wd,
    });
    periodsById[id] = periods;
    const snap: SnapSprint[] = all.flatMap((team) =>
      visible
        .filter((s) => s.teamId === team)
        .sort((a, b) => a.start - b.start)
        .map((s) => ({ team: teamName(team), name: s.name, start: s.start, end: s.end })),
    );
    const typedOff = input.daysOff?.[id];
    const offList: readonly DayRange[] = typedOff ?? mergedDaysOff(caps, id);
    const personOff = new Set(expandRanges(offList));
    // What each team sprint gets for each period: the split, run on that period alone.
    const perPeriod = periods.map((p) => ({
      p,
      split: splitPerson({
        sprints: caps,
        personId: id,
        periods: [p],
        today: Math.max(today, from),
        to: until,
      }),
    }));

    const blocks: HourBlock[] = perPeriod.map(({ p, split }) => {
      const start = parseDay(p.start) ?? from;
      const total = sum(p.hours);
      let strip: StripPart[] = [];
      if (p.parts) {
        const byTeam = new Map<string, number>();
        for (const byT of Object.values(p.parts))
          for (const [t, h] of Object.entries(byT)) byTeam.set(t, (byTeam.get(t) ?? 0) + h);
        strip = [...byTeam].map(([t, hours]) => ({ team: teamName(t), hours }));
      } else {
        const byTeam = new Map<string, number[]>();
        for (const [key, h] of split.values) {
          const t = key.split("/")[0] ?? "";
          const list = byTeam.get(t) ?? [];
          list.push(sum(h));
          byTeam.set(t, list);
        }
        strip = [...byTeam].map(([t, list]) => ({
          team: teamName(t),
          hours: list.reduce((a, b) => a + b, 0) / list.length,
        }));
      }
      const status = statusOf(p);
      const detail =
        strip.length > 1
          ? ` (${strip.map((x) => `${x.team} ${String(round1(x.hours))}`).join(" · ")})`
          : "";
      const tag =
        status === "proposed" ? ", proposed" : status === "edited" ? ", edited, not applied" : "";
      return {
        start,
        end: endOf(p.end),
        hours: total,
        status,
        strip: strip.filter((x) => x.hours > 0),
        title: `${hoursText(total)}/day${detail}${tag}`,
      };
    });

    const holes: Hole[] = (unplanned.byPerson[id] ?? []).map((r) => {
      const start = parseDay(r.start) ?? from;
      const nothing = !periods.some((p) => !p.proposed) && r.start === dayToIso(days[0] ?? from);
      const names = r.sprintIds
        .map((sid) => sprints.find((s) => s.sprintId === sid)?.name ?? sid)
        .filter((n, i, all2) => all2.indexOf(n) === i);
      return {
        start,
        end: endOf(r.end),
        text: nothing
          ? `no hours planned in ${releaseName} · select sprints to add hours`
          : `no hours · ${names.join(", ")}`,
      };
    });

    // A typed list is written to every team the person takes part in: nothing is one team only then.
    const warnings = typedOff ? [] : oneTeamWarnings(caps, id);
    const off: OffBand[] = offList.map((r) => {
      const a = parseDay(r.start) ?? from;
      const b = parseDay(r.end) ?? a;
      const warn = warnings.find((w) => w.start <= r.end && w.end >= r.start);
      return {
        start: a,
        end: b + 1,
        label: warn
          ? `⚠ ${monthDay(parseDay(warn.start) ?? a)} off only in ${warn.onlyIn.map(teamName).join(", ")}`
          : "Off",
        ...(warn ? { warning: true } : {}),
        title: warn
          ? `Off only in ${warn.onlyIn.map(teamName).join(", ")}; Apply adds it to ${warn.missingIn.map(teamName).join(", ")}`
          : `Days off ${monthDay(a)} – ${monthDay(b)}`,
      };
    });

    const daysOff: DaysOffRow[] = offList.map((r) => {
      const a = parseDay(r.start) ?? from;
      const b = parseDay(r.end) ?? a;
      const warn = warnings.find((w) => w.start <= r.end && w.end >= r.start);
      const n = workingDays ? workingDayList(a, b, workingDays).length : b - a + 1;
      return {
        start: r.start,
        end: r.end,
        text: `${rangeText(a, b)} · ${String(n)} ${n === 1 ? "day" : "days"}`,
        ...(warn ? { warning: `only in ${warn.onlyIn.map(teamName).join(", ")}` } : {}),
      };
    });
    const daysOffBeyondRows: DaysOffBeyondRow[] = typedOff
      ? daysOffBeyond(caps, { [id]: typedOff }).map((x) => ({
          team: teamName(x.teamId),
          text: rangeText(parseDay(x.range.start) ?? from, parseDay(x.range.end) ?? from),
        }))
      : [];

    const usedKeys = [
      ...new Set(periods.flatMap((p) => Object.keys(p.hours).filter((k) => (p.hours[k] ?? 0) > 0))),
    ];
    const keys = [
      ...activityKeys.filter((k) => usedKeys.includes(k)),
      ...usedKeys.filter((k) => !activityKeys.includes(k)),
    ];
    const activities: ActivityRow[] = keys.map((key) => ({
      key,
      label: key === "" ? "Unassigned" : key,
      blocks: periods
        .filter((p) => (p.hours[key] ?? 0) > 0)
        .map((p) => ({
          start: parseDay(p.start) ?? from,
          end: endOf(p.end),
          hours: p.hours[key] ?? 0,
          status: statusOf(p),
          strip: [],
          title: `${key === "" ? "Unassigned" : key}: ${hoursText(p.hours[key] ?? 0)}/day`,
        })),
    }));
    const more = Math.max(0, new Set([...activityKeys, ...usedKeys]).size - keys.length);

    const gets: TeamGets[] = taking.map((team) => {
      const mine = caps
        .filter((c) => c.teamId === team && takesPartIn(c.people, id))
        .sort((a, b) => a.start - b.start);
      const boxes: GetBox[] = mine.map((c, i) => {
        const key = `${c.teamId}/${c.sprintId}`;
        const next = mine[i + 1];
        const name =
          sprints.find((s) => s.teamId === c.teamId && s.sprintId === c.sprintId)?.name ??
          c.sprintId;
        const teamOff = new Set(expandRanges(c.teamDaysOff ?? []));
        const parts = perPeriod.flatMap(({ p, split }) => {
          const h = split.values.get(key);
          if (!h) return [];
          const a = Math.max(c.start, parseDay(p.start) ?? c.start, today);
          const b = Math.min(c.end, parseDay(p.end) ?? c.end, until);
          const n = workingDayList(a, b, c.workingDays).filter(
            (d) => !personOff.has(dayToIso(d)) && !teamOff.has(dayToIso(d)),
          ).length;
          return n > 0 ? [{ hours: sum(h), n, from: Math.max(a, c.start) }] : [];
        });
        const days2 = parts.reduce((a, x) => a + x.n, 0);
        const read = sum(Object.fromEntries(Object.entries(c.people[id]?.activities ?? {})));
        const hours =
          days2 > 0 ? round1(parts.reduce((a, x) => a + x.hours * x.n, 0) / days2) : read;
        const avg = new Set(parts.map((x) => x.hours)).size > 1;
        const title = avg
          ? `${name} crosses ${monthDay(parts[1]?.from ?? c.start)}: ${parts.map((x) => `${String(x.n)} days at ${String(x.hours)} h`).join(", ")}, so ${String(hours)} h/day is written`
          : `${name}: ${hoursText(hours)}/day`;
        return { start: c.start, end: next ? next.start : c.end + 1, hours, avg, title };
      });
      return { team: teamName(team), boxes };
    });

    const parts: TeamPart[] = all.map((team) => {
      const mine = visible.filter((s) => s.teamId === team).sort((a, b) => a.start - b.start);
      const inIt = mine.map((s) =>
        data.capacities.some(
          (c) => c.teamId === team && c.sprintId === s.sprintId && takesPartIn(c.people, id),
        ),
      );
      const runs: number[][] = [];
      inIt.forEach((yes, i) => {
        if (yes) return;
        const last = runs.at(-1);
        if (last && last.at(-1) === i - 1) last.push(i);
        else runs.push([i]);
      });
      const names = mine.map((s) => s.name);
      return {
        teamId: team,
        team: teamName(team),
        ...(runs.length > 0
          ? { notIn: `${teamName(team)}: not in ${sprintRunsText(names, runs)}` }
          : {}),
        taking: mine.filter((_, i) => inIt[i]).map((s) => ({ sprintId: s.sprintId, name: s.name })),
      };
    });

    const total = new Set(periods.map((p) => sum(p.hours)));
    return {
      id,
      name: nameOf(id),
      sub:
        periods.length === 0
          ? "no history"
          : all.length === 1
            ? `${teamName(all[0] ?? "")} only`
            : total.size === 1
              ? `${String([...total][0])} h/day`
              : "hours change",
      teams: all.map(teamName),
      blocks,
      holes,
      off,
      daysOff,
      daysOffEdited: typedOff !== undefined,
      daysOffBeyond: daysOffBeyondRows,
      activities,
      moreActivities: more,
      gets,
      snap,
      parts,
    };
  });
  people.sort((a, b) => a.name.localeCompare(b.name));
  const everyKey = [
    ...new Set([...activityKeys, ...people.flatMap((p) => p.activities.map((a) => a.key))]),
  ];
  return {
    ...empty,
    cadences: cadencesOf(visible),
    people,
    unplanned: unplanned.count,
    activities: (everyKey.length > 0 ? everyKey : [""]).map((key) => ({
      key,
      label: key === "" ? "Hours" : key,
    })),
    periods: periodsById,
  };
}

/**
 * What `applyShared` sends (045/FR-011): each person's periods after proposals and edits, and the whole list of days
 * off of each person whose list was edited (T012). The join and leave edits (T017) are not edited in the screen yet.
 */
export function applyEditsOf(
  model: SharedModel,
  daysOff: Readonly<Record<string, readonly DayRange[]>> = {},
  membership: MembershipEdits = NO_MEMBERSHIP_EDITS,
): SharedEdits {
  return {
    periods: model.periods,
    daysOff: Object.fromEntries(
      Object.entries(daysOff).map(([id, list]) => [id, list.map((r) => ({ ...r }))]),
    ),
    join: [...membership.join],
    leave: [...membership.leave],
  };
}

/**
 * The data with the join and leave edits on top (FR-018), so the screen shows them before Apply: a joined person
 * has an entry at 0 h, a person who leaves has none. Sprints are taken in date order per team.
 */
export function withMembership(data: SharedData, edits: MembershipEdits): SharedData {
  if (edits.join.length + edits.leave.length === 0) return data;
  const order = (teamId: string): string[] =>
    data.sprints
      .filter((s) => s.teamId === teamId)
      .sort((a, b) => a.start - b.start)
      .map((s) => s.sprintId);
  return {
    ...data,
    capacities: data.capacities.map((c) => {
      const ids = participantsWithEdits({
        read: c.people,
        edits,
        teamId: c.teamId,
        sprintId: c.sprintId,
        teamSprintIds: order(c.teamId),
      });
      return {
        ...c,
        people: Object.fromEntries(
          ids.map((id) => [id, c.people[id] ?? { activities: { "": 0 }, daysOff: [] }]),
        ),
      };
    }),
  };
}

/** A person's days-off list with one more range, in date order. */
export function addDaysOff(list: readonly DayRange[], range: DayRange): DayRange[] {
  return [...list, range].sort(
    (a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end),
  );
}

/** A person's days-off list without the range at `index`. */
export function removeDaysOff(list: readonly DayRange[], index: number): DayRange[] {
  return list.filter((_, i) => i !== index);
}

/**
 * What the adding row says about two typed dates (FR-010): `error` when the end is before the start, and the parts
 * beyond a team's last sprint, named ("Jan 25 – Feb 3 is after Team A's last sprint: not written").
 */
export function checkDaysOff(
  data: Pick<SharedData, "sprints" | "capacities">,
  personId: string,
  range: { start: string; end: string },
): { error?: string; beyond: string[] } {
  const a = parseDay(range.start);
  const b = parseDay(range.end);
  if (a === undefined || b === undefined) return { beyond: [] };
  if (b < a) return { error: "The end is before the start", beyond: [] };
  const teamName = (id: string): string =>
    data.sprints.find((s) => s.teamId === id)?.teamName ?? id;
  return {
    beyond: cutRange(range, data.capacities, personId).beyond.map(
      (x) =>
        `${rangeText(parseDay(x.range.start) ?? a, parseDay(x.range.end) ?? b)} is after ${teamName(x.teamId)}'s last sprint: not written`,
    ),
  };
}

/** The preview with its diffs (and left-out ones) in sprint date order, then team and person (stable). */
export function sortedPreview(preview: ApplyPreview, sprints: SharedData["sprints"]): ApplyPreview {
  const start = (d: CapacityDiff): number =>
    sprints.find((s) => s.teamId === d.teamId && s.sprintId === d.sprintId)?.start ?? 0;
  const sort = (list: CapacityDiff[]): CapacityDiff[] =>
    list
      .map((d, i) => ({ d, i }))
      .sort((a, b) => start(a.d) - start(b.d) || a.i - b.i)
      .map(({ d }) => d);
  return { ...preview, diffs: sort(preview.diffs), leftOut: sort(preview.leftOut) };
}

/** The names the Apply dialog shows for the ids of the diffs, from the data the page has. */
export function applyLabelsOf(
  sprints: SharedData["sprints"],
  names: Readonly<Record<string, string>>,
): CapacityApplyLabels {
  const find = (t: string, id: string) => sprints.find((s) => s.teamId === t && s.sprintId === id);
  return {
    team: (t) => sprints.find((s) => s.teamId === t)?.teamName ?? t,
    sprint: (t, id) => find(t, id)?.name ?? id,
    dates: (t, id) => {
      const s = find(t, id);
      return s ? rangeText(s.start, s.end) : undefined;
    },
    person: (p) => names[p] ?? p,
  };
}

/** What the demand was split by, for the dialog's note. */
export function demandNote(kind: string | undefined): string | undefined {
  return kind === "taskHours"
    ? "Split by each person's Task hours"
    : kind === "pbiEstimates"
      ? "Split by each person's estimates"
      : undefined;
}
