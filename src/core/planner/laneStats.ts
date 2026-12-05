// The numbers of the cards, groups and lanes of the release planner: progress, counts, effort left, the
// cards running per sprint (FR-007). Pure.
import { addProgress, effortLeft, NO_PROGRESS, progressOf, type Progress } from "./progress";
import type { Day } from "./dates";
import type { PlannerItem } from "./items";
import type { TeamSprint } from "./release";

/** What a folded lane writes. */
export interface LaneSummary {
  openRequirements: number;
  openBugs: number;
  doneRequirements: number;
  closedBugs: number;
  effortLeft: number;
  /** Open requirements with no estimate. */
  unestimated: number;
  doneEffort: number;
  totalEffort: number;
  groupsOpen: number;
  cardsOpen: number;
  /** Items with no sprint ("No sprint" line). */
  noSprint: number;
}

export function laneSummary(input: {
  items: readonly PlannerItem[];
  groups: readonly { placeholder?: unknown; allDone: boolean }[];
  cards: readonly { placeholder?: unknown; done: boolean }[];
}): LaneSummary {
  const requirements = input.items.filter((item) => item.level === "requirement");
  const bugs = input.items.filter((item) => item.level === "bug");
  const progress = progressOf(requirements);
  const openRequirements = requirements.filter((item) => item.open).length;
  return {
    openRequirements,
    openBugs: bugs.filter((item) => item.open).length,
    doneRequirements: requirements.length - openRequirements,
    closedBugs: bugs.filter((item) => !item.open).length,
    effortLeft: effortLeft(requirements),
    unestimated: progress.unestimated,
    doneEffort: progress.done,
    totalEffort: progress.total,
    groupsOpen: input.groups.filter((g) => !g.placeholder && !g.allDone).length,
    cardsOpen: input.cards.filter((c) => !c.placeholder && !c.done).length,
    noSprint: input.items.filter((item) => item.from === undefined).length,
  };
}

/** The cards running in each sprint of the team: not done, with days that share a day with the sprint. */
export function runningPerSprint(
  cards: readonly { done: boolean; from?: Day; to?: Day }[],
  sprints: readonly TeamSprint[],
): { from: Day; to: Day; count: number }[] {
  return sprints.flatMap((sprint) => {
    const from = sprint.start;
    const to = sprint.end + 1;
    const count = cards.filter(
      (c) => !c.done && c.from !== undefined && c.to !== undefined && c.from < to && from < c.to,
    ).length;
    return count > 0 ? [{ from, to, count }] : [];
  });
}

/** The progress of several parts (groups of a lane, cards of a group). */
export const sumProgress = (parts: readonly Progress[]): Progress =>
  parts.reduce(addProgress, NO_PROGRESS);
