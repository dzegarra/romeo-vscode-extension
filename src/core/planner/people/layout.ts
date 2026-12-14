// The People layout of the Capacity planner (035/FR-001–FR-003): which sections, groups and lanes there are and which
// cards each cell holds, by team or by person; plus the person's aggregate pieces (FR-013). Pure, no geometry (the
// webview places them). Activities come in as inputs (activities.ts); no activity, tag or state name here (I).
import type { DayRange } from "../../team/daysOff";
import type { Classified } from "../../process/model";
import type { Day } from "../dates";
import { workingDaysOf, type SprintDays } from "./availability";
import type { Meter } from "./load";

/** A card of the board that People shows: a requirement or a Bug, in a sprint of a planner team. */
export interface PeopleCard {
  id: number;
  kind: "requirement" | "bug";
  category: Classified;
  team: string;
  /** The sprint path of the cell. */
  sprint: string;
  /** Person key; none: unassigned. */
  assignee?: string;
  /** The activity (an activity) from activities.ts; none: no rule gave one. */
  activity?: string;
}

export interface PeoplePerson {
  key: string;
  name: string;
  /** The planner teams the person is in. */
  teams: readonly string[];
  /** Per team: the activities with hours above 0 in some sprint (a subset of `PeopleInput.activities`). */
  activities: Readonly<Record<string, readonly string[]>>;
}

export type CapacityMode = "taskHours" | "pbiEstimates";

export interface PeopleInput {
  /** The planner teams, in order. */
  teams: readonly string[];
  /** Per team: the paths of its sprints in the release, in order (the cells). */
  sprints: Readonly<Record<string, readonly string[]>>;
  /** The Activity field's allowed values, in order. */
  activities: readonly string[];
  /** Undefined: capacity Off. */
  mode?: CapacityMode;
  people: readonly PeoplePerson[];
  cards: readonly PeopleCard[];
  /** Person keys left out (the managers' filter); one with a card in the release keeps the lane. */
  hidden?: ReadonlySet<string>;
}

export interface PeopleCell {
  sprint: string;
  /** Ordered by `sortCellCards`. */
  cardIds: number[];
}

export interface PeopleLane {
  key: string;
  kind: "person" | "pool" | "unassigned";
  team: string;
  /** Person key. */
  person?: string;
  name?: string;
  /** Pool: its activity, none for "No activity". */
  activity?: string;
  /** Person: their activities in this team, in activity order. */
  activities: string[];
  cells: PeopleCell[];
}

export interface PeopleGroup {
  /** None: "No activity", or the one plain group when capacity is Off. */
  activity?: string;
  lanes: PeopleLane[];
}

export interface TeamSection {
  team: string;
  groups: PeopleGroup[];
}

export interface PersonSection {
  person: string;
  name: string;
  /** One lane per team the person is in, in planner order. */
  lanes: PeopleLane[];
}

export interface UnassignedSection {
  lanes: PeopleLane[];
  count: number;
  /** Folded by default above 20 items. */
  folded: boolean;
}

interface Counts {
  /** Unassigned cards. */
  unassignedCount: number;
  /** Unassigned cards no rule gave an activity (By team, PBI estimates); else 0. */
  noActivityCount: number;
}

export interface TeamLayout extends Counts {
  grouping: "team";
  sections: TeamSection[];
}

export interface PersonLayout extends Counts {
  grouping: "person";
  sections: PersonSection[];
  unassigned?: UnassignedSection;
}

export const UNASSIGNED_FOLD_ABOVE = 20;

const CATEGORY_ORDER: readonly Classified[] = ["InProgress", "Proposed", "Resolved", "Completed"];

/** FR-003: InProgress, Proposed, Resolved, Completed (others last), then requirements before Bugs; ties keep order. */
export function sortCellCards<T extends Pick<PeopleCard, "category" | "kind">>(
  cards: readonly T[],
): T[] {
  const rank = (c: T): number => {
    const i = CATEGORY_ORDER.indexOf(c.category);
    return i < 0 ? CATEGORY_ORDER.length : i;
  };
  return cards
    .map((card, index) => ({ card, index }))
    .sort(
      (a, b) =>
        rank(a.card) - rank(b.card) ||
        (a.card.kind === "bug" ? 1 : 0) - (b.card.kind === "bug" ? 1 : 0) ||
        a.index - b.index,
    )
    .map(({ card }) => card);
}

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

function cellsOf(input: PeopleInput, team: string, cards: readonly PeopleCard[]): PeopleCell[] {
  return (input.sprints[team] ?? []).map((sprint) => ({
    sprint,
    cardIds: sortCellCards(cards.filter((c) => c.sprint === sprint)).map((c) => c.id),
  }));
}

/** The people to draw: the known ones plus anyone a card names, less the hidden ones that have no card. */
function peopleOf(input: PeopleInput): PeoplePerson[] {
  const known = new Map(input.people.map((p) => [p.key, p]));
  const out = [...input.people];
  for (const c of input.cards) {
    if (c.assignee !== undefined && !known.has(c.assignee)) {
      const p: PeoplePerson = { key: c.assignee, name: c.assignee, teams: [], activities: {} };
      known.set(p.key, p);
      out.push(p);
    }
  }
  const { hidden } = input;
  return hidden?.size
    ? out.filter((p) => !hidden.has(p.key) || input.cards.some((c) => c.assignee === p.key))
    : out;
}

const teamsOfPerson = (input: PeopleInput, p: PeoplePerson): string[] => {
  const withCards = new Set(input.cards.filter((c) => c.assignee === p.key).map((c) => c.team));
  return input.teams.filter((t) => p.teams.includes(t) || withCards.has(t));
};

/** Activities of a person in a team, in the order of the Activity values; unknown ones are not activities. */
const activitiesIn = (input: PeopleInput, p: PeoplePerson, team: string): string[] =>
  input.activities.filter((a) => (p.activities[team] ?? []).includes(a));

const counts = (input: PeopleInput): Counts => {
  const free = input.cards.filter((c) => c.assignee === undefined);
  const known = new Set(input.activities);
  return {
    unassignedCount: free.length,
    noActivityCount:
      input.mode === "pbiEstimates"
        ? free.filter((c) => c.activity === undefined || !known.has(c.activity)).length
        : 0,
  };
};

/** FR-001, By team: team › activity group › person lanes (a person in each of their activities), then the pool lane of each activity (PBI estimates only). */
export function layoutByTeam(input: PeopleInput): TeamLayout {
  const people = peopleOf(input);
  const known = new Set(input.activities);
  const sections = input.teams.map((team): TeamSection => {
    const teamCards = input.cards.filter((c) => c.team === team);
    const lanes = people
      .filter((p) => teamsOfPerson(input, p).includes(team))
      .sort(byName)
      .map((p) => ({ p, activities: activitiesIn(input, p, team) }));
    const laneOf = (
      p: PeoplePerson,
      activities: string[],
      group?: { activity: string | undefined },
    ): PeopleLane => {
      const own = teamCards.filter((c) => c.assignee === p.key);
      // A person with several activities has a lane in each: there the cards of that activity; the others (no activity, or
      // one they don't have) in the lane of their first activity.
      const mine =
        group && activities.length > 1
          ? own.filter((c) =>
              c.activity !== undefined && activities.includes(c.activity)
                ? c.activity === group.activity
                : group.activity === activities[0],
            )
          : own;
      return {
        key:
          group && activities.length > 1
            ? `person|${team}|${p.key}|${group.activity ?? ""}`
            : `person|${team}|${p.key}`,
        kind: "person",
        team,
        person: p.key,
        name: p.name,
        activities,
        cells: cellsOf(input, team, mine),
      };
    };
    if (input.mode === undefined) {
      return {
        team,
        groups: lanes.length ? [{ lanes: lanes.map((l) => laneOf(l.p, l.activities)) }] : [],
      };
    }
    const pools = input.mode === "pbiEstimates";
    const free = teamCards.filter((c) => c.assignee === undefined);
    const poolOf = (activity: string | undefined): PeopleLane | undefined => {
      const cards = free.filter((c) =>
        activity === undefined
          ? c.activity === undefined || !known.has(c.activity)
          : c.activity === activity,
      );
      return pools && cards.length
        ? {
            key: `pool|${team}|${activity ?? ""}`,
            kind: "pool",
            team,
            ...(activity === undefined ? {} : { activity }),
            activities: [],
            cells: cellsOf(input, team, cards),
          }
        : undefined;
    };
    const groups: PeopleGroup[] = [];
    for (const activity of [...input.activities, undefined]) {
      const members = lanes.filter((l) =>
        activity === undefined ? l.activities.length === 0 : l.activities.includes(activity),
      );
      const pool = poolOf(activity);
      const all = [
        ...members.map((l) => laneOf(l.p, l.activities, { activity })),
        ...(pool ? [pool] : []),
      ];
      if (all.length) groups.push({ ...(activity === undefined ? {} : { activity }), lanes: all });
    }
    return { team, groups };
  });
  return { grouping: "team", sections, ...counts(input) };
}

/** FR-001, By person: a section per person by name with a lane per team; then Unassigned when there are such cards. */
export function layoutByPerson(input: PeopleInput): PersonLayout {
  const sections = peopleOf(input)
    .sort(byName)
    .map((p): PersonSection => ({
      person: p.key,
      name: p.name,
      lanes: teamsOfPerson(input, p).map((team) => ({
        key: `person|${team}|${p.key}`,
        kind: "person",
        team,
        person: p.key,
        name: p.name,
        activities: activitiesIn(input, p, team),
        cells: cellsOf(
          input,
          team,
          input.cards.filter((c) => c.team === team && c.assignee === p.key),
        ),
      })),
    }))
    // A person with no team and no card has nothing to draw.
    .filter((section) => section.lanes.length > 0);
  const free = input.cards.filter((c) => c.assignee === undefined);
  const unassigned: UnassignedSection | undefined = free.length
    ? {
        count: free.length,
        folded: free.length > UNASSIGNED_FOLD_ABOVE,
        lanes: input.teams
          .filter((team) => free.some((c) => c.team === team))
          .map((team) => ({
            key: `unassigned|${team}`,
            kind: "unassigned",
            team,
            activities: [],
            cells: cellsOf(
              input,
              team,
              free.filter((c) => c.team === team),
            ),
          })),
      }
    : undefined;
  return {
    grouping: "person",
    sections,
    ...(unassigned ? { unassigned } : {}),
    ...counts(input),
    noActivityCount: 0,
  };
}

/** One team sprint of a person with its meter, for the aggregate bar. */
export interface SprintMeter {
  /** The team of the sprint (shown on the capacity card's parts). */
  team?: string;
  sprint: SprintDays;
  meter: Meter;
  workingDays?: readonly string[];
  teamDaysOff: readonly DayRange[];
  daysOff: readonly DayRange[];
  fromToday?: Day;
}

/** What one sprint adds to a piece: the numbers `personPieces` multiplied by `share` (unrounded, so the parts add up to the piece). */
export interface PiecePart {
  sprint: string;
  team: string;
  /** Working days of the piece in this sprint. */
  days: number;
  /** Working days of the whole sprint (the "of" in "3 of 10 d"). */
  sprintDays: number;
  /** The part of the sprint's load and capacity in the piece (0 to 1). */
  share: number;
  capacity?: number;
  done: number;
  inProgress: number;
  notStarted: number;
}

export interface MeterPiece {
  /** Inclusive days. */
  start: Day;
  end: Day;
  meter: Meter;
  /** One part per sprint covering the piece; their numbers add up to the meter's (to one decimal). */
  parts: PiecePart[];
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/**
 * FR-001/FR-013: the person's sprints of all their teams cut at every sprint boundary; each piece adds, for every sprint
 * covering it, that sprint's load and capacity shared by working days (calendar days when the sprint has none).
 * One decimal only in the pieces; a sprint no other overlaps comes out whole. Not-estimated items go to the piece with
 * most of their sprint.
 */
export function personPieces(parts: readonly SprintMeter[]): MeterPiece[] {
  const cuts = [...new Set(parts.flatMap((p) => [p.sprint.start, p.sprint.finish + 1]))].sort(
    (a, b) => a - b,
  );
  const days = (p: SprintMeter, start: Day, finish: Day): number =>
    workingDaysOf({
      sprint: { ...p.sprint, start, finish },
      workingDays: p.workingDays,
      teamDaysOff: p.teamDaysOff,
      daysOff: p.daysOff,
      fromToday: p.fromToday,
    });
  const share = (p: SprintMeter, start: Day, finish: Day): number => {
    if (start === p.sprint.start && finish === p.sprint.finish) return 1;
    const total = days(p, p.sprint.start, p.sprint.finish);
    if (total > 0) return days(p, start, finish) / total;
    return (finish - start + 1) / (p.sprint.finish - p.sprint.start + 1);
  };
  const pieces: MeterPiece[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const start = cuts[i]!;
    const end = cuts[i + 1]! - 1;
    const covering = parts.filter((p) => p.sprint.start <= start && p.sprint.finish >= end);
    if (covering.length === 0) continue;
    let done = 0;
    let inProgress = 0;
    let notStarted = 0;
    let capacity: number | undefined;
    let notEstimated = 0;
    const pieceParts: PiecePart[] = [];
    for (const p of covering) {
      const f = share(p, start, end);
      pieceParts.push({
        sprint: p.sprint.path,
        team: p.team ?? "",
        days: days(p, start, end),
        sprintDays: days(p, p.sprint.start, p.sprint.finish),
        share: f,
        ...(p.meter.capacity === undefined ? {} : { capacity: p.meter.capacity * f }),
        done: p.meter.done * f,
        inProgress: p.meter.inProgress * f,
        notStarted: p.meter.notStarted * f,
      });
      done += p.meter.done * f;
      inProgress += p.meter.inProgress * f;
      notStarted += p.meter.notStarted * f;
      if (p.meter.capacity !== undefined) capacity = (capacity ?? 0) + p.meter.capacity * f;
      // The whole count goes to the biggest piece of the sprint (the first on a tie).
      const best = cuts
        .slice(0, -1)
        .map((c, k) => ({ c, e: cuts[k + 1]! - 1 }))
        .filter((r) => r.c >= p.sprint.start && r.e <= p.sprint.finish)
        .reduce((a, b) => (share(p, b.c, b.e) > share(p, a.c, a.e) ? b : a));
      if (best.c === start) notEstimated += p.meter.notEstimated;
    }
    done = round1(done);
    inProgress = round1(inProgress);
    notStarted = round1(notStarted);
    pieces.push({
      start,
      end,
      meter: {
        done,
        inProgress,
        notStarted,
        ...(capacity === undefined ? {} : { capacity: round1(capacity) }),
        over: capacity !== undefined && done + inProgress + notStarted > round1(capacity),
        notEstimated,
        unit: covering[0]!.meter.unit,
      },
      parts: pieceParts,
    });
  }
  return pieces;
}
