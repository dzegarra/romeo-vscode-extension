// The Members capacity view's model (045/FR-001–FR-005): the host's `sharedData`, the typed hours and the
// lead's days off turned into rows: a header of day bars per person, one lane of team sprint bars per team, and
// days off. No logic of its own: it puts the pure functions of `core/planner/people/` side by side (the day
// totals are `memberEdits.totalsOf`). Positions are days, an end is exclusive.
import type { Cadence, CadenceSprint } from "../../core/planner/cadences.ts";
import { dayToIso, parseDay, weekdayOf, type Day } from "../../core/planner/dates.ts";
import { isOpenCategory } from "../../core/planner/items.ts";
import { mergedLabel } from "../../core/timeline/sprintMerge.ts";
import {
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
  type EditSprint,
  type Hours,
  type SharedEdits as HoursEdits,
  sprintKey,
  totalsOf,
  withEditedHours,
  workingDayList,
} from "../../core/planner/people/memberEdits.ts";
import { expandRanges, type DayRange } from "../../core/team/daysOff.ts";
import { monthDay, rangeText } from "../../core/board/dateText.ts";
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
import type { PlanItem, SharedData } from "../plannerProtocol.ts";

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
  /** Ranges being added to a person's list (061): shown as edited days off until the write is answered. */
  adding?: Readonly<Record<string, readonly DayRange[]>>;
  /** The typed hours (person → "team/sprint" → activity → h/day), in place of the ones read. */
  hoursEdits?: HoursEdits["hours"];
  /** The plan's open assignees (`openWork`), by team name (060/FR-007). */
  work?: readonly Work[];
}

/** A person with open work of a planner team. */
export interface Work {
  personId: string;
  team: string;
}

/**
 * Who has open work in the plan, and their names (060/FR-007): the assignees of the planner teams' PBIs and Bugs that
 * are not done; not of Features or Epics, nor of items loaded only as parents or link ends.
 */
export function openWork(
  items: readonly Pick<PlanItem, "level" | "category" | "lane" | "assignee" | "outside">[],
): { work: Work[]; names: Record<string, string> } {
  const work = new Map<string, Work>();
  const names: Record<string, string> = {};
  for (const { level, category, lane, assignee, outside } of items) {
    if (level !== "requirement" && level !== "bug") continue;
    if (!isOpenCategory(category)) continue;
    if (outside || lane === undefined || !assignee) continue;
    work.set(`${assignee.key}/${lane}`, { personId: assignee.key, team: lane });
    names[assignee.key] = assignee.name;
  }
  return { work: [...work.values()], names };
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
  // A release iteration may have begun months ago: it does not say where the view starts (060/FR-006).
  const own = current.filter((s) => !s.wholeRelease);
  const from =
    own.length > 0
      ? Math.min(...own.map((s) => s.start))
      : sprints.some((s) => s.wholeRelease) || upcoming.length === 0
        ? today
        : Math.min(...upcoming.map((s) => s.start));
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

  // Only a team with a current or future sprint in the release has lanes (060/FR-008).
  const laneTeams = teamOrder.filter((t) =>
    sprints.some((s) => s.teamId === t && !s.afterRelease && s.end >= today),
  );
  const work = input.work ?? [];
  const working = new Set(work.map((w) => `${w.personId}/${w.team}`));
  const workIds = work
    .filter((w) => laneTeams.some((t) => teamName(t) === w.team))
    .map((w) => w.personId);
  const personIds = [
    ...new Set([
      ...data.capacities.flatMap((c) => Object.keys(c.people)),
      ...Object.values(data.members ?? {}).flat(),
      ...workIds,
    ]),
  ];
  const teamsOfPerson = (id: string): string[] =>
    laneTeams.filter(
      (t) =>
        data.capacities.some((c) => c.teamId === t && takesPartIn(c.people, id)) ||
        data.members?.[t]?.includes(id) === true ||
        working.has(`${id}/${teamName(t)}`),
    );
  const heldOff: Record<string, readonly DayRange[]> = { ...input.daysOff };
  for (const [id, ranges] of Object.entries(input.adding ?? {}))
    heldOff[id] = mergeRanges([...(heldOff[id] ?? mergedDaysOff(caps, id)), ...ranges]);
  const edited = withEditedHours(caps, input.hoursEdits);
  const totals = totalsOf({
    capacities: edited,
    from,
    to: until,
    ...wd,
    daysOff: heldOff,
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
      return [team, `Team days off: ${text || "None"}`] as const;
    }),
  );
  const target = data.dailyTarget;
  const isEdited = (personId: string, c: { teamId: string; sprintId: string }): boolean =>
    input.hoursEdits?.[personId]?.[sprintKey(c)] !== undefined;

  const people: PersonRow[] = personIds.map((id): PersonRow => {
    const all = teamsOfPerson(id);
    const typedOff = heldOff[id];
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
        ...(warn && beyond.length === 0 ? { copyable: true } : {}),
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
      // A team whose members were not read is absent: nothing is said of it (060/FR-010).
      const members = data.members?.[team];
      const part: TeamPart = {
        ...(members && !members.includes(id) ? { notMember: true as const } : {}),
        teamId: team,
        team: teamName(team),
        ...(teamOff ? { teamOff } : {}),
        taking: mine.filter((_, i) => inIt[i]).map((s) => ({ sprintId: s.sprintId, name: s.name })),
      };
      const cut = bars.map((b) => (b.start < from ? { ...b, drawnFrom: from } : b));
      return { teamId: team, team: teamName(team), bars: cut, part };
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
  // Someone with no lane has no link to the plan that can be drawn.
  const shown = people.filter((p) => p.lanes.length > 0);
  shown.sort((a, b) => a.name.localeCompare(b.name));
  return {
    ...empty,
    cadences: cadencesOf(visible),
    people: shown,
    repeatModifier: data.repeatModifier,
    activities,
    ...(workingDays ? { workingDays } : {}),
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

/**
 * A person's days-off list with the given days flipped: a day off becomes a working day and the other way round.
 * Contiguous calendar days (end inclusive) are rebuilt into ranges in date order.
 */
export function toggleDaysOff(list: readonly DayRange[], days: readonly string[]): DayRange[] {
  const set = new Set<Day>();
  for (const r of list) {
    const a = parseDay(r.start);
    const b = parseDay(r.end);
    if (a === undefined || b === undefined) continue;
    for (let x = a; x <= b; x++) set.add(x);
  }
  for (const iso of new Set(days)) {
    const x = parseDay(iso);
    if (x === undefined) continue;
    if (set.has(x)) set.delete(x);
    else set.add(x);
  }
  const sorted = [...set].sort((a, b) => a - b);
  const out: DayRange[] = [];
  let from: Day | undefined;
  let prev: Day | undefined;
  for (const x of sorted) {
    if (from !== undefined && prev !== undefined && x !== prev + 1) {
      out.push({ start: dayToIso(from), end: dayToIso(prev) });
      from = undefined;
    }
    from ??= x;
    prev = x;
  }
  if (from !== undefined && prev !== undefined)
    out.push({ start: dayToIso(from), end: dayToIso(prev) });
  return out;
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
