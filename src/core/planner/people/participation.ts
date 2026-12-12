// Who takes part in a team sprint (045/FR-004, FR-018, FR-019). Pure. The Team Sprint capacity itself says it: an
// entry for the person with at least one activity, even at 0 h, member of the team or not. Membership only offers
// people. Activities are opaque keys ("" is the unassigned activity); nothing here knows a process.
import type { CapacityAnswer } from "../../answers";
import type { DayRange } from "../../team/daysOff";
import type { LoadItem } from "./load";
import { personKey } from "./reads";

/** One person's entry on a Team Sprint capacity. */
export interface CapacityEntry {
  activities: Record<string, number>;
  daysOff: DayRange[];
}

/** The people of a Team Sprint capacity by person key. */
export type SprintPeople = Record<string, CapacityEntry>;

/** The entries of a Capacity page answer, by person key; a person with no key is left out. */
export function peopleOf(answer: CapacityAnswer | undefined): SprintPeople {
  const people: SprintPeople = {};
  for (const m of answer?.teamMembers ?? []) {
    const key = personKey(m.teamMember);
    if (key === undefined) continue;
    const entry = (people[key] ??= { activities: {}, daysOff: [] });
    for (const a of m.activities ?? []) entry.activities[a.name ?? ""] = a.capacityPerDay;
    for (const d of m.daysOff ?? []) entry.daysOff.push({ start: d.start, end: d.end });
  }
  return people;
}

/** Whether the person has an entry with at least one activity (0 h counts). */
export const takesPartIn = (people: SprintPeople, person: string): boolean =>
  Object.keys(people[person]?.activities ?? {}).length > 0;

/** The keys of the people taking part, in the order of the entries. */
export const takingPart = (people: SprintPeople): string[] =>
  Object.keys(people).filter((p) => takesPartIn(people, p));

/** The members (keys) with no entry: the ones the popup offers to add. */
export const notTakingPart = (people: SprintPeople, members: readonly string[]): string[] =>
  members.filter((m) => !takesPartIn(people, m));

/** A person who takes part in `teamId` from a sprint on, or in that sprint only. */
export interface JoinEdit {
  personId: string;
  teamId: string;
  fromSprintId: string;
  onlyThis: boolean;
}
/** A person who stops taking part in `teamId` from a sprint on, or in that sprint only. */
export interface LeaveEdit {
  personId: string;
  teamId: string;
  fromSprintId: string;
  onlyThis?: boolean;
}
export interface MembershipEdits {
  join: readonly JoinEdit[];
  leave: readonly LeaveEdit[];
}

export const NO_MEMBERSHIP_EDITS: MembershipEdits = { join: [], leave: [] };

type Step = { at: number; kind: "join" | "leave"; onlyThis: boolean; from: string };

/** An edit replaces the earlier ones of the same person and team that it covers; the last one wins. */
export const withJoin = (edits: MembershipEdits, join: JoinEdit): MembershipEdits => ({
  join: [...edits.join, join],
  leave: edits.leave,
});
export const withLeave = (edits: MembershipEdits, leave: LeaveEdit): MembershipEdits => ({
  join: edits.join,
  leave: [...edits.leave, leave],
});

/** Takes the edit back (the lead cancelled it). */
export const withoutJoin = (edits: MembershipEdits, join: JoinEdit): MembershipEdits => ({
  join: edits.join.filter((j) => !sameEdit(j, join)),
  leave: edits.leave,
});
const sameEdit = (a: JoinEdit | LeaveEdit, b: JoinEdit | LeaveEdit): boolean =>
  a.personId === b.personId &&
  a.teamId === b.teamId &&
  a.fromSprintId === b.fromSprintId &&
  ("onlyThis" in a ? a.onlyThis : undefined) === ("onlyThis" in b ? b.onlyThis : undefined);

/**
 * Whether the person takes part in the team's sprint once the edits are on top of what was read. `teamSprintIds`
 * are the team's sprints in date order. Edits apply in the order they were made (joins, then leaves, by their
 * position in `order` when given; else joins before leaves): the later one wins.
 */
export function takesPartWithEdits(input: {
  read: SprintPeople;
  edits: MembershipEdits;
  personId: string;
  teamId: string;
  sprintId: string;
  teamSprintIds: readonly string[];
}): boolean {
  const { read, edits, personId, teamId, sprintId, teamSprintIds } = input;
  const index = teamSprintIds.indexOf(sprintId);
  let part = takesPartIn(read, personId);
  if (index < 0) return part;
  const steps: Step[] = [
    ...edits.join
      .filter((j) => j.personId === personId && j.teamId === teamId)
      .map((j) => ({ kind: "join" as const, onlyThis: j.onlyThis, from: j.fromSprintId })),
    ...edits.leave
      .filter((l) => l.personId === personId && l.teamId === teamId)
      .map((l) => ({
        kind: "leave" as const,
        onlyThis: l.onlyThis ?? false,
        from: l.fromSprintId,
      })),
  ].map((s) => ({ ...s, at: teamSprintIds.indexOf(s.from) }));
  // Earlier sprints first, so an edit from a later sprint refines an earlier one; on a tie a leave follows a join.
  steps.sort((a, b) => a.at - b.at || (a.kind === b.kind ? 0 : a.kind === "join" ? -1 : 1));
  for (const s of steps) {
    if (s.at < 0) continue;
    if (s.onlyThis ? s.at === index : s.at <= index) part = s.kind === "join";
  }
  return part;
}

/** The people taking part in the team's sprint with the edits: those read and the joined, minus the left. */
export function participantsWithEdits(input: {
  read: SprintPeople;
  edits: MembershipEdits;
  teamId: string;
  sprintId: string;
  teamSprintIds: readonly string[];
}): string[] {
  const candidates = new Set<string>([
    ...Object.keys(input.read),
    ...input.edits.join.filter((j) => j.teamId === input.teamId).map((j) => j.personId),
  ]);
  return [...candidates].filter((personId) => takesPartWithEdits({ ...input, personId }));
}

/** Work assigned to someone who takes no part in the team's sprint (FR-019). */
export interface OutsideItem {
  id: number;
  assignee: string;
  /** "noEntry": no Capacity entry in this sprint; the card says "not a member" when also not a member. */
  member: boolean;
}

/**
 * The items of a team's sprint assigned to a person who does not take part there (Removed ones do not count;
 * unassigned ones are the team's). Their work stays in the assignee's load (035) and out of every demand.
 */
export function assignedOutside(input: {
  items: readonly LoadItem[];
  participants: ReadonlySet<string>;
  members?: ReadonlySet<string>;
}): OutsideItem[] {
  const out: OutsideItem[] = [];
  for (const item of input.items) {
    if (item.assignee === undefined || item.assignee === "" || item.category === "Removed")
      continue;
    if (input.participants.has(item.assignee)) continue;
    out.push({
      id: item.id,
      assignee: item.assignee,
      member: input.members?.has(item.assignee) ?? false,
    });
  }
  return out;
}

/** The count for the Capacity planner header ("3 items assigned outside"). */
export const outsideCount = (items: readonly OutsideItem[]): number => items.length;

/** Why a work item counts as assigned outside (FR-019): the person is no member of the team, or has no entry. */
export type OutsideReason = "notMember" | "noCapacity";

/** The card's mark: who, in which team sprint, and why. */
export interface OutsideCard {
  person: string;
  team: string;
  sprint: string;
  reason: OutsideReason;
}

/** The outside items of one team sprint by item id; `members` unknown: every assignee is taken as a member. */
export function outsideCards(input: {
  items: readonly LoadItem[];
  people: SprintPeople;
  members?: readonly string[];
  team: string;
  sprint: string;
}): Record<string, OutsideCard> {
  const memberSet = input.members ? new Set(input.members) : undefined;
  const out: Record<string, OutsideCard> = {};
  const found = assignedOutside({
    items: input.items,
    participants: new Set(takingPart(input.people)),
    ...(memberSet ? { members: memberSet } : {}),
  });
  for (const o of found)
    out[String(o.id)] = {
      person: o.assignee,
      team: input.team,
      sprint: input.sprint,
      reason: memberSet && !o.member ? "notMember" : "noCapacity",
    };
  return out;
}

/** What a team sprint's people popup shows: who takes part (hours per day, all activities) and who could. */
export interface SprintParticipation {
  teamId: string;
  team: string;
  sprintId: string;
  sprint: string;
  taking: { person: string; hoursPerDay: number }[];
  notTaking: string[];
}

export function sprintParticipation(input: {
  teamId: string;
  team: string;
  sprintId: string;
  sprint: string;
  people: SprintPeople;
  members?: readonly string[];
}): SprintParticipation {
  const { people } = input;
  return {
    teamId: input.teamId,
    team: input.team,
    sprintId: input.sprintId,
    sprint: input.sprint,
    taking: takingPart(people).map((person) => ({
      person,
      hoursPerDay:
        Math.round(
          Object.values(people[person]?.activities ?? {}).reduce((a, b) => a + b, 0) * 10,
        ) / 10,
    })),
    notTaking: notTakingPart(people, input.members ?? []),
  };
}
