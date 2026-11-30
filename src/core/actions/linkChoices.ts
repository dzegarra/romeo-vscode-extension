import type { MenuLevel } from "../menu/target";

// The choices of the link entries of the menu (spec 017 FR-009, port of `linkChoices` of the old
// project): what Link to a PR…, Link to a work item… and Link branch to… offer. The levels come
// from the team's backlog (constitution I); no type or state name is written here. Pure, no
// "vscode" import.

/** The options of a picker: every list in order, once per id, without the ones already linked. */
export function uniqueChoices<T extends { id: number }>(
  lists: readonly (readonly T[])[],
  linked: Iterable<number>,
): T[] {
  const seen = new Set(linked);
  const choices: T[] = [];
  for (const choice of lists.flat()) {
    if (!seen.has(choice.id)) {
      seen.add(choice.id);
      choices.push(choice);
    }
  }
  return choices;
}

/** The number typed for "another PR / work item": "1234" or "#1234"; undefined when it is not one. */
export function parseTypedId(input: string): number | undefined {
  const match = /^#?(\d+)$/.exec(input.trim());
  return match && Number(match[1]) > 0 ? Number(match[1]) : undefined;
}

/** A pull request the "Link to a PR…" picker can offer. */
export interface PullRequestChoice {
  id: number;
  repoId: string;
  title: string;
  sourceBranch: string;
}

/** My open pull requests, then the ones I review, each once, without the ones already linked. */
export function pullRequestChoices(
  mine: readonly PullRequestChoice[],
  reviews: readonly PullRequestChoice[],
  linked: Iterable<number>,
): PullRequestChoice[] {
  return uniqueChoices([mine, reviews], linked);
}

/** A work item the link pickers can offer; `assignee` is what to show ("You", a name). */
export interface WorkItemChoice {
  id: number;
  title: string;
  type: string;
  state?: string;
  assignee?: string;
}

export type LinkWorkItemRow =
  | { kind: "typed"; id: number; known?: WorkItemChoice }
  | { kind: "separator"; label: string }
  | { kind: "choice"; choice: WorkItemChoice };

const toChoiceRow = (choice: WorkItemChoice): LinkWorkItemRow => ({ kind: "choice", choice });

/**
 * The rows of "Link to a work item…" on a PR: the typed number first (so a work item that is in
 * no list can still be picked), then the tasks of the PR's own work items (siblings included),
 * then the work items of the user's list. Each id once, the ones already linked left out.
 */
export function linkWorkItemRows(input: {
  typed: string;
  near: readonly WorkItemChoice[];
  list: readonly WorkItemChoice[];
  linked: Iterable<number>;
}): LinkWorkItemRow[] {
  const linked = new Set(input.linked);
  const typedId = parseTypedId(input.typed);
  const rows: LinkWorkItemRow[] = [];
  const skip = new Set(linked);
  if (typedId !== undefined && !linked.has(typedId)) {
    const known = [...input.near, ...input.list].find((choice) => choice.id === typedId);
    rows.push(known ? { kind: "typed", id: typedId, known } : { kind: "typed", id: typedId });
    skip.add(typedId);
  }
  const near = uniqueChoices([input.near], skip);
  near.forEach((choice) => skip.add(choice.id));
  const list = uniqueChoices([input.list], skip);
  if (near.length) {
    rows.push(
      { kind: "separator", label: "Tasks of the PR's work items" },
      ...near.map(toChoiceRow),
    );
  }
  if (list.length) {
    rows.push({ kind: "separator", label: "Your list" }, ...list.map(toChoiceRow));
  }
  return rows;
}

/** An item of the user's list as the branch pickers see it. */
export interface ListedItem {
  id: number;
  title: string;
  type: string;
  level: MenuLevel;
  /** A task: the item it is listed under. */
  parentId?: number;
  state?: string;
  /** What to show ("You", a name); none: unassigned. */
  assignee?: string;
  /** The branches already linked to it, by name. */
  branches: readonly string[];
}

/** An item of the list as a "Link to a work item…" choice. */
export const toWorkItemChoice = (i: ListedItem): WorkItemChoice => ({
  id: i.id,
  title: i.title,
  type: i.type,
  ...(i.state ? { state: i.state } : {}),
  ...(i.assignee ? { assignee: i.assignee } : {}),
});

/** The tasks of the list; those under the work items of the target first. Each once. */
export function taskChoices(items: readonly ListedItem[], near: Iterable<number>): ListedItem[] {
  const close = new Set(near);
  const tasks = uniqueChoices(
    [items.filter((i) => i.level === "task" && i.parentId !== undefined)],
    [],
  );
  const under = (t: ListedItem): number =>
    t.parentId !== undefined && close.has(t.parentId) ? 0 : 1;
  return tasks
    .map((t, i) => ({ t, i }))
    .sort((a, b) => under(a.t) - under(b.t) || a.i - b.i)
    .map((x) => x.t);
}

/** The requirement-level items and the bugs of the list that do not have the branch yet. */
export function backlogChoices(items: readonly ListedItem[], branch: string): ListedItem[] {
  return uniqueChoices(
    [
      items.filter(
        (i) => (i.level === "requirement" || i.level === "bug") && !i.branches.includes(branch),
      ),
    ],
    [],
  );
}
