import type { IterationRef, TeamFieldValues, TeamIteration, TeamSettings } from "../answers";
import type { Sprint, SprintStatus, Team, TeamProblem } from "./model";
import { workingDaysLeft, type DateRange } from "./workingDays";

// A team's sprints and its current one (003/FR-003, FR-005, FR-007): the current sprint is the
// one the server marks `current` (API-TEAM-11), never local date arithmetic (API-TEAM-12).

const ZERO_GUID = "00000000-0000-0000-0000-000000000000";
const day = (iso: string | null | undefined): string | undefined =>
  iso ? iso.slice(0, 10) : undefined;

export function toSprint(i: TeamIteration): Sprint {
  const start = day(i.attributes.startDate);
  const finish = day(i.attributes.finishDate);
  return {
    id: i.id,
    name: i.name,
    path: i.path,
    ...(start ? { start } : {}),
    ...(finish ? { finish } : {}),
    ...(i.attributes.timeFrame ? { timeFrame: i.attributes.timeFrame } : {}),
  };
}

export function teamProblems(
  settings: TeamSettings | undefined,
  fields: TeamFieldValues | undefined,
  sprints: readonly Sprint[],
): TeamProblem[] {
  const problems: TeamProblem[] = [];
  if (sprints.length === 0) problems.push("noSprints");
  if (fields && fields.values.length === 0) problems.push("noArea");
  const backlog: IterationRef | undefined = settings?.backlogIteration;
  if (settings && (!backlog || backlog.id === ZERO_GUID)) problems.push("noBacklogIteration");
  return problems;
}

export interface TeamAnswers {
  id: string;
  name: string;
  member: boolean;
  settings?: TeamSettings;
  fields?: TeamFieldValues;
  iterations: readonly TeamIteration[];
}

export function buildTeam(a: TeamAnswers): Team {
  const sprints = a.iterations.map(toSprint);
  const current = sprints.find((s) => s.timeFrame === "current");
  return {
    id: a.id,
    name: a.name,
    member: a.member,
    teamField: a.fields?.field.referenceName ?? "System.AreaPath",
    areas: (a.fields?.values ?? []).map((v) => ({
      value: v.value,
      includeChildren: v.includeChildren,
    })),
    ...(a.fields?.defaultValue ? { defaultValue: a.fields.defaultValue } : {}),
    workingDays: a.settings?.workingDays ?? [],
    sprints,
    ...(current ? { current } : {}),
    problems: teamProblems(a.settings, a.fields, sprints),
  };
}

/** What to say about a sprint today (003 story 4): days left, ended, not started, no dates. */
export function sprintStatus(
  sprint: Sprint,
  team: Pick<Team, "sprints" | "workingDays">,
  today: string,
  daysOff: readonly DateRange[] = [],
): SprintStatus {
  if (!sprint.start || !sprint.finish) return { kind: "noDates" };
  if (today < sprint.start) return { kind: "notStarted", start: sprint.start };
  if (today > sprint.finish) {
    const finish = sprint.finish;
    const next = team.sprints
      .filter((s) => s.start !== undefined && s.start > finish)
      .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""))[0];
    return next?.start
      ? { kind: "ended", ended: finish, nextStart: next.start }
      : { kind: "ended", ended: finish };
  }
  return {
    kind: "running",
    daysLeft: workingDaysLeft(today, sprint.finish, team.workingDays, daysOff),
  };
}
