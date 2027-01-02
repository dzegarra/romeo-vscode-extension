// The Suggestions of the Release planner (043): what the finder returns and the panel draws. Serialisable, pure.
import type { Day } from "../dates";

export type SuggestionKind = "dependency" | "capacity" | "parent" | "fit";

/** The order of the kinds in the list (FR-001). */
export const KIND_ORDER: readonly SuggestionKind[] = ["dependency", "capacity", "parent", "fit"];

/** The names of the kinds on the cards and the chips. */
export const KIND_LABEL: Readonly<Record<SuggestionKind, string>> = {
  dependency: "Dependency",
  capacity: "Capacity",
  parent: "Parent",
  fit: "Release fit",
};

/** What an option writes. */
export type SuggestionEdit =
  /** `sprint`: the iteration path of a sprint of the item's team. */
  | { type: "move"; id: number; sprint: string }
  /** `person`: the person's key. */
  | { type: "assign"; id: number; person: string }
  /** These items take the parent's team field value (FR-006). */
  | { type: "teamValue"; parentId: number; ids: number[] }
  /** These items go to their parent's iteration (FR-007, option 1); the started ones stay and are only named. */
  | { type: "toParentIteration"; parentId: number; ids: number[]; staying: number[] }
  /** These items go under the part of their Feature in the release shown (FR-007, option 2). */
  | { type: "reparent"; partId: number; ids: number[] };

export interface SuggestionOption {
  text: string;
  edit: SuggestionEdit;
  /** The counts before and after that change (FR-015). */
  impact: string[];
}

/** What a card without Apply offers instead: the split or the move dialog of 041 (FR-008, FR-009). */
export interface SuggestionSecondary {
  type: "split" | "moveRelease";
  featureId: number;
  /** The iteration already picked in the move dialog. */
  target?: string;
}

/** A person's work against their capacity in one sprint, as a meter draws it. */
export interface SuggestionMeter {
  /** Open work: in progress and not started. */
  planned: number;
  done: number;
  inProgress: number;
  capacity: number;
  unit?: string;
}

/** The load of one person before and after a change of person (FR-013). */
export interface SuggestionLoad {
  name: string;
  before: SuggestionMeter;
  after: SuggestionMeter;
}

export interface Suggestion {
  /** The same problem keeps its key between two lists. */
  key: string;
  /** What a dismissal depends on. */
  signature: string;
  kind: SuggestionKind;
  /** 1, 2, 3… in list order: the number of the card and of its pin. */
  n: number;
  /** The work items its pin may sit on, the first one on screen wins. */
  targetIds: number[];
  title: string;
  why: string;
  /** The ways to fix it; none: only Dismiss is offered. */
  options: SuggestionOption[];
  secondary?: SuggestionSecondary;
  /** The first day of the sprint of the problem, for the order. */
  from?: Day;
}

export type DismissVerdict = "notNow" | "wrong";

/** The choices kept on this computer per release (FR-016). */
export interface SuggestionLog {
  dismissed: Record<string, { signature: string; verdict: DismissVerdict; at: number }>;
  /** When each applied suggestion was applied. */
  applied: number[];
}

/** The last 30 days of choices. */
export interface SuggestionStats {
  applied: number;
  notNow: number;
  wrong: number;
}

/** What the panel draws. */
export interface SuggestionList {
  items: Suggestion[];
  stats: SuggestionStats;
  /** What some kinds need is being read. */
  reading: boolean;
  /** The kinds that could not be read. */
  unread: SuggestionKind[];
}
