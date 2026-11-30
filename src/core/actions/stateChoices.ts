import type { StateCategory, StateInfo } from "../process/model";
import { sameName } from "../process/names";

// The choices of Change state… (017 FR-006, port of `changeState` of the old project): the states
// of the item's type from the process metadata already held, the current one marked. No state name
// is written here (constitution I): the categories are the process's own.

export interface StateChoice {
  name: string;
  category: StateCategory;
  current: boolean;
  /** What the QuickPick shows beside the name. */
  description: string;
}

const CATEGORY_LABELS: Record<StateCategory, string> = {
  Proposed: "Proposed",
  InProgress: "In progress",
  Resolved: "Resolved",
  Completed: "Completed",
  Removed: "Removed",
};

export function stateChoices(states: readonly StateInfo[], current: string): StateChoice[] {
  return states.map((s) => {
    const isCurrent = sameName(s.name, current);
    return {
      name: s.name,
      category: s.category,
      current: isCurrent,
      description: isCurrent ? "current" : CATEGORY_LABELS[s.category],
    };
  });
}
