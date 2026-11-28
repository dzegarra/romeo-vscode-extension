import type { BatchItem } from "../../src/azdo/batch";
import type { PullRequestAnswer } from "../../src/core/answers";
import { str } from "../../src/core/myWork/fields";
import type { Person } from "../../src/core/team/people";
import { requirementTypes } from "../../src/core/team/query";
import type { TeamWorkContext } from "../../src/core/team/snapshot";
import { groupCurrentSprints } from "../../src/core/sprints/group";
import { projectAnswer, type ProjectSlug } from "../fixtures";
import { processModelOf, teamBacklogOf } from "./processFixtures";
import { teamOf } from "./teamFixtures";

// The work of other people, from the recorded items of one project: the requirement-level items
// of the current sprint are given to five invented people, round robin (the recorded answers
// carry no real person). Shared by the tests of the team data layer and of the timeline sections.

export const PEOPLE: Person[] = [1, 2, 3, 4, 5].map((n) => ({
  id: `00000000-0000-4000-8000-00000000010${n}`,
  name: `Person ${n}`,
  uniqueName: `person-${n}@example.test`,
}));

export const USER = {
  id: "00000000-0000-4000-8000-000000000001",
  uniqueName: "user-1@example.test",
};

const identity = (p: Person) => ({
  id: p.id,
  displayName: p.name,
  uniqueName: p.uniqueName,
});

export interface World {
  ctx: TeamWorkContext;
  /** Every recorded item, the requirement-level ones of the sprint assigned to PEOPLE. */
  all: Map<number, BatchItem>;
  /** The ids the query answers: requirement-level items of the chosen sprint. */
  requirement: number[];
  /** Who got what. */
  owner: Map<number, Person>;
}

export function worldOf(slug: ProjectSlug, people: readonly Person[] = PEOPLE): World {
  const team = teamOf(slug);
  const groups = groupCurrentSprints([team]);
  const backlog = teamBacklogOf(slug);
  const types = new Set(requirementTypes([backlog]));
  const paths = new Set(groups.map((g) => g.sprint.path.toLowerCase()));
  const all = new Map(
    projectAnswer<{ value: BatchItem[] }>(slug, "workitems.json").value.map((w) => [
      w.id,
      structuredClone(w),
    ]),
  );
  const requirement: number[] = [];
  const owner = new Map<number, Person>();
  for (const w of all.values()) {
    if (!paths.has(str(w, "System.IterationPath").toLowerCase())) continue;
    if (!types.has(str(w, "System.WorkItemType"))) continue;
    const p = people[requirement.length % people.length]!;
    w.fields["System.AssignedTo"] = identity(p);
    owner.set(w.id, p);
    requirement.push(w.id);
  }
  return {
    ctx: {
      org: "o",
      project: "p",
      projectId: "pid",
      user: USER,
      userRevision: 1,
      groups,
      process: processModelOf(slug),
      backlogs: new Map([[team.id, backlog]]),
    },
    all,
    requirement,
    owner,
  };
}

/** A PR answer in the shape of the recorded ones, with the fields a test sets. */
export function prAnswer(
  base: PullRequestAnswer,
  id: number,
  over: Partial<PullRequestAnswer> = {},
): PullRequestAnswer {
  return { ...structuredClone(base), pullRequestId: id, ...over };
}
