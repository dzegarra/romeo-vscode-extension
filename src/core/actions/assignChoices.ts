// "Assign to…" of the context menu (spec 017, FR-007): the sections of the QuickPick, each person once in the first
// section that has them. Ported from the old project and generalized: the levels are the ancestors above the
// requirement level (no type names), and the teams are the followed ones. Pure, no "vscode" import.

/** A person as Azure DevOps names them: the display name and, when known, the sign-in name. */
export interface AssignPerson {
  name: string;
  uniqueName?: string;
  /** The key of the photo (graph descriptor), when known. */
  photoKey?: string;
}

/** What the QuickPick needs of a work item and of each ancestor. */
export interface WorkHead {
  id: number;
  title: string;
  /** `System.WorkItemType`, shown as it is. */
  type: string;
  parentId?: number;
  assignee?: AssignPerson;
}

/**
 * The parents of `item` going up (nearest first), from the heads read. Stops at a head not read and at a loop.
 * The caller keeps the ones above the requirement level.
 */
export function ancestorChain(item: WorkHead, heads: ReadonlyMap<number, WorkHead>): WorkHead[] {
  const chain: WorkHead[] = [];
  const seen = new Set([item.id]);
  for (let head = item; head.parentId !== undefined && !seen.has(head.parentId);) {
    const parent = heads.get(head.parentId);
    if (!parent) break;
    seen.add(parent.id);
    chain.push(parent);
    head = parent;
  }
  return chain;
}

/** One row of a link query: `source` is null on the row of the root itself. */
export interface LinkEdge {
  source: number | null;
  target: number;
}

/** Every work item under `root` (children, their children…), `root` excluded, from the rows of a tree query. */
export function descendantsOf(root: number, edges: readonly LinkEdge[]): number[] {
  const children = new Map<number, number[]>();
  for (const { source, target } of edges) {
    if (source !== null) children.set(source, [...(children.get(source) ?? []), target]);
  }
  const found = new Set<number>();
  const pending = [root];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    for (const child of children.get(id) ?? []) {
      if (child !== root && !found.has(child)) {
        found.add(child);
        pending.push(child);
      }
    }
  }
  return [...found];
}

/** What is read of each work item under an ancestor. */
export interface WorkFacts {
  assignee?: AssignPerson;
  /** The state is in the Removed category: not counted. */
  removed: boolean;
}

export interface AssigneeCount {
  person: AssignPerson;
  count: number;
}

/** Same person: the sign-in names when both have one, else the display names; never case-sensitive. */
export function samePerson(a: AssignPerson, b: AssignPerson): boolean {
  if (a.uniqueName && b.uniqueName) {
    return a.uniqueName.trim().toLowerCase() === b.uniqueName.trim().toLowerCase();
  }
  return a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
}

/** The people with work items among `ids` (any type, any state but Removed), the most first, then by name. */
export function countAssignees(
  ids: readonly number[],
  facts: ReadonlyMap<number, WorkFacts>,
): AssigneeCount[] {
  const counts: AssigneeCount[] = [];
  for (const id of ids) {
    const fact = facts.get(id);
    const assignee = fact?.assignee;
    if (!assignee || fact.removed) continue;
    const known = counts.find((entry) => samePerson(entry.person, assignee));
    if (known) known.count += 1;
    else counts.push({ person: assignee, count: 1 });
  }
  return counts.sort((a, b) => b.count - a.count || a.person.name.localeCompare(b.person.name));
}

/** A followed team and its members, with a short name for the badges. */
export interface AssignTeam {
  name: string;
  badge: string;
  members: readonly AssignPerson[];
}

/** An ancestor above the requirement level (nearest first); `counts` stay undefined while they are read. */
export interface AssignAncestor {
  head: WorkHead;
  counts?: readonly AssigneeCount[];
}

/**
 * What the write needs of a choice: `assign` is the value of `System.AssignedTo` (the sign-in name, else the
 * display name; never the bare identity id, API-WI-20), `remove` empties the field (API-WI-21).
 */
export type AssignChoice = { kind: "assign"; value: string } | { kind: "remove" };

export type AssignRow =
  | { kind: "separator"; label: string }
  | {
      kind: "person";
      label: string;
      description: string;
      detail?: string;
      person: AssignPerson;
      current: boolean;
      choice: AssignChoice;
    }
  | { kind: "busy"; label: string }
  | { kind: "unassign"; label: string; description: string; choice: AssignChoice };

export interface AssignInput {
  item: WorkHead;
  /** The work item right above it, with its assignee. */
  parent?: WorkHead;
  /** The ancestors above the requirement level, nearest first. */
  ancestors: readonly AssignAncestor[];
  /** The followed teams. */
  teams: readonly AssignTeam[];
}

const headText = (head: WorkHead): string => `${head.type} #${String(head.id)}`;
const plural = (count: number): string => `${String(count)} work item${count === 1 ? "" : "s"}`;

/** The choice of a person: what `updateAssignee` is given. */
export const choiceOf = (person: AssignPerson): AssignChoice => ({
  kind: "assign",
  value: person.uniqueName ?? person.name,
});

/**
 * The rows of the QuickPick, in order: the assignee of the parent, the most work under each ancestor (nearest first),
 * the members of the followed teams by name, then "Unassigned" when the item has an assignee. A person is listed once,
 * in the first section that has them; the current assignee keeps that place, marked.
 */
export function buildAssignRows(input: AssignInput): AssignRow[] {
  const { item, parent, ancestors, teams } = input;
  const listed: AssignPerson[] = [];
  const badgesOf = (person: AssignPerson): string =>
    teams
      .filter((team) => team.members.some((member) => samePerson(member, person)))
      .map((team) => team.badge)
      .join(" · ");
  const rows: AssignRow[] = [];
  const add = (person: AssignPerson, description: string, detail?: string): void => {
    if (listed.some((entry) => samePerson(entry, person))) return;
    listed.push(person);
    const current = item.assignee !== undefined && samePerson(item.assignee, person);
    rows.push({
      kind: "person",
      label: person.name,
      description: current ? "current" : description,
      ...(detail ? { detail } : {}),
      person,
      current,
      choice: choiceOf(person),
    });
  };
  const section = (label: string, fill: () => void): void => {
    const before = rows.length;
    rows.push({ kind: "separator", label });
    fill();
    if (rows.length === before + 1) rows.pop();
  };

  if (parent?.assignee) {
    const { assignee } = parent;
    section(`Assigned to the parent · ${headText(parent)}`, () => {
      add(assignee, badgesOf(assignee));
    });
  }
  for (const { head, counts } of ancestors) {
    if (!counts) continue;
    section(`Most work under ${headText(head)} · ${head.title}`, () => {
      counts.forEach(({ person, count }) => {
        add(person, badgesOf(person), plural(count));
      });
    });
  }
  const waiting = ancestors.filter((entry) => !entry.counts).map((entry) => headText(entry.head));
  if (waiting.length) {
    rows.push({ kind: "separator", label: `Most work under ${waiting.join(" and ")}` });
    rows.push({ kind: "busy", label: "Counting…" });
  }
  section("Team members", () => {
    const everyone: AssignPerson[] = [];
    for (const team of teams) {
      for (const member of team.members) {
        if (!everyone.some((entry) => samePerson(entry, member))) everyone.push(member);
      }
    }
    everyone
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((person) => {
        add(person, badgesOf(person));
      });
  });
  if (item.assignee) {
    rows.push({ kind: "separator", label: "" });
    rows.push({
      kind: "unassign",
      label: "Unassigned",
      description: "remove the assignee",
      choice: { kind: "remove" },
    });
  }
  return rows;
}

/** The title of the QuickPick: "Assign Item #60296 · Login form validation". */
export const assignTitle = (item: WorkHead): string => `Assign ${headText(item)} · ${item.title}`;

/** The text under the field while the counts are read. */
export function countingText(ancestors: readonly AssignAncestor[]): string {
  return `Counting the work under ${ancestors.map((entry) => headText(entry.head)).join(" and ")}…`;
}

/** A short badge for a team: the initials of its words (up to three), else its name. */
export function teamBadge(name: string): string {
  const initials = name
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .join("")
    .slice(0, 3);
  return initials || name;
}
