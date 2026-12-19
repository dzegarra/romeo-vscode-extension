// The Capacity planner's board (035/FR-001–FR-004): what the People layout (`people/layout.ts`) and the meters
// (`people/load.ts`, `availability.ts`, `conversion.ts`) say, as the models `PeopleBoard` draws. Pure; the page only
// holds the folds and the grouping. Sprints are matched by name (the last segment of the iteration path).
import { createElement } from "react";
import { workingDaysBetween, type Day } from "../../core/planner/dates.ts";
import { unitsOfHours } from "../../core/planner/people/conversion.ts";
import { unitsOf, type CapacityUnits } from "../../core/planner/people/units.ts";
import { capacitySummary } from "../../core/planner/people/summary.ts";
import { capacityTone } from "../../core/planner/people/capacityTone.ts";
import { personMeter as personMeterOf } from "../../core/planner/people/personMeter.ts";
import {
  daysOffIn,
  teamHours,
  workingDaysOf,
  type Availability,
} from "../../core/planner/people/availability.ts";
import {
  layoutByPerson,
  layoutByTeam,
  personPieces,
  type PiecePart,
  type PeopleCard,
  type PeopleInput,
  type PeopleLane,
  type SprintMeter,
} from "../../core/planner/people/layout.ts";
import { DEFAULT_CONVERSION } from "../../core/planner/people/settings.ts";
import type { JoinEdit, MembershipEdits } from "../../core/planner/people/participation.ts";
import { peopleActivities } from "../../core/planner/people/activities.ts";
import {
  activityNeeds,
  itemsInActivity,
  itemsOfPersonIn,
  meterOf,
  type LoadItem,
  type Meter,
} from "../../core/planner/people/load.ts";
import type {
  CadenceSprint,
  CapacityData,
  PlanItem,
  PlanSnapshot,
  PlanType,
} from "../plannerProtocol.ts";
import { PersonAvatar } from "../components/Avatar/PersonAvatar.tsx";
import { amountText, meterTip, type LoadMeterModel } from "../components/LoadMeter/LoadMeter.tsx";
import {
  capacityBreakdown,
  activityBreakdown,
  type CapacityBreakdown,
  type ActivityBreakdown,
} from "../../core/planner/people/breakdown.ts";
import { activityMeterOf } from "../components/ActivityBar/ActivityBar.tsx";
import type {
  PeopleAxisRow,
  PeopleDates,
  PeopleBoardLabels,
  PeopleBoardNote,
  PeopleCellModel,
  PeopleGroupModel,
  PeopleLaneModel,
} from "../components/PeopleBoard/PeopleBoard.tsx";
import type { OutsideMark, PlanItemModel } from "../components/PlanCard/planCardTypes.ts";
import { TeamBadge } from "../components/TeamBadge/TeamBadge.tsx";
import type { TypeInfo } from "../components/types.ts";
import { teamsOf } from "./board.ts";
import { stableFn } from "./stableModel.ts";
import type { DropLane } from "./capacityDrop.ts";

/** Pixels per day of the board: a two-week sprint is 180 px. */
export const PX_PER_DAY = 180 / 14;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthDay = (day: Day): string => {
  const d = new Date(day * 86_400_000);
  return `${MONTHS[d.getUTCMonth()] ?? ""} ${String(d.getUTCDate())}`;
};
const dates = (s: CadenceSprint): string => {
  const a = monthDay(s.start);
  const b = monthDay(s.end);
  return a.slice(0, 3) === b.slice(0, 3) ? `${a} – ${b.slice(4)}` : `${a} – ${b}`;
};

// The same element for the same name at every build, so an equal lane stays equal (056/D5).
const badges = new Map<string, ReturnType<typeof createElement>>();
const teamBadge = (name: string) => {
  let el = badges.get(name);
  if (!el) badges.set(name, (el = createElement(TeamBadge, { name, size: "sm" })));
  return el;
};
const faces = new Map<string, ReturnType<typeof createElement>>();
const faceOf = (person: string, name: string) => {
  const key = `${person}\0${name}`;
  let el = faces.get(key);
  if (!el) faces.set(key, (el = createElement(PersonAvatar, { person, name, size: "sm" })));
  return el;
};
const NO_ACTION = (): void => undefined;

const nameKeys = new Map<string, string>();
/** The sprint's name in lower case; remembered, as the builder asks for it in loops over the whole data. */
const nameKey = (path: string): string => {
  let key = nameKeys.get(path);
  if (key === undefined) {
    key = (path.split("\\").pop() ?? path).toLowerCase();
    if (nameKeys.size > 5000) nameKeys.clear();
    nameKeys.set(path, key);
  }
  return key;
};
const round1 = (n: number): number => Math.round(n * 10) / 10;

export const PEOPLE_LABELS: PeopleBoardLabels = {
  more: (count, over) => `+${String(count)} more${over ? ` · ${over} over` : ""}`,
  moreTip: "Opens the whole row: every item of this person in every sprint",
  showMore: "▾ Show more",
  showLess: "▴ Show less",
  foldAll: "Fold all",
  unfoldAll: "Unfold all",
  loading: "Loading the people",
};

export interface CapacityBoardInput {
  plan: PlanSnapshot;
  capacity?: CapacityData;
  grouping: "team" | "person";
  today: Day;
  /** The lanes shown whole (all their cards). */
  open: ReadonlySet<string>;
  /** The Unassigned section of By person is open though it has many items. */
  unassignedOpen: boolean;
  onToggleUnassigned?: () => void;
  /** The Capacity page action of the No activity group: the team and the sprint's iteration path (or name). */
  onOpenCapacityPage?: (team: string, sprint: string) => void;
  /** The join edits held on the screen (045/FR-018): the popup shows them as added. */
  membership?: MembershipEdits;
  /** Add in a team sprint's people popup: this sprint only, or from it on. */
  onJoin?: (edit: JoinEdit) => void;
}

export interface CapacityBoardModel {
  axisRows: PeopleAxisRow[];
  /** The days of the axis: the date row's months, today's chip and the Now line. */
  axisDates: PeopleDates;
  /** The corner line under the sprint rows: "2 teams". */
  axisLabel: string;
  groups: PeopleGroupModel[];
  /** By team: each `section` group is a team cell left of the labels, its first row the "Team sprints" line (051/FR-006). */
  teamColumn: boolean;
  note?: PeopleBoardNote;
  /** How capacity is counted, in words; none: capacity is Off. */
  modeLabel?: string;
  /** How capacity is counted, in one line (047/FR-009); none: capacity is Off. */
  summary?: string;
  /** The label after the numbers of a meter: the time unit in Task hours, the estimate's short name in estimates. */
  unit: string;
  /** The project's units (048), for the card. */
  units: CapacityUnits;
  unassigned: number;
  withoutActivity: number;
  noVelocity: string[];
  /** Every lane key, and those whose cells hide cards (for "Fold all"). */
  laneKeys: string[];
  /** What a drop on each lane means (035/FR-015), by lane key. */
  dropLanes: ReadonlyMap<string, DropLane>;
  /** The hover card of each person's meter, by its `capacityKey`; built only when the card shows (047). */
  capacityTips: ReadonlyMap<string, () => CapacityTip>;
}

/** What the hover card of a meter shows: the steps behind it and what the plain hover said before the card. */
export interface CapacityTip {
  /** The old hover text (the work split, "over in …", the days off). */
  text: string;
  /** The model the meter is drawn with. */
  meter: LoadMeterModel;
  mode: "taskHours" | "pbiEstimates";
  /** The project's units (048): the card's labels. */
  units: CapacityUnits;
  sprintName: string;
  /** "6 of 10 days left", "starts Jan 25", "ended Jan 8". */
  when?: string;
  activities: readonly string[];
  velocitySprints?: number;
  /** A person's meter. */
  breakdown?: CapacityBreakdown;
  /** An activity bar. */
  activity?: ActivityBreakdown;
  /** A By person piece. */
  piece?: { person: string; parts: readonly PiecePart[] };
}

/** What the card's sub line says about the sprint's time. */
function whenOf(sprint: { start: Day; end: Day }, today: Day): string {
  if (sprint.end < today) return `ended ${monthDay(sprint.end)}`;
  if (sprint.start > today) return `starts ${monthDay(sprint.start)}`;
  const range = { path: "", start: sprint.start, finish: sprint.end };
  const left = workingDaysOf({ sprint: range, teamDaysOff: [], daysOff: [], fromToday: today });
  const whole = workingDaysOf({ sprint: range, teamDaysOff: [], daysOff: [] });
  return `${String(left)} of ${String(whole)} days left`;
}

interface TeamSpan {
  /** The sprint under the team's own name (the one its items' iteration paths and Capacity pages use). */
  sprint: CadenceSprint;
  /** The cadence's name: merged when the teams' names differ ("Sprint 74" for "UI Sprint 74" and "Platform Sprint 74"). */
  label: string;
  x: number;
  w: number;
}

/** One cadence's sprints of a team, placed on the days of the release. */
function spansOf(plan: PlanSnapshot, team: string, origin: Day): TeamSpan[] {
  const sprints = plan.cadences
    .filter((c) => c.teams.includes(team))
    .flatMap((c) => c.sprints)
    .sort((a, b) => a.start - b.start);
  return sprints.map((sprint, i) => {
    const next = sprints[i + 1];
    const finish = next ? next.start : sprint.end + 1;
    const own = sprint.teamNames?.[team];
    return {
      sprint: own ? { ...sprint, name: own } : sprint,
      label: sprint.name,
      x: Math.round((sprint.start - origin) * PX_PER_DAY),
      w: Math.round((finish - sprint.start) * PX_PER_DAY),
    };
  });
}

const typeOf = (types: readonly PlanType[] | undefined, name: string): TypeInfo => {
  const found = types?.find((t) => t.name === name);
  return found
    ? { name: found.name, color: found.color, icon: found.icon }
    : { name, color: "var(--fg-muted)", icon: "" };
};

const toModel = (m: Meter, extra: Partial<LoadMeterModel> = {}): LoadMeterModel => ({
  planned: round1(m.inProgress + m.notStarted),
  done: m.done,
  inProgress: m.inProgress,
  capacity: m.capacity ?? 0,
  ...(m.capacity === undefined ? { estimated: true } : {}),
  unit: m.unit,
  ...extra,
});

/** A past sprint's meter: capacity is not read; the work is the capacity (a full bar, never over, just the total). */
const asPast = (m: LoadMeterModel): LoadMeterModel => {
  const { tip: _tip, over: _over, sprintCapacity: _scale, daysOff: _off, ...rest } = m;
  return { ...rest, past: true };
};

/** By person: the colour of the count (051/FR-005). */
const withTone = (m: LoadMeterModel): LoadMeterModel => {
  const tone = capacityTone(m);
  return tone ? { ...m, tone } : m;
};

/** The Capacity planner's board from the plan and the capacity reads. */
export function buildCapacityBoard(input: CapacityBoardInput): CapacityBoardModel {
  const { plan, capacity, grouping, today } = input;
  const mode = capacity?.mode;
  const units = capacity?.units ?? unitsOf(undefined);
  const unit =
    mode === "taskHours" ? units.time.short : mode === "pbiEstimates" ? units.estimate.short : "";
  const teams = teamsOf(plan);
  // One shared day axis, from the earliest sprint of the teams shown: no blank span before it.
  const shown = teams.filter(
    (t) =>
      plan.items.some((i) => i.lane === t) ||
      (capacity?.availability ?? []).some((a) => a.team === t),
  );
  const releaseStart = Math.min(
    ...plan.cadences
      .filter((c) => (shown.length ? shown : teams).some((t) => c.teams.includes(t)))
      .flatMap((c) => c.sprints.map((s) => s.start)),
    Number.MAX_SAFE_INTEGER,
  );
  const origin =
    Number.isFinite(releaseStart) && releaseStart < Number.MAX_SAFE_INTEGER ? releaseStart : today;
  /** A sprint that ended before today: capacity is not read for it. */
  const isPast = (sprint: { end: Day }): boolean => sprint.end < today;
  const pastOf = (sprint: { end: Day }, m: LoadMeterModel): LoadMeterModel =>
    isPast(sprint) ? asPast(m) : m;
  const axisSprints = plan.cadences
    .filter((c) => (shown.length ? shown : teams).some((t) => c.teams.includes(t)))
    .flatMap((c) => c.sprints);
  const spans = new Map(teams.map((t) => [t, spansOf(plan, t, origin)]));
  const requirement = capacity?.requirementType ?? plan.levels.requirement.types[0] ?? "";
  const modeLabel =
    mode === "taskHours"
      ? "Task hours"
      : mode === "pbiEstimates"
        ? `${requirement} estimates`
        : undefined;

  const summary =
    mode && modeLabel
      ? capacitySummary({
          mode,
          conversion: capacity?.conversion ?? DEFAULT_CONVERSION,
          activityCapacity: capacity?.activityCapacity === "perActivity" ? "perActivity" : "total",
          units,
        }).replace(/^(PBI estimates|Task hours)/, modeLabel)
      : undefined;

  const axisDates: PeopleDates = {
    start: origin,
    end: Math.max(origin, ...axisSprints.map((s) => s.end)),
    today,
  };

  // Axis: one row per cadence, led by the badges of its teams shown (teams with the same sprint dates share one).
  const axisRows: PeopleAxisRow[] = plan.cadences
    .filter((c) => c.teams.some((t) => (shown.length ? shown : teams).includes(t)))
    .map((c) => {
      const rowTeams = c.teams.filter((t) => (shown.length ? shown : teams).includes(t));
      const team = rowTeams[0] ?? "";
      const own = spans.get(team) ?? spansOf(plan, team, origin);
      return {
        key: c.key,
        teams: rowTeams,
        columns: own.map((sp) => ({
          key: String(sp.sprint.start),
          label: sp.label,
          sub: dates(sp.sprint),
          x: sp.x,
          w: sp.w,
          current: sp.sprint.start <= today && today <= sp.sprint.end,
        })),
      };
    });

  // People: the Capacity pages' members, with their activities (activities with hours) in each team.
  const names = new Map((capacity?.people ?? []).map((p) => [p.key, p.name]));
  // The plan's own assignees (every mode, capacity Off too): their names, and a lane for each.
  for (const i of plan.items)
    if (i.assignee && !names.has(i.assignee.key)) names.set(i.assignee.key, i.assignee.name);
  const members = peopleActivities(capacity?.availability ?? []);
  const loads = capacity?.loads ?? [];
  const loadOf = new Map(loads.map((l) => [l.item.id, l.item]));
  const cardsRaw = plan.items.filter(
    (i): i is PlanItem & { lane: string } =>
      (i.level === "requirement" || i.level === "bug") && i.lane !== undefined,
  );
  const cards: PeopleCard[] = cardsRaw.map((i) => {
    const assignee = i.assignee?.key;
    return {
      id: i.id,
      kind: i.level === "bug" ? "bug" : "requirement",
      category: i.category,
      team: i.lane,
      sprint: nameKey(i.iterationPath),
      ...(assignee ? { assignee } : {}),
      ...(capacity?.itemActivities?.[String(i.id)]
        ? { activity: capacity.itemActivities[String(i.id)] as string }
        : {}),
    };
  });
  const layoutInput: PeopleInput = {
    teams,
    sprints: Object.fromEntries(
      teams.map((t) => [t, (spans.get(t) ?? []).map((sp) => nameKey(sp.sprint.name))]),
    ),
    activities: capacity?.activities ?? [],
    ...(mode ? { mode } : {}),
    people: [...members]
      .map(([key, m]) => ({
        key,
        name: names.get(key) ?? key,
        teams: [...m.teams],
        activities: Object.fromEntries(
          Object.entries(m.activities).map(([t, set]) => [t, [...set]]),
        ),
      }))
      .concat(
        [...names]
          .filter(([key]) => !members.has(key))
          .map(([key, name]) => ({ key, name, teams: [], activities: {} })),
      ),
    cards,
  };

  // Meters.
  const conversion = capacity?.conversion;
  const velocityOfTeam = (team: string): number | undefined =>
    capacity?.velocity.find((v) => v.team === team)?.value;
  const availability = capacity?.availability ?? [];
  const perActivity = capacity?.activityCapacity === "perActivity";
  const meterData = {
    availability,
    loads,
    velocity: capacity?.velocity ?? [],
    ...(conversion ? { conversion } : {}),
  };
  // The meter reads only the availability and the loads of its team and sprint: grouped once.
  const bucket = <T>(rows: readonly T[], at: (r: T) => [string, string]): Map<string, T[]> => {
    const out = new Map<string, T[]>();
    for (const r of rows) {
      const [team, path] = at(r);
      const key = `${team}|${path.toLowerCase()}`;
      const list = out.get(key);
      if (list) list.push(r);
      else out.set(key, [r]);
    }
    return out;
  };
  const availBy = bucket(availability, (a) => [a.team, a.sprint]);
  const loadsBy = bucket(loads, (l) => [l.team, l.sprint]);
  const sprintSlices = new Map<string, typeof meterData>();
  const sprintData = (team: string, path: string): typeof meterData => {
    const key = `${team}|${path.toLowerCase()}`;
    let slice = sprintSlices.get(key);
    if (!slice) {
      slice = { ...meterData, availability: availBy.get(key) ?? [], loads: loadsBy.get(key) ?? [] };
      sprintSlices.set(key, slice);
    }
    return slice;
  };
  // One read per person, team and sprint: the meter, the days off and the free room ask for the same one.
  const reads = new Map<string, ReturnType<typeof personMeterOf>>();
  const sprintReads = (person: string, team: string, sprint: CadenceSprint) => {
    const key = `${person}|${team}|${sprint.name}`;
    let read = reads.get(key);
    if (!read) {
      const path = sprint.teamPaths?.[team] ?? sprint.name;
      read = personMeterOf(sprintData(team, path), mode ?? "pbiEstimates", [person], team, {
        path,
        start: sprint.start,
        end: sprint.end,
      });
      reads.set(key, read);
    }
    return read;
  };
  const availOf = (person: string, team: string, sprint: CadenceSprint): Availability | undefined =>
    sprintReads(person, team, sprint).availability;
  const itemsIn = (team: string, sprint: CadenceSprint, who?: string): LoadItem[] =>
    loads
      .filter(
        (l) =>
          l.team === team &&
          nameKey(l.sprint) === nameKey(sprint.name) &&
          (who === undefined || l.item.assignee === who),
      )
      .map((l) => l.item);
  const capacityTips = new Map<string, () => CapacityTip>();
  const personMeter = (
    person: string,
    team: string,
    sprint: CadenceSprint,
  ): { meter: Meter; model: LoadMeterModel } | undefined => {
    if (!mode) return undefined;
    const { meter, capacity: cap, availability: a } = sprintReads(person, team, sprint);
    const off = a
      ? daysOffIn(a, { path: sprint.name, start: sprint.start, finish: sprint.end })
      : [];
    // `perActivity` (045/FR-022): over in one activity of their own hours counts as over.
    const overIn =
      mode === "taskHours" && a && perActivity
        ? Object.entries(a.hours)
            .filter(([act]) => act !== "")
            .filter(
              ([act, hrs]) =>
                meterOf(itemsOfPersonIn(itemsIn(team, sprint, person), person, act), hrs, unit)
                  .over,
            )
            .map(([act]) => act)
        : [];
    const model = toModel(meter, {
      ...(overIn.length > 0
        ? {
            over: true,
            tip: `${amountText(meter.done, meter.inProgress, meter.notStarted, meter.capacity ?? 0, unit)}: over in ${overIn.join(", ")}`,
          }
        : {}),
      ...(cap && cap.full > cap.value ? { sprintCapacity: cap.full } : {}),
      ...(off.length > 0 ? { daysOff: `Off on ${off.map((d) => d.slice(5)).join(", ")}` } : {}),
    });
    const capacityKey = `${person}|${team}|${sprint.name}`;
    const shown = pastOf(sprint, { ...model, capacityKey });
    capacityTips.set(capacityKey, () => ({
      breakdown: {
        ...capacityBreakdown(
          meterData,
          mode,
          [person],
          team,
          { path: sprint.teamPaths?.[team] ?? sprint.name, start: sprint.start, end: sprint.end },
          { activityCapacity: perActivity ? "perActivity" : "total", past: isPast(sprint) },
        ),
        person: names.get(person) ?? person,
      },
      text: [meterTip(shown), shown.past ? undefined : model.daysOff].filter(Boolean).join(". "),
      meter: shown,
      mode,
      units,
      sprintName: sprint.name,
      when: whenOf(sprint, input.today),
      activities: capacity?.activities ?? [],
      ...(conversion?.kind === "velocity" ? { velocitySprints: conversion.sprints } : {}),
    }));
    return { meter, model: shown };
  };

  /** `total`: an activity bar is a guide against the total hours of the people with hours in it, never red (FR-022). */
  const activityMeter = (
    team: string,
    sprint: CadenceSprint,
    activity: string,
    m: Parameters<typeof activityMeterOf>[0],
  ): LoadMeterModel => {
    const meter = activityMeterOf(m);
    if (perActivity || m.hours <= 0 || activityHours(team, sprint, activity) <= 0) return meter;
    const { tip: _tip, ...rest } = meter;
    return {
      ...rest,
      neverOver: true,
      tip: `${activity}: ${amountText(m.done, m.inProgress, m.notStarted, m.hours, m.unit ?? units.time.short)}`,
    };
  };
  /** The hours an activity's bar is against in a sprint: the activity's own (`perActivity`) or the total of the people with it (`total`). */
  const barHours = (team: string, sprint: CadenceSprint, activity: string): number =>
    perActivity
      ? activityHours(team, sprint, activity)
      : availability
          .filter(
            (a) =>
              a.team === team &&
              nameKey(a.sprint) === nameKey(sprint.name) &&
              (a.hours[activity] ?? 0) > 0,
          )
          .reduce((n, a) => n + Object.values(a.hours).reduce((x, h) => x + h, 0), 0);

  const activityOf = (id: number): string | undefined => capacity?.itemActivities?.[String(id)];
  /** PBI estimates: hours of an activity converted to estimate units in a sprint of a team; none: no conversion. */
  const unitsIn = (team: string, sprint: CadenceSprint, hours: number): number | undefined => {
    if (!conversion) return undefined;
    const same = availability.filter(
      (x) => x.team === team && nameKey(x.sprint) === nameKey(sprint.name),
    );
    const units = unitsOfHours(conversion, hours, {
      hours: teamHours(same),
      ...(velocityOfTeam(team) === undefined ? {} : { velocity: velocityOfTeam(team) as number }),
    });
    return units === undefined ? undefined : round1(units);
  };
  const activityHours = (team: string, sprint: CadenceSprint, activity: string): number =>
    availability
      .filter((a) => a.team === team && nameKey(a.sprint) === nameKey(sprint.name))
      .reduce((n, a) => n + (a.hours[activity] ?? 0), 0);
  /** The estimates of an activity's items (assigned or in the pool) in a sprint of a team. */
  const activityItems = (team: string, sprint: CadenceSprint, activity: string): LoadItem[] =>
    itemsIn(team, sprint).filter((i) => activityOf(i.id) === activity);
  /** The card of an activity bar (047): the people behind it, built when the card shows; the bar carries the key. */
  const withActivityCard = (
    team: string,
    sprint: CadenceSprint,
    activity: string,
    items: () => LoadItem[],
    model: LoadMeterModel,
  ): LoadMeterModel => {
    if (!mode) return model;
    const capacityKey = `activity|${team}|${sprint.name}|${activity}`;
    const shown = { ...model, capacityKey };
    capacityTips.set(capacityKey, () => {
      const b = activityBreakdown(
        meterData,
        mode,
        team,
        { path: sprint.teamPaths?.[team] ?? sprint.name },
        activity,
        { activityCapacity: perActivity ? "perActivity" : "total", items: items() },
      );
      return {
        text: meterTip(shown),
        meter: shown,
        mode,
        units,
        sprintName: sprint.name,
        when: whenOf(sprint, input.today),
        activities: capacity?.activities ?? [],
        ...(conversion?.kind === "velocity" ? { velocitySprints: conversion.sprints } : {}),
        activity: {
          ...b,
          people: b.people.map((p) => ({ ...p, person: names.get(p.person) ?? p.person })),
        },
      };
    });
    return shown;
  };
  /** PBI estimates, an activity group's bar in each sprint: its items against the members' hours converted (FR-013). */
  const estimateBars = (team: string, own: readonly TeamSpan[], activity: string) =>
    own.map((sp) => {
      const hours = unitsIn(team, sp.sprint, barHours(team, sp.sprint, activity)) ?? 0;
      const m = meterOf(activityItems(team, sp.sprint, activity), hours, unit);
      return {
        key: String(sp.sprint.start),
        x: sp.x,
        w: sp.w,
        meter: withActivityCard(
          team,
          sp.sprint,
          activity,
          () => activityItems(team, sp.sprint, activity),
          pastOf(
            sp.sprint,
            activityMeter(team, sp.sprint, activity, {
              activity: activity,
              done: m.done,
              inProgress: m.inProgress,
              notStarted: m.notStarted,
              hours,
              unit,
            }),
          ),
        ),
      };
    });
  /** The free room of an activity in a sprint: each person with the activity once, their capacity there less their total load, done included (FR-010). */
  const freeRoom = (team: string, sprint: CadenceSprint, activity: string): number => {
    const seen = new Set<string>();
    let room = 0;
    for (const a of availability) {
      if (a.team !== team || nameKey(a.sprint) !== nameKey(sprint.name)) continue;
      if ((a.hours[activity] ?? 0) <= 0 || seen.has(a.person)) continue;
      seen.add(a.person);
      if (!perActivity) {
        // `total`: their whole capacity there less all their total load, in any activity (FR-022).
        const { meter } = sprintReads(a.person, team, sprint);
        room += Math.max(
          0,
          (meter.capacity ?? 0) - meter.done - meter.inProgress - meter.notStarted,
        );
        continue;
      }
      const cap = unitsIn(team, sprint, a.hours[activity] ?? 0) ?? 0;
      const mine = meterOf(
        activityItems(team, sprint, activity).filter((i) => i.assignee === a.person),
        undefined,
        unit,
      );
      room += Math.max(0, cap - mine.done - mine.inProgress - mine.notStarted);
    }
    return round1(room);
  };

  const participation = (team: string, sprint: string) =>
    (capacity?.participation ?? []).find(
      (p) => p.team === team && nameKey(p.sprint) === nameKey(sprint),
    );

  // Cards.
  const teamIndex = (team: string): number => Math.max(0, teams.indexOf(team));
  const cardById = new Map(cardsRaw.map((i) => [i.id, i]));
  const cardModel = (id: number): PlanItemModel | undefined => {
    const item = cardById.get(id);
    if (!item) return undefined;
    const load = loadOf.get(id);
    const amount = mode === "pbiEstimates" ? load?.amount : undefined;
    const activity = mode === "pbiEstimates" ? activityOf(id) : undefined;
    // PBI estimates: an assignee with no hours in the item's activity in its sprint (035/FR-014).
    // Past sprints: capacity is not read, so there is nothing to warn about.
    const sprintOfItem = (spans.get(item.lane) ?? []).find(
      (sp) => nameKey(sp.sprint.name) === nameKey(item.iterationPath),
    );
    const noCapacity =
      activity !== undefined && item.assignee && !(sprintOfItem && isPast(sprintOfItem.sprint))
        ? (() => {
            const mine = availability.find(
              (a) =>
                a.person === item.assignee?.key &&
                a.team === item.lane &&
                nameKey(a.sprint) === nameKey(item.iterationPath),
            );
            // `total`: no hours at all in the sprint; `perActivity`: none in the item's activity (FR-022).
            return perActivity
              ? (mine?.hours[activity] ?? 0) <= 0
              : Object.values(mine?.hours ?? {}).reduce((n, h) => n + h, 0) <= 0;
          })()
        : false;
    const out = capacity?.outside?.[String(id)];
    const outPart = out ? participation(out.team, out.sprint) : undefined;
    const outside: OutsideMark | undefined =
      out && outPart
        ? (() => {
            const name = capacity?.people?.find((p) => p.key === out.person)?.name ?? out.person;
            const { teamId, sprintId } = outPart;
            return {
              text:
                out.reason === "notMember"
                  ? `${name} is not a member of ${out.team}`
                  : `${name} has no capacity in ${out.team} · ${out.sprint}`,
              action: `Add ${name} to this sprint`,
              added: joinedOf(outPart).has(out.person),
              ...(input.onJoin
                ? {
                    onAdd: stableFn(
                      input.onJoin,
                      `card|${out.person}|${teamId}|${sprintId}`,
                      () => () =>
                        input.onJoin?.({
                          personId: out.person,
                          teamId,
                          fromSprintId: sprintId,
                          onlyThis: true,
                        }),
                    ),
                  }
                : {}),
            };
          })()
        : undefined;
    return {
      level: item.level === "bug" ? "bug" : "requirement",
      id,
      title: item.title,
      type: typeOf(plan.types, item.type),
      category: item.category,
      hue: `var(--team-${String(teamIndex(item.lane) % 8)})`,
      tone: item.tone,
      badges: item.badges,
      effort:
        amount !== undefined
          ? String(amount)
          : item.effort === undefined
            ? "–"
            : `${String(item.effort)}d`,
      // No avatar: the card always sits in its person's lane (or a pool).
      ...(activity ? { activity } : {}),
      ...(noCapacity && activity ? { noCapacity: activity } : {}),
      ...(outside ? { outside } : {}),
    };
  };

  const laneKeys: string[] = [];
  const dropLanes = new Map<string, DropLane>();
  const cellsOf = (
    lane: PeopleLane,
    withMeter: (sprint: CadenceSprint) => LoadMeterModel | undefined,
  ) => {
    const own = spans.get(lane.team) ?? [];
    const dropCells: { col: number; sprint: string }[] = [];
    dropLanes.set(lane.key, {
      team: lane.team,
      kind: lane.kind === "person" ? "person" : "pool",
      ...(lane.person === undefined ? {} : { person: lane.person }),
      activities: lane.activities,
      ...(lane.kind === "pool" && lane.activity !== undefined ? { activity: lane.activity } : {}),
      cells: dropCells,
    });
    return lane.cells.flatMap((cell, index): PeopleCellModel[] => {
      const sp = own.find((x) => nameKey(x.sprint.name) === cell.sprint);
      if (!sp) return [];
      // A projected sprint does not exist yet: nothing can be dropped on it.
      if (!sp.sprint.projected) dropCells.push({ col: index, sprint: sp.sprint.name });
      const meter = withMeter(sp.sprint);
      return [
        {
          col: index, // the board keys a cell's cards by it: one per cell
          x: sp.x,
          w: sp.w,
          ...(meter ? { meter } : {}),
          items: cell.cardIds.flatMap((id) => cardModel(id) ?? []),
        },
      ];
    });
  };
  const activityText = (lane: PeopleLane): string => lane.activities.join(", ");
  const personLane = (lane: PeopleLane, byPerson: boolean): PeopleLaneModel => {
    laneKeys.push(lane.key);
    const person = lane.person ?? "";
    return {
      key: lane.key,
      open: input.open.has(lane.key),
      cells: cellsOf(lane, (s) => {
        const model = personMeter(person, lane.team, s)?.model;
        return model && byPerson ? withTone(model) : model;
      }),
      label: byPerson
        ? {
            name: lane.team,
            lead: teamBadge(lane.team),
            ...(activityText(lane) ? { sub: activityText(lane) } : {}),
          }
        : {
            name: lane.name ?? person,
            lead: faceOf(person, lane.name ?? person),
            ...(activityText(lane) ? { sub: activityText(lane) } : {}),
          },
    };
  };

  const model = (
    groups: PeopleGroupModel[],
    counts: { unassigned: number; withoutActivity: number },
  ): CapacityBoardModel => {
    const empty = groups.every((g) => g.lanes.length === 0 && !g.action && g.fold == null);
    return {
      axisRows,
      axisDates,
      axisLabel: `${String((shown.length ? shown : teams).length)} ${(shown.length ? shown : teams).length === 1 ? "team" : "teams"}`,
      groups,
      teamColumn: grouping === "team",
      ...(empty
        ? {
            note: {
              kind: mode ? ("empty" as const) : ("noMode" as const),
              title: mode ? "No people to show" : "No people to show yet",
              text: mode
                ? "No one has capacity or items in this release."
                : "Choose how this project counts capacity to see the people of each team and their load.",
            },
          }
        : {}),
      ...(modeLabel ? { modeLabel } : {}),
      ...(summary ? { summary } : {}),
      unit,
      units,
      ...counts,
      noVelocity:
        mode === "pbiEstimates" && conversion?.kind === "velocity"
          ? (capacity?.velocity ?? []).filter((v) => v.value === undefined).map((v) => v.team)
          : [],
      laneKeys,
      dropLanes,
      capacityTips,
    };
  };

  /** Task hours: an activity's bar in each sprint: the Remaining Work of the activity (assigned or not) against its members' hours (FR-007). */
  const activityBars = (team: string, own: readonly TeamSpan[], activity: string) =>
    own.map((sp) => {
      const hours = barHours(team, sp.sprint, activity);
      const tasks = itemsIn(team, sp.sprint);
      const need = activityNeeds(tasks, { [activity]: hours }).find((n) => n.activity === activity);
      const m = meterOf(itemsInActivity(tasks, activity), hours, unit);
      return {
        key: String(sp.sprint.start),
        x: sp.x,
        w: sp.w,
        meter: withActivityCard(
          team,
          sp.sprint,
          activity,
          () => itemsInActivity(tasks, activity),
          pastOf(
            sp.sprint,
            activityMeter(team, sp.sprint, activity, {
              activity: activity,
              done: m.done,
              inProgress: m.inProgress,
              notStarted: m.notStarted,
              hours: need?.hours ?? 0,
              unit,
            }),
          ),
        ),
      };
    });

  /** The people popup of a team sprint (045/FR-018): who takes part, who could, and the members with work and no part. */
  /** Who a join edit covers in this sprint: only the one, or the one it names and the later ones of the team. */
  function joinedOf(here: NonNullable<CapacityData["participation"]>[number]): Set<string> {
    const list = capacity?.participation ?? [];
    const startOf = (p: (typeof list)[number]): number =>
      (spans.get(p.team) ?? []).find((sp) => nameKey(sp.sprint.name) === nameKey(p.sprint))?.sprint
        .start ?? 0;
    return new Set(
      (input.membership?.join ?? [])
        .filter((j) => {
          if (j.teamId !== here.teamId) return false;
          if (j.onlyThis) return j.fromSprintId === here.sprintId;
          const from = list.find((p) => p.teamId === j.teamId && p.sprintId === j.fromSprintId);
          return from !== undefined && startOf(here) >= startOf(from);
        })
        .map((j) => j.personId),
    );
  }

  const peopleOfSprint = (team: string, sprintName: string) => {
    const list = capacity?.participation ?? [];
    const here = list.find((p) => p.team === team && nameKey(p.sprint) === nameKey(sprintName));
    if (!here) return undefined;
    const nameOfKey = (key: string): string =>
      capacity?.people?.find((p) => p.key === key)?.name ?? key;
    const joined = joinedOf(here);
    const outsideHere = Object.values(capacity?.outside ?? {}).filter(
      (o) => o.team === team && nameKey(o.sprint) === nameKey(sprintName) && !joined.has(o.person),
    );
    const extra = [...joined].filter((k) => !here.taking.some((t) => t.person === k));
    return {
      model: {
        team,
        sprint: sprintName,
        taking: [
          ...here.taking.map((t) => ({
            key: t.person,
            name: nameOfKey(t.person),
            hours: `${String(t.hoursPerDay)} ${units.time.short}/day`,
          })),
          ...extra.map((k) => ({
            key: k,
            name: nameOfKey(k),
            hours: `0 ${units.time.short}/day`,
            added: true,
          })),
        ],
        notTaking: here.notTaking
          .filter((k) => !joined.has(k))
          .map((k) => ({ key: k, name: nameOfKey(k) })),
        outside: new Set(outsideHere.map((o) => o.person)).size,
      },
      ids: { teamId: here.teamId, sprintId: here.sprintId },
    };
  };

  if (grouping === "team") {
    const layout = layoutByTeam(layoutInput);
    const groups: PeopleGroupModel[] = [];
    for (const section of layout.sections) {
      const count = new Set(
        section.groups.flatMap((g) => g.lanes.flatMap((l) => (l.person ? [l.person] : []))),
      ).size;
      const own = spans.get(section.team) ?? [];
      // The sprint the pool's free room and the Capacity page link are about: the current one, else the first.
      const roomSprint = (
        own.find((sp) => sp.sprint.start <= today && today <= sp.sprint.end) ?? own[0]
      )?.sprint;
      const header: PeopleGroupModel = {
        key: `team|${section.team}`,
        section: true,
        name: section.team,
        sub: `${String(count)} ${count === 1 ? "person" : "people"}`,
        lead: teamBadge(section.team),
        starts: own.map((sp) => {
          const days = { path: sp.sprint.name, start: sp.sprint.start, finish: sp.sprint.end };
          const current = sp.sprint.start <= today && today <= sp.sprint.end;
          const left = workingDaysOf({
            sprint: days,
            teamDaysOff: [],
            daysOff: [],
            fromToday: today,
          });
          const all = workingDaysOf({ sprint: days, teamDaysOff: [], daysOff: [] });
          return {
            key: String(sp.sprint.start),
            x: sp.x,
            w: sp.w,
            label: sp.sprint.name,
            ...(mode && current
              ? {
                  note: `${String(left)} days left`,
                  noteTitle: `${String(left)} of ${String(all)} working days left`,
                }
              : {}),
            ...(() => {
              // Capacity Off: nobody's capacity to count, so the line has no people count.
              const p = mode ? peopleOfSprint(section.team, sp.sprint.name) : undefined;
              if (!p) return {};
              const { teamId, sprintId } = p.ids;
              return {
                people: {
                  model: p.model,
                  ...(input.onJoin
                    ? {
                        onAdd: stableFn(
                          input.onJoin,
                          `people|${teamId}|${sprintId}`,
                          () => (personId: string, onlyThis: boolean) =>
                            input.onJoin?.({ personId, teamId, fromSprintId: sprintId, onlyThis }),
                        ),
                      }
                    : {}),
                },
              };
            })(),
          };
        }),
        lanes: [],
      };
      if (!mode) {
        groups.push({
          ...header,
          lanes: section.groups.flatMap((g) => g.lanes.map((l) => personLane(l, false))),
        });
        continue;
      }
      groups.push(header);
      for (const g of section.groups) {
        const key = `${section.team}|${g.activity ?? ""}`;
        // A group with no lanes has nothing to fold. The lanes are built whatever the folds: the board hides a folded
        // group's (056/D2), so a fold never rebuilds the model (051/FR-001).
        const foldable = g.lanes.length > 0;
        const lanes = g.lanes.map((lane): PeopleLaneModel => {
          if (lane.kind === "person") return personLane(lane, false);
          laneKeys.push(lane.key);
          const poolActivity = mode === "pbiEstimates" ? lane.activity : undefined;
          return {
            key: lane.key,
            pool: true,
            open: input.open.has(lane.key),
            cells: cellsOf(lane, (s) =>
              poolActivity === undefined
                ? undefined
                : pastOf(
                    s,
                    toModel(
                      meterOf(
                        activityItems(section.team, s, poolActivity).filter((i) => !i.assignee),
                        freeRoom(section.team, s, poolActivity),
                        unit,
                      ),
                    ),
                  ),
            ),
            label: {
              name: lane.activity ? `${lane.activity} pool` : "No activity pool",
              lines: [
                {
                  text:
                    poolActivity !== undefined && roomSprint
                      ? `Unassigned · free room of ${String(freeRoom(section.team, roomSprint, poolActivity))}`
                      : lane.activity
                        ? "Unassigned"
                        : "Unassigned, no rule matches",
                },
              ],
            },
          };
        });
        // The activity's bar: the people's meters added up, the pool's open work with them.
        const taskMeters =
          mode === "taskHours" && g.activity !== undefined
            ? activityBars(section.team, own, g.activity)
            : undefined;
        const estimateMeters =
          mode === "pbiEstimates" && g.activity !== undefined
            ? estimateBars(section.team, own, g.activity)
            : undefined;
        const meters =
          taskMeters ??
          estimateMeters ??
          own.flatMap((sp) => {
            const parts = g.lanes.flatMap((lane) => {
              if (lane.kind !== "person") {
                const items = lane.cells
                  .filter((c) => c.sprint === nameKey(sp.sprint.name))
                  .flatMap((c) => c.cardIds.flatMap((id) => loadOf.get(id) ?? []));
                return items.length ? [meterOf(items, undefined, unit)] : [];
              }
              const m = personMeter(lane.person ?? "", lane.team, sp.sprint);
              return m ? [m.meter] : [];
            });
            if (parts.length === 0) return [];
            const sum = (f: (m: Meter) => number): number =>
              round1(parts.reduce((s, m) => s + f(m), 0));
            const caps = parts.filter((m) => m.capacity !== undefined);
            const total: Meter = {
              done: sum((m) => m.done),
              inProgress: sum((m) => m.inProgress),
              notStarted: sum((m) => m.notStarted),
              ...(caps.length
                ? { capacity: round1(caps.reduce((s, m) => s + (m.capacity ?? 0), 0)) }
                : {}),
              over: false,
              notEstimated: sum((m) => m.notEstimated),
              unit,
            };
            return [
              {
                key: String(sp.sprint.start),
                x: sp.x,
                w: sp.w,
                meter: pastOf(sp.sprint, toModel(total)),
              },
            ];
          });
        const members = g.lanes.filter((l) => l.kind === "person").length;
        const poolItems = g.lanes
          .filter((l) => l.kind === "pool")
          .reduce((n, l) => n + l.cells.reduce((m, c) => m + c.cardIds.length, 0), 0);
        groups.push({
          key,
          fold: foldable ? key : null,
          name: g.activity ?? "No activity",
          sub: [
            ...(members > 0 ? [`${String(members)} ${members === 1 ? "person" : "people"}`] : []),
            ...(poolItems > 0 ? [`${String(poolItems)} unassigned`] : []),
          ].join(" · "),
          ...(g.activity === undefined && g.lanes.some((l) => l.kind === "pool")
            ? { warn: true }
            : {}),
          ...(g.activity === undefined && members > 0 && roomSprint
            ? {
                action: {
                  text: "Open Capacity page",
                  onClick: (() => {
                    const path =
                      plan.items.find(
                        (i) =>
                          i.lane === section.team &&
                          nameKey(i.iterationPath) === nameKey(roomSprint.name),
                      )?.iterationPath ?? roomSprint.name;
                    return stableFn(
                      input.onOpenCapacityPage ?? NO_ACTION,
                      `${section.team}|${path}`,
                      () => () => input.onOpenCapacityPage?.(section.team, path),
                    );
                  })(),
                },
              }
            : {}),
          ...(meters.length ? { meters } : {}),
          lanes,
        });
      }
      // Task hours: an activity the Tasks need and nobody has still gets its bar, against 0.
      if (mode === "taskHours") {
        const known = new Set(section.groups.map((g) => g.activity));
        const missing = [
          ...new Set(
            own.flatMap((sp) =>
              itemsIn(section.team, sp.sprint).flatMap((i) => (i.activity ? [i.activity] : [])),
            ),
          ),
        ].filter((a) => !known.has(a));
        for (const activity of missing)
          groups.push({
            key: `${section.team}|${activity}`,
            fold: null,
            name: activity,
            sub: `no one has ${units.time.long}`,
            meters: activityBars(section.team, own, activity),
            lanes: [],
          });
      }
    }
    return model(groups, {
      unassigned: layout.unassignedCount,
      withoutActivity: layout.noActivityCount,
    });
  }

  // By person: a section per person (the aggregate bar over all their teams), then Unassigned.
  const layout = layoutByPerson(layoutInput);
  const groups: PeopleGroupModel[] = layout.sections.map((section) => {
    const parts: SprintMeter[] = section.lanes.flatMap((lane) =>
      (spans.get(lane.team) ?? []).flatMap((sp): SprintMeter[] => {
        const m = personMeter(section.person, lane.team, sp.sprint);
        return m
          ? [
              {
                team: lane.team,
                sprint: { path: sp.sprint.name, start: sp.sprint.start, finish: sp.sprint.end },
                meter: m.meter,
                teamDaysOff: [],
                daysOff: availOf(section.person, lane.team, sp.sprint)?.daysOff ?? [],
              },
            ]
          : [];
      }),
    );
    const meters = mode
      ? personPieces(parts).map((piece) => {
          const capacityKey = `piece|${section.person}|${String(piece.start)}`;
          const shown = withTone({
            ...pastOf({ end: piece.end }, toModel(piece.meter)),
            capacityKey,
          });
          capacityTips.set(capacityKey, () => ({
            text: meterTip(shown),
            meter: shown,
            mode,
            units,
            sprintName: "",
            when: `Piece: ${monthDay(piece.start)} – ${monthDay(piece.end)} · ${String(workingDaysBetween(piece.start, piece.end))} working days`,
            activities: capacity?.activities ?? [],
            piece: { person: section.name, parts: piece.parts },
          }));
          return {
            key: `${String(piece.start)}`,
            x: Math.round((piece.start - origin) * PX_PER_DAY),
            w: Math.round((piece.end + 1 - piece.start) * PX_PER_DAY),
            meter: shown,
          };
        })
      : [];
    const foldable = section.lanes.length > 0;
    return {
      key: `person|${section.person}`,
      section: true,
      fold: foldable ? section.person : null,
      name: section.name,
      sub: `${String(section.lanes.length)} ${section.lanes.length === 1 ? "team" : "teams"}`,
      lead: faceOf(section.person, section.name),
      ...(meters.length ? { meters } : {}),
      // A folded person keeps the thick meters; the board shows no lane of it (051/FR-002).
      lanes: section.lanes.map((lane) => personLane(lane, true)),
    };
  });
  const un = layout.unassigned;
  if (un) {
    const shown = !un.folded || input.unassignedOpen;
    groups.push({
      key: "unassigned",
      section: true,
      name: "Unassigned",
      sub: `${String(un.count)} items`,
      ...(un.folded
        ? {
            action: {
              text: input.unassignedOpen ? "Hide" : "Show",
              onClick: input.onToggleUnassigned ?? NO_ACTION,
            },
          }
        : {}),
      lanes: shown
        ? un.lanes.map((lane): PeopleLaneModel => {
            laneKeys.push(lane.key);
            return {
              key: lane.key,
              pool: true,
              open: input.open.has(lane.key),
              cells: cellsOf(lane, () => undefined),
              label: {
                name: lane.team,
                lead: teamBadge(lane.team),
              },
            };
          })
        : [],
    });
  }
  return model(groups, { unassigned: layout.unassignedCount, withoutActivity: 0 });
}
