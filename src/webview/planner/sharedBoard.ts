// The Members capacity view's model (045/FR-001–FR-005): the host's `sharedData`, the typed hours and the
// lead's days off turned into rows: a header of day bars per person, one lane of team sprint bars per team, and
// days off. No logic of its own: it puts the pure functions of `core/planner/people/` side by side (the day
// totals are `memberEdits.totalsOf`). Positions are days, an end is exclusive.
import type { Cadence, CadenceSprint } from "../../core/planner/cadences.ts";
import { dayToIso, parseDay, weekdayOf, type Day } from "../../core/planner/dates.ts";
import { mergedLabel } from "../../core/timeline/sprintMerge.ts";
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
  capacityDiff,
  type CapacityDiff,
  type EditSprint,
  type Hours,
  type SharedEdits as HoursEdits,
  sprintKey,
  totalsOf,
  withEditedHours,
  workingDayList,
} from "../../core/planner/people/memberEdits.ts";
import { expandRanges, type DayRange } from "../../core/team/daysOff.ts";
import { monthDay, rangeText } from "../components/PlannerAxis/PlannerAxis.tsx";
import type {
  ActivityInfo,
  CardTeam,
  DayCardData,
  DayBar,
  DaysOffBeyondRow,
  DaysOffRow,
  OffBand,
  PersonRow,
  Segment,
  SharedModel,
  SprintBar,
  TeamLane,
  TeamPart,
} from "../components/SharedCapacity/model.ts";
import { unitsOf } from "../../core/planner/people/units.ts";
import type { ApplyPreview, SharedData, SharedEdits } from "../plannerProtocol.ts";
import type {
  CapacityApplyLabels,
  TargetNote,
} from "../components/CapacityApplyDialog/CapacityApplyDialog.tsx";

export interface SharedBoardInput {
  data: SharedData;
  today: Day;
  releaseEnd: Day;
  releaseName?: string;
  /** Display names by person key. */
  names?: Readonly<Record<string, string>>;
  /** Every activity of the process ("" is the unassigned activity), in order. */
  activities?: readonly string[];
  /** The lead's days-off lists: a person's whole list, replacing the ones read (T012). */
  daysOff?: Readonly<Record<string, readonly DayRange[]>>;
  /** The typed hours (person → "team/sprint" → activity → h/day), in place of the ones read. */
  hoursEdits?: HoursEdits["hours"];
}

const round1 = (v: number): number => Math.round(v * 10) / 10;
const sum = (h: Readonly<Record<string, number>>): number =>
  round1(Object.values(h).reduce((a, b) => a + b, 0));

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Hours of a day or sprint as segments: with hours only, in the order of `order`, "" (unassigned) last. */
const segmentsOf = (h: Readonly<Hours>, order: (key: string) => number): Segment[] =>
  Object.entries(h)
    .filter(([, v]) => v > 0)
    .map(([key, v]) => ({ key, hours: round1(v) }))
    .sort((a, b) => order(a.key) - order(b.key));

/** The sprints (by team) the axis draws, teams with equal sprint dates sharing one cadence row. */
function cadencesOf(sprints: SharedData["sprints"]): Cadence[] {
  const teams = [...new Set(sprints.map((s) => s.teamId))];
  const rows = new Map<string, Cadence>();
  // Each sprint's names across the teams of its row, merged as the Sprint timeline does (022).
  const names = new Map<string, string[][]>();
  for (const id of teams) {
    const mine = sprints.filter((s) => s.teamId === id).sort((a, b) => a.start - b.start);
    const key = mine.map((s) => `${dayToIso(s.start)}..${dayToIso(s.end)}`).join(",");
    const name = mine[0]?.teamName ?? id;
    const row = rows.get(key);
    if (row) {
      row.teams.push(name);
      mine.forEach((s, i) => names.get(key)?.[i]?.push(s.name));
      continue;
    }
    names.set(
      key,
      mine.map((s) => [s.name]),
    );
    const list: CadenceSprint[] = mine.map((s) => ({
      start: s.start,
      end: s.end,
      label: s.name,
      members: [],
      ...(s.leftOut === "projected" ? { projected: true as const } : {}),
    }));
    rows.set(key, { key, teams: [name], sprints: list });
  }
  for (const [key, row] of rows) {
    row.sprints.forEach((sprint, i) => {
      const all = names.get(key)?.[i] ?? [];
      if (new Set(all).size < 2) return;
      sprint.label = mergedLabel(all);
      sprint.names = all;
    });
  }
  return [...rows.values()];
}

/** The model of the view; with no sprint it is empty (the screen says so). */
export function buildSharedModel(input: SharedBoardInput): SharedModel {
  const { data, today } = input;
  const releaseName = input.releaseName ?? "this release";
  const time = (data.units ?? unitsOf(undefined)).time;
  const hoursText = (h: number): string => `${String(h)} ${time.short}`;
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
    repeatModifier: data.repeatModifier,
    dailyTarget: data.dailyTarget,
    ...(data.units ? { units: data.units } : {}),
    activities: [],
  };
  if (visible.length === 0) return empty;

  const teamName = (id: string): string => sprints.find((s) => s.teamId === id)?.teamName ?? id;
  const teamOrder = [...new Set(visible.map((s) => s.teamId))];
  const editSprints: EditSprint[] = data.capacities.map((c) => {
    const info = sprints.find((s) => s.teamId === c.teamId && s.sprintId === c.sprintId);
    const off = data.teamDaysOff.find((d) => d.teamId === c.teamId && d.sprintId === c.sprintId);
    return {
      ...c,
      ...(off ? { teamDaysOff: off.days } : {}),
      ...(info?.workingDays ? { workingDays: info.workingDays } : {}),
    };
  });
  const caps = editSprints.filter((c) => c.end >= from);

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
  const edited = withEditedHours(caps, input.hoursEdits);
  const totals = totalsOf({
    capacities: edited,
    from,
    to: until,
    ...wd,
    ...(input.daysOff ? { daysOff: input.daysOff } : {}),
  });
  const days = workingDayList(from, until, workingDays);
  // The process's activities in order take the colours in that order; others in use follow; "" is grey.
  const listed = [...new Set((input.activities ?? []).filter((k) => k !== ""))];
  const inUse = new Set<string>();
  for (const c of edited)
    for (const entry of Object.values(c.people))
      for (const [k, h] of Object.entries(entry.activities)) if (h > 0) inUse.add(k);
  const known = [...listed, ...[...inUse].filter((k) => k !== "" && !listed.includes(k))];
  const order = (key: string): number => (key === "" ? known.length : known.indexOf(key));
  const activities: ActivityInfo[] = [
    ...known.map((key, colour) => ({ key, label: key, colour })),
    ...(inUse.has("") ? [{ key: "", label: "Unassigned" }] : []),
  ];
  const nameOf = (id: string): string => input.names?.[id] ?? id;
  // The lane label of each team: its days off from the first day shown, as the managers plan around them.
  const teamOffText = new Map(
    teamOrder.map((team) => {
      const ranges = mergeRanges(
        data.teamDaysOff
          .filter(
            (t) =>
              t.teamId === team &&
              visible.some((s) => s.teamId === team && s.sprintId === t.sprintId),
          )
          .flatMap((t) => t.days),
      ).filter((r) => r.end >= dayToIso(from));
      const text = ranges
        .map((r) => {
          const a = parseDay(r.start) ?? from;
          const b = parseDay(r.end) ?? a;
          return a === b ? monthDay(a) : rangeText(a, b);
        })
        .join(", ");
      return [team, `Team days off: ${text ?? "None"}`] as const;
    }),
  );
  const target = data.dailyTarget;
  const isEdited = (personId: string, c: { teamId: string; sprintId: string }): boolean =>
    input.hoursEdits?.[personId]?.[sprintKey(c)] !== undefined;

  const people: PersonRow[] = personIds.map((id): PersonRow => {
    const { all } = teamsOfPerson(id);
    const typedOff = input.daysOff?.[id];
    const offList: readonly DayRange[] = typedOff ?? mergedDaysOff(caps, id);

    // The header: one bar per working day with hours, and the card of what makes it (FR-001, FR-002).
    const byDay = totals[id]?.byDay ?? {};
    const dayBars: DayBar[] = [];
    const offIso = new Set(expandRanges(offList));
    for (const day of days) {
      const iso = dayToIso(day);
      const total = byDay[iso];
      if (!total || sum(total.hours) === 0) {
        // No hours: still a card (day off, or nothing declared) where the person takes part in a team sprint.
        const taking = edited.filter(
          (c) => c.start <= day && day <= c.end && takesPartIn(c.people, id),
        );
        // Off: the person's day off, or a team day off in every team sprint they take part in.
        const off =
          offIso.has(iso) ||
          (taking.length > 0 &&
            taking.every((c) => expandRanges(c.teamDaysOff ?? []).includes(iso)));
        if (taking.length > 0)
          dayBars.push({
            day,
            label: `${WEEKDAYS[weekdayOf(day)] ?? ""} ${monthDay(day)}`,
            segments: [],
            total: 0,
            card: { activities: [], teams: [] },
            ...(off ? { off: true } : {}),
          });
        continue;
      }
      const segments = segmentsOf(total.hours, order);
      const teams: CardTeam[] = [];
      const editedActivities = new Set<string>();
      for (const team of teamOrder) {
        const cap = edited.find(
          (c) => c.teamId === team && c.start <= day && day <= c.end && takesPartIn(c.people, id),
        );
        if (!cap) continue;
        if (expandRanges(cap.teamDaysOff ?? []).includes(iso)) {
          teams.push({
            team: teamName(team),
            hours: 0,
            edited: false,
            teamOff: true,
          });
          continue;
        }
        const mine: Hours = {};
        for (const [activity, byTeam] of Object.entries(total.parts))
          if (byTeam[team] !== undefined) mine[activity] = byTeam[team];
        const seg = segmentsOf(mine, order);
        if (seg.length === 0) continue;
        // Edited: typed hours that differ from the read ones, per activity; the team when any activity changed.
        const typedHours = input.hoursEdits?.[id]?.[sprintKey(cap)];
        const read = caps.find((c) => c.teamId === cap.teamId && c.sprintId === cap.sprintId)
          ?.people[id]?.activities;
        let changed = false;
        if (typedHours) {
          for (const k of new Set([...Object.keys(typedHours), ...Object.keys(read ?? {})]))
            if ((typedHours[k] ?? 0) !== (read?.[k] ?? 0)) {
              changed = true;
              editedActivities.add(k);
            }
        }
        teams.push({ team: teamName(team), hours: sum(mine), edited: changed });
      }
      const card: DayCardData = {
        activities: segments.map((g) => ({
          ...g,
          edited: editedActivities.has(g.key),
        })),
        teams,
      };
      dayBars.push({
        day,
        label: `${WEEKDAYS[weekdayOf(day)] ?? ""} ${monthDay(day)}`,
        segments,
        total: sum(total.hours),
        card,
      });
    }
    const over = dayBars.filter((b) => b.total > target).length;
    const under = dayBars.filter((b) => b.total > 0 && b.total < target).length;

    // A typed list is written to every team the person takes part in: nothing is one team only then.
    const warnings = typedOff ? [] : oneTeamWarnings(caps, id);
    const readOff = mergedDaysOff(caps, id);
    const sameRange = (a: DayRange, b: DayRange): boolean => a.start === b.start && a.end === b.end;
    const sprintName = (teamId: string, sprintId: string): string =>
      sprints.find((s) => s.teamId === teamId && s.sprintId === sprintId)?.name ?? sprintId;
    const bandOf = (
      r: DayRange,
      index: number | undefined,
      status?: "edited" | "removed",
    ): OffBand => {
      const a = parseDay(r.start) ?? from;
      const b = parseDay(r.end) ?? a;
      const warn = warnings.find((w) => w.start <= r.end && w.end >= r.start);
      const cut = cutRange(r, caps, id);
      const beyond = cut.beyond.map((x) => {
        const last = Math.max(...sprints.filter((s) => s.teamId === x.teamId).map((s) => s.end));
        const lastName = sprints.find((s) => s.teamId === x.teamId && s.end === last)?.name ?? "";
        return `${rangeText(parseDay(x.range.start) ?? a, parseDay(x.range.end) ?? b)} is after ${teamName(x.teamId)}'s last sprint (${lastName}): not written.`;
      });
      const parts = new Map<string, string[]>();
      for (const p of cut.parts)
        parts.set(p.teamId, [...(parts.get(p.teamId) ?? []), sprintName(p.teamId, p.sprintId)]);
      const cuts = [...parts].map(([t, names]) => `${teamName(t)} ${names.join(", ")}`).join(", ");
      const warnText = warn
        ? `Off only in ${warn.onlyIn.map(teamName).join(", ")}. Saving adds it to ${warn.missingIn.map(teamName).join(", ")}.`
        : undefined;
      const problem = beyond.length > 0 ? beyond.join(" ") : warnText;
      const range = rangeText(a, b);
      const tag =
        status === "removed" ? " · removed, not saved" : status === "edited" ? " · not saved" : "";
      return {
        start: a,
        end: b + 1,
        range,
        from: r.start,
        to: r.end,
        ...(index === undefined ? {} : { index }),
        ...(status ? { status } : {}),
        ...(warn || beyond.length > 0 ? { warning: true } : {}),
        ...(problem ? { problem } : {}),
        cuts,
        title:
          beyond.length > 0
            ? `${beyond.join(" ")}${tag}`
            : warn && warnText
              ? `${rangeText(parseDay(warn.start) ?? a, parseDay(warn.end) ?? a)} · ${warnText[0]?.toLowerCase() ?? ""}${warnText.slice(1)}${tag}`
              : `${range} · days off${tag}`,
      };
    };
    const off: OffBand[] = [
      ...offList.map((r, i) =>
        bandOf(r, i, typedOff && !readOff.some((x) => sameRange(x, r)) ? "edited" : undefined),
      ),
      ...(typedOff ? readOff.filter((r) => !offList.some((x) => sameRange(x, r))) : []).map((r) =>
        bandOf(r, undefined, "removed"),
      ),
    ];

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

    // One lane per team: a bar per team sprint the person takes part in (FR-003), and an "Add" one where they don't.
    const lanes: TeamLane[] = all.map((team) => {
      const mine = visible.filter((s) => s.teamId === team).sort((a, b) => a.start - b.start);
      const bars: SprintBar[] = [];
      const inIt = mine.map((s) => {
        const cap = edited.find((c) => c.teamId === team && c.sprintId === s.sprintId);
        const taking = cap !== undefined && takesPartIn(cap.people, id);
        const past = s.end < today;
        if (!taking && !past)
          bars.push({
            teamId: team,
            sprintId: s.sprintId,
            name: s.name,
            start: s.start,
            end: s.end + 1,
            segments: [],
            total: 0,
            edited: false,
            past,
            empty: true,
            ...(cap ? { joins: true } : {}),
            title: cap ? `${s.name} · not taking part` : `${s.name} · no ${time.long}`,
          });
        if (cap && taking) {
          const segments = segmentsOf(cap.people[id]?.activities ?? {}, order);
          const total = sum(cap.people[id]?.activities ?? {});
          bars.push({
            teamId: team,
            sprintId: s.sprintId,
            name: s.name,
            start: s.start,
            end: s.end + 1,
            segments,
            total,
            edited: isEdited(id, cap),
            past,
            empty: total === 0,
            title:
              total === 0
                ? `${s.name} · no ${time.long}`
                : `${s.name} · ${segments.map((g) => `${g.key === "" ? "Unassigned" : g.key} ${String(g.hours)}`).join(", ")} · ${hoursText(total)}/day`,
          });
        }
        return data.capacities.some(
          (c) => c.teamId === team && c.sprintId === s.sprintId && takesPartIn(c.people, id),
        );
      });
      const teamOff = teamOffText.get(team);
      const part: TeamPart = {
        teamId: team,
        team: teamName(team),
        ...(teamOff ? { teamOff } : {}),
        taking: mine.filter((_, i) => inIt[i]).map((s) => ({ sprintId: s.sprintId, name: s.name })),
      };
      return { teamId: team, team: teamName(team), bars, part };
    });

    return {
      id,
      name: nameOf(id),
      teams: all.map(teamName),
      over,
      under,
      days: dayBars,
      off,
      daysOff,
      daysOffEdited: typedOff !== undefined,
      daysOffBeyond: daysOffBeyondRows,
      lanes,
    };
  });
  people.sort((a, b) => a.name.localeCompare(b.name));
  return {
    ...empty,
    cadences: cadencesOf(visible),
    people,
    repeatModifier: data.repeatModifier,
    activities,
    ...(workingDays ? { workingDays } : {}),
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
  hours: SharedEdits["hours"] = {},
): SharedEdits {
  return {
    hours: Object.fromEntries(
      Object.entries(hours).map(([id, bySprint]) => [
        id,
        Object.fromEntries(Object.entries(bySprint).map(([k, h]) => [k, { ...h }])),
      ]),
    ),
    daysOff: Object.fromEntries(
      Object.entries(daysOff).map(([id, list]) => [id, list.map((r) => ({ ...r }))]),
    ),
    join: [...membership.join],
    leave: [...membership.leave],
  };
}

/**
 * How many capacities Save would change: the count of the Save dialog (FR-013), worked out from the data held, as
 * the host does from its fresh reads (`CapacityWriter.preview`). Team sprints that cannot be written are not counted.
 */
export function changeCountOf(data: SharedData, edits: SharedEdits, today: Day): number {
  const membership = edits.join.length + edits.leave.length > 0;
  const order = (teamId: string): string[] =>
    data.sprints.filter((s) => s.teamId === teamId).map((s) => s.sprintId);
  const sprints: EditSprint[] = data.sprints.flatMap((s): EditSprint[] => {
    if (s.leftOut) return [];
    const cap = data.capacities.find((c) => c.teamId === s.teamId && c.sprintId === s.sprintId);
    if (!cap) return [];
    const off = data.teamDaysOff.find((d) => d.teamId === s.teamId && d.sprintId === s.sprintId);
    const base: EditSprint = {
      teamId: s.teamId,
      sprintId: s.sprintId,
      start: s.start,
      end: s.end,
      people: cap.people,
      workingDays: s.workingDays,
      ...(off ? { teamDaysOff: off.days } : {}),
    };
    if (!membership || s.end < today) return [base];
    const read = cap.people;
    const taking = participantsWithEdits({
      read,
      edits: { join: edits.join, leave: edits.leave },
      teamId: s.teamId,
      sprintId: s.sprintId,
      teamSprintIds: order(s.teamId),
    });
    return [
      {
        ...base,
        people: Object.fromEntries(
          taking.map((id) => [id, read[id] ?? { activities: { "": 0 }, daysOff: [] }]),
        ),
        joined: taking.filter((id) => !takesPartIn(read, id)),
        left: Object.fromEntries(
          Object.entries(read).filter(([id]) => takesPartIn(read, id) && !taking.includes(id)),
        ),
      },
    ];
  });
  return capacityDiff({
    sprints,
    edits: { hours: edits.hours, daysOff: edits.daysOff },
    today,
  }).length;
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

/** Ranges in date order, those that overlap or touch merged into one (the days off are a set of days). */
export function mergeRanges(list: readonly DayRange[]): DayRange[] {
  const sorted = [...list].sort(
    (a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end),
  );
  const out: DayRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    const next = last && (parseDay(last.end) ?? 0) + 1 >= (parseDay(r.start) ?? 0);
    if (last && next) {
      if (r.end > last.end) last.end = r.end;
    } else out.push({ start: r.start, end: r.end });
  }
  return out;
}

/** A person's days-off list with one more range, in date order (touching ranges merge). */
export function addDaysOff(list: readonly DayRange[], range: DayRange): DayRange[] {
  return mergeRanges([...list, range]);
}

/** A person's days-off list with the range at `index` replaced (touching ranges merge). */
export function changeDaysOff(
  list: readonly DayRange[],
  index: number,
  range: DayRange,
): DayRange[] {
  return mergeRanges(list.map((r, i) => (i === index ? range : r)));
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
  return {
    ...preview,
    diffs: sort(preview.diffs),
    leftOut: sort(preview.leftOut),
  };
}

/** The names the Apply dialog shows for the ids of the diffs, from the data the page has. */
export function applyLabelsOf(
  sprints: SharedData["sprints"],
  names: Readonly<Record<string, string>>,
  activities: CapacityApplyLabels["activities"] = [],
  /** Person key → their photo key (the graph descriptor), when Azure DevOps gave one. */
  photos: Readonly<Record<string, string>> = {},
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
    photo: (p) => photos[p],
    activities,
  };
}

/**
 * Days of each person in a team sprint of the preview that the edited totals leave over or under the daily target
 * (FR-013): a note for the dialog, never a block. Past days are left out (they are not edited); a day with no
 * hours is not "under" (it is a hole). `data` is the data with the membership edits on top.
 */
export function targetNotesOf(input: {
  data: SharedData;
  today: Day;
  diffs: readonly CapacityDiff[];
  hoursEdits?: HoursEdits["hours"];
  daysOff?: Readonly<Record<string, readonly DayRange[]>>;
}): TargetNote[] {
  const { data, today } = input;
  const sprints: EditSprint[] = data.capacities.map((c) => {
    const info = data.sprints.find((s) => s.teamId === c.teamId && s.sprintId === c.sprintId);
    const off = data.teamDaysOff.find((d) => d.teamId === c.teamId && d.sprintId === c.sprintId);
    return {
      ...c,
      ...(off ? { teamDaysOff: off.days } : {}),
      ...(info?.workingDays ? { workingDays: info.workingDays } : {}),
    };
  });
  const edited = withEditedHours(sprints, input.hoursEdits);
  const notes: TargetNote[] = [];
  for (const d of input.diffs) {
    if (d.leftOut || d.remove) continue;
    const sprint = sprints.find((s) => s.teamId === d.teamId && s.sprintId === d.sprintId);
    if (!sprint || sprint.end < today) continue;
    const from = Math.max(sprint.start, today);
    const byDay =
      totalsOf({
        capacities: edited,
        from,
        to: sprint.end,
        ...(sprint.workingDays ? { workingDays: sprint.workingDays } : {}),
        ...(input.daysOff ? { daysOff: input.daysOff } : {}),
      })[d.personId]?.byDay ?? {};
    const totals = Object.entries(byDay)
      .filter(([iso]) => {
        const day = parseDay(iso);
        return day !== undefined && day >= from && day <= sprint.end;
      })
      .map(([, t]) => sum(t.hours));
    const target = data.dailyTarget;
    for (const [kind, days] of [
      ["over", totals.filter((t) => t > target).length],
      ["under", totals.filter((t) => t > 0 && t < target).length],
    ] as const)
      if (days > 0)
        notes.push({
          personId: d.personId,
          teamId: d.teamId,
          sprintId: d.sprintId,
          days,
          kind,
        });
  }
  return notes;
}

type HeldEdits = {
  hours: HoursEdits["hours"];
  daysOff: Record<string, DayRange[]>;
};

/**
 * What stays held after Apply: only the edits of a conflict (a person's hours in that sprint, and their days
 * off), so Keep (mine) can write them next time; everything written is let go.
 */
export function heldAfterApply(held: HeldEdits, conflicts: readonly CapacityDiff[]): HeldEdits {
  const hours: HoursEdits["hours"] = {};
  const daysOff: Record<string, DayRange[]> = {};
  for (const c of conflicts) {
    const key = sprintKey(c);
    const typed = held.hours[c.personId]?.[key];
    if (typed) hours[c.personId] = { ...hours[c.personId], [key]: typed };
    const off = held.daysOff[c.personId];
    if (off) daysOff[c.personId] = off;
  }
  return { hours, daysOff };
}

/** Take (theirs): the person's typed hours in that sprint and their typed days off go; Azure DevOps' stay. */
export function withoutConflict(held: HeldEdits, diff: CapacityDiff): HeldEdits {
  const { [sprintKey(diff)]: _gone, ...rest } = held.hours[diff.personId] ?? {};
  const hours = { ...held.hours };
  if (Object.keys(rest).length > 0) hours[diff.personId] = rest;
  else delete hours[diff.personId];
  const { [diff.personId]: _off, ...daysOff } = held.daysOff;
  return { hours, daysOff };
}
