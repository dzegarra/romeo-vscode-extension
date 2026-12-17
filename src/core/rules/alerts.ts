import { isReopened } from "../fill/reopened";
import { boardMarker, type TeamPlan } from "../myWork/boardVisibility";
import type { Classified } from "../process/model";
import { includesName, sameName } from "../process/names";
import { isClosed, isOpen } from "../process/stateCategory";
import { pathIsUnder, samePath } from "../sprints/paths";
import type { WorkItemRules } from "./settings";
import { tagGroupFindings } from "./tagGroups";

// Work item alerts (025 US1): ported from the old project's rules/alerts.ts, by category (FR-002):
// the checked items are the requirement and bug levels, "finished" is Resolved or Completed,
// "started" is InProgress, an open task is any task that is not Completed or Removed. No type,
// state, field, tag or link name is written here: names come from the settings. A part of the
// input that is absent was not read, and the rules that use it say nothing (constitution II).
// Pure.

export type RuleId =
  | "tasksOpenWhenFinished"
  | "taskBranchNotLinked"
  | "taskPullRequestNotLinked"
  | "pullRequestTask"
  | "noTasksWhenStarted"
  | "duplicates"
  | "notInSprintPlan"
  | "requiredFields"
  | "tagGroups"
  | "fillReopened";

export interface Alert {
  rule: RuleId;
  message: string;
  /** What the alert is about when its rule names one (snooze key, 054/FR-002): a group, task, PR, item or field. */
  subject?: string;
  /** What the fix of the right-click menu (T011) works on; absent: the alert has no fix. */
  fix?: {
    branch?: string;
    prId?: number;
    itemId?: number;
    taskIds?: number[];
    createTask?: true;
    /** `requiredFields`: the empty field, as the rule names it (029 Fill); `fillReopened`: the field to clear. */
    field?: string;
    /** The label of `field`, for the fix's text. */
    label?: string;
  };
}

export interface AlertTask {
  id: number;
  title: string;
  state: string;
  category: Classified;
  /** The PRs linked to the task itself. */
  pullRequestIds: number[];
  /** The branches linked to the task itself (names). */
  branches: string[];
  /** The task's type, for the texts; absent: the id alone. */
  type?: string;
  /** For notInSprintPlan; absent: unknown, the task is not checked. */
  areaPath?: string;
  iterationPath?: string;
}

export interface AlertIteration {
  path: string;
  /** The sprint's name; absent: the last segment of the path. */
  name?: string;
}

/** The original of the item, or an item duplicating it, as read. */
export interface AlertDuplicate {
  id: number;
  state: string;
  /** The category of `state` (the `states.categories` setting applied); absent or Unknown: the state names are compared. */
  category?: Classified;
  iteration: AlertIteration;
  /** "original": the item is a duplicate of this one; "duplicate": this one duplicates the item. */
  role: "duplicate" | "original";
}

export interface AlertPullRequest {
  id: number;
  status: "active" | "completed" | "abandoned";
  isDraft: boolean;
}

/** 029 US3: a fill entry with `clearWhenReopened` whose field has a value on the item. */
export interface FillClearCheck {
  /** The entry's field, as the setting names it (its reference name). */
  field: string;
  /** The field's label, for the text. */
  label: string;
  /** The value held, as text. */
  value: string;
  /** The entry's states (names, for the text) and where they stand in the type (for the decision). */
  states: string[];
  statePositions: (number | undefined)[];
  /** Where the item's state stands in the type; undefined: Removed or unknown. */
  position: number | undefined;
}

export interface AlertInput {
  /** The type's name, only to match the `types` of `requiredFields`. */
  type: string;
  title?: string;
  state: string;
  category: Classified;
  tags: string[];
  /** Fields by reference name. */
  fields: Record<string, unknown>;
  /** Lower case reference names the item's type is known to have; absent: unknown, `requiredFields` says nothing. */
  knownFields?: ReadonlySet<string>;
  areaPath?: string;
  iteration?: AlertIteration;
  tasks: AlertTask[];
  /** False: some children could not be read, the rules about having tasks say nothing. */
  tasksKnown?: boolean;
  /** The PRs of the item and its tasks that were read; absent: not read, the PR rules say nothing. */
  pullRequests?: AlertPullRequest[];
  /** The branches linked to the item itself; absent: not read. */
  branches?: string[];
  /** The ids of the PRs linked to the item itself; absent: not read. */
  linkedPullRequestIds?: number[];
  /** The originals and duplicates that were read (the unread ones say nothing). */
  duplicates?: AlertDuplicate[];
  /** The areas and sprints of every team of the project; absent: not read. */
  teamPlans?: readonly TeamPlan[];
  /** 029: the entries to clear when reopened that hold a value; absent: none or not read. */
  fillClear?: FillClearCheck[];
  /** The label of a field of the item's type, for the texts; absent or unknown: the reference name. */
  labelOf?: (referenceName: string) => string | undefined;
}

const isFinished = (c: Classified): boolean => c === "Resolved" || c === "Completed";
const lower = (s: string): string => s.trim().toLowerCase();

const describeTasks = (tasks: AlertTask[]): string =>
  tasks.map((t) => `${t.id} ${t.title} (${t.state})`).join(", ");

function tasksOpenWhenFinished(input: AlertInput): Alert[] {
  const open = input.tasks.filter((t) => isOpen(t.category));
  if (!isFinished(input.category) || open.length === 0) return [];
  return [
    {
      rule: "tasksOpenWhenFinished",
      message: `Is ${input.state} but ${
        open.length === 1 ? "1 task is" : `${open.length} tasks are`
      } not done: ${describeTasks(open)}`,
      fix: { taskIds: open.map((t) => t.id) },
    },
  ];
}

/** The branch of an open task that the item does not link: somebody forgot to link it. */
function taskBranchNotLinked(input: AlertInput): Alert[] {
  if (isFinished(input.category) || isClosed(input.category) || !input.branches) return [];
  const linked = new Set(input.branches);
  return input.tasks
    .filter((t) => isOpen(t.category))
    .flatMap((t) =>
      [...new Set(t.branches)]
        .filter((b) => !linked.has(b))
        .map((b) => ({
          rule: "taskBranchNotLinked" as const,
          message: `Branch ${b} of task ${t.id} is not linked to this work item`,
          subject: String(t.id),
          fix: { branch: b, itemId: t.id },
        })),
    );
}

/** The PR of an open task that the item does not link; abandoned PRs are left alone. */
function taskPullRequestNotLinked(input: AlertInput): Alert[] {
  if (
    isFinished(input.category) ||
    isClosed(input.category) ||
    !input.linkedPullRequestIds ||
    !input.pullRequests
  )
    return [];
  const skipped = new Set([
    ...input.linkedPullRequestIds,
    ...input.pullRequests.filter((p) => p.status === "abandoned").map((p) => p.id),
  ]);
  // The first task of each PR, so a PR shared by two tasks is reported once.
  const taskOf = new Map<number, number>();
  for (const t of input.tasks.filter((x) => isOpen(x.category)))
    for (const id of t.pullRequestIds)
      if (!skipped.has(id) && !taskOf.has(id)) taskOf.set(id, t.id);
  return [...taskOf].map(([id, taskId]) => ({
    rule: "taskPullRequestNotLinked" as const,
    message: `PR ${id} of task ${taskId} is not linked to this work item`,
    subject: String(taskId),
    fix: { prId: id, itemId: taskId },
  }));
}

interface PrWithTasks {
  pr: AlertPullRequest;
  tasks: AlertTask[];
}

/**
 * The PR task of each PR: the tasks linked to it (any title). Once, a PR with none gets the unlinked
 * tasks whose title matches the pattern (items from before tasks were linked). Active PRs go first.
 */
function tasksOfPullRequests(
  input: AlertInput,
  prs: AlertPullRequest[],
  pattern: RegExp | undefined,
): PrWithTasks[] {
  const entries = prs
    .filter((p) => p.status !== "abandoned")
    .sort((a, b) => Number(b.status === "active") - Number(a.status === "active"))
    .map((pr) => ({ pr, tasks: input.tasks.filter((t) => t.pullRequestIds.includes(pr.id)) }));
  const legacy = pattern
    ? input.tasks.filter((t) => t.pullRequestIds.length === 0 && pattern.test(t.title))
    : [];
  const bare = entries.find((e) => e.tasks.length === 0);
  if (bare && legacy.length > 0) bare.tasks = legacy;
  return entries;
}

function pullRequestAlerts({ pr, tasks }: PrWithTasks): Alert[] {
  const label = `PR ${pr.id}`;
  if (pr.status === "active" && !pr.isDraft) {
    if (tasks.length === 0)
      return [
        {
          rule: "pullRequestTask",
          message: `${label} has no PR task`,
          subject: String(pr.id),
          fix: { prId: pr.id },
        },
      ];
    if (tasks.some((t) => t.category === "InProgress")) return [];
    const [task] = tasks;
    return [
      {
        rule: "pullRequestTask",
        message: `${label} is published but its task ${task!.id} is ${task!.state} (should be in progress)`,
        subject: String(pr.id),
        fix: { prId: pr.id, itemId: task!.id },
      },
    ];
  }
  // A merged PR leaves none of its tasks open: a task already Done beside it (the branch's own task,
  // also linked to the PR) does not excuse another one still open.
  if (pr.status === "completed")
    return tasks
      .filter((t) => isOpen(t.category))
      .map((t) => ({
        rule: "pullRequestTask",
        message: `${label} is completed but its task ${t.id} is ${t.state} (should be completed)`,
        subject: `${pr.id}/${t.id}`,
        fix: { prId: pr.id, itemId: t.id },
      }));
  return [];
}

function pullRequestTaskAlerts(input: AlertInput, rules: WorkItemRules): Alert[] {
  if (!input.pullRequests) return [];
  return tasksOfPullRequests(input, input.pullRequests, rules.pullRequestTask.titlePattern).flatMap(
    pullRequestAlerts,
  );
}

/** Started but no task. Removed tasks do not count. */
function noTasksWhenStarted(input: AlertInput): Alert[] {
  if (input.tasksKnown === false || input.category !== "InProgress") return [];
  if (input.tasks.some((t) => t.category !== "Removed")) return [];
  return [
    {
      rule: "noTasksWhenStarted",
      message: `Is ${input.state} but has no tasks (team rule: create them when the work starts)`,
      fix: { createTask: true },
    },
  ];
}

const whereIs = (i: AlertIteration): string => (i.name ? `in ${i.name}` : "not planned");

/**
 * Two items in the same state, by category when both are known (Approved and Committed are both
 * InProgress), else by name.
 */
const sameStateAs = (input: AlertInput, other: AlertDuplicate): boolean =>
  other.category !== undefined && other.category !== "Unknown" && input.category !== "Unknown"
    ? other.category === input.category
    : sameName(other.state, input.state);

/** A duplicate and its original planned in the same iteration and in the same state category; each side is told. */
function duplicateAlerts(input: AlertInput): Alert[] {
  const { iteration } = input;
  return (input.duplicates ?? []).flatMap((other) => {
    const label = `its ${other.role} #${other.id}`;
    const out: Alert[] = [];
    if (iteration && !samePath(other.iteration.path, iteration.path))
      out.push({
        rule: "duplicates",
        message: `Not planned with ${label}: it is ${whereIs(other.iteration)}, this one ${whereIs(iteration)}`,
        subject: String(other.id),
        fix: { itemId: other.id },
      });
    if (!sameStateAs(input, other))
      out.push({
        rule: "duplicates",
        message: `Is ${input.state} but ${label} is ${other.state} (should be in the same state category)`,
        subject: String(other.id),
        fix: { itemId: other.id },
      });
    return out;
  });
}

const lastSegment = (path: string): string => path.split("\\").filter(Boolean).pop() ?? path;

const depth = (path: string): number => path.split("\\").filter(Boolean).length;

/**
 * The teams owning `areaPath` that did not select `iterationPath`: the item shows on no sprint
 * board (004 FR-009's check). Only a sprint counts: not the project root, nor a folder that holds
 * the teams' sprints. Unknown plans, area or iteration: undefined. `teams` names only the closest
 * owners (the deepest area that matches), as a parent area's team is rarely the one meant.
 */
function notOnBoard(
  areaPath: string | undefined,
  iteration: AlertIteration | undefined,
  teamPlans: readonly TeamPlan[] | undefined,
): { teams: string[]; sprint: string } | undefined {
  if (!iteration || !areaPath || !teamPlans) return undefined;
  if (depth(iteration.path) < 2) return undefined;
  const holdsSprints = teamPlans.some((p) =>
    (p.sprintPaths ?? []).some(
      (s) => pathIsUnder(s, iteration.path, true) && !samePath(s, iteration.path),
    ),
  );
  if (holdsSprints) return undefined;
  const sprint = iteration.name ?? lastSegment(iteration.path);
  const marker = boardMarker(areaPath, iteration.path, sprint, teamPlans);
  if (!marker) return undefined;
  const closeness = (p: TeamPlan): number =>
    Math.max(
      0,
      ...(p.areas ?? [])
        .filter((a) => pathIsUnder(areaPath, a.value, a.includeChildren))
        .map((a) => depth(a.value)),
    );
  const owners = teamPlans.filter((p) => marker.teams.includes(p.name));
  const best = Math.max(...owners.map(closeness));
  return { teams: owners.filter((p) => closeness(p) === best).map((p) => p.name), sprint };
}

/** "A", "A and B", "A, B and C". */
const listOf = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const doesNotUse = (teams: readonly string[]): string =>
  `a sprint ${listOf(teams)} ${teams.length === 1 ? "does" : "do"} not use, so no sprint board shows it`;

/**
 * One of the item's tasks (not removed) is in a sprint that no team owning its area uses, e.g. a
 * task planned in another team's sprint. The item itself never is: the sidebar lists an item only
 * in a sprint of a team that owns its area (004/FR-001). The task's fix: the item's sprint.
 */
function sprintPlanAlerts(input: AlertInput): Alert[] {
  const { iteration, areaPath, teamPlans } = input;
  const out: Alert[] = [];
  const parentSprint =
    iteration && depth(iteration.path) >= 2
      ? (iteration.name ?? lastSegment(iteration.path))
      : undefined;
  // A done task counts in the other team's sprint too; a closed item's history is left alone.
  for (const t of isClosed(input.category) ? [] : input.tasks) {
    if (t.category === "Removed" || !t.iterationPath) continue;
    const off = notOnBoard(t.areaPath, { path: t.iterationPath }, teamPlans);
    if (!off) continue;
    const move =
      parentSprint && t.areaPath && areaPath && samePath(t.areaPath, areaPath)
        ? `Move it to ${parentSprint}, like its parent`
        : `Move it to a sprint of ${listOf(off.teams)}`;
    out.push({
      rule: "notInSprintPlan",
      message: `${t.type ? `${t.type} ` : ""}${t.id} "${t.title}" is in ${off.sprint}, ${doesNotUse(off.teams)}. ${move}, or change its area.`,
      subject: String(t.id),
      fix: { itemId: t.id },
    });
  }
  return out;
}

const isEmpty = (v: unknown): boolean =>
  v === undefined || v === null || (typeof v === "string" && v.trim() === "");

/** The listed fields of the item's type and state with no value; a field the type is not known to have is ignored. */
function requiredFieldAlerts(input: AlertInput, rules: WorkItemRules): Alert[] {
  const known = input.knownFields;
  if (!known) return [];
  const bag = new Map(Object.entries(input.fields).map(([k, v]) => [k.toLowerCase(), v]));
  const names = new Set<string>();
  for (const rule of rules.requiredFields) {
    if (rule.types.length > 0 && !includesName(rule.types, input.type)) continue;
    if (rule.states.length > 0 && !includesName(rule.states, input.state)) continue;
    for (const f of rule.referenceNames) names.add(f);
  }
  return [...names]
    .filter((f) => known.has(lower(f)) && isEmpty(bag.get(lower(f))))
    .map((f) => {
      const label = input.labelOf?.(f) ?? f;
      return {
        rule: "requiredFields" as const,
        message: `"${label}" is empty`,
        subject: f,
        fix: { field: f, label },
      };
    });
}

/** A value left on an item that went back before every state of its fill entry (029 FR-008). */
function fillReopenedAlerts(input: AlertInput): Alert[] {
  return (input.fillClear ?? [])
    .filter((c) => isReopened(c.statePositions, c.position))
    .map((c) => ({
      rule: "fillReopened" as const,
      message: `Is ${input.state} but "${c.label}" is still ${c.value} (reopened? a new value is proposed when it is ${c.states.join(" or ")} again)`,
      subject: c.field,
      fix: { field: c.field, label: c.label },
    }));
}

/** The alerts of one requirement-level or bug-level item; only the rules that are on run. */
export function findAlerts(input: AlertInput, rules: WorkItemRules): Alert[] {
  return [
    ...(rules.tasksOpenWhenFinished ? tasksOpenWhenFinished(input) : []),
    ...(rules.taskBranchNotLinked ? taskBranchNotLinked(input) : []),
    ...(rules.taskPullRequestNotLinked ? taskPullRequestNotLinked(input) : []),
    ...(rules.pullRequestTask.enabled ? pullRequestTaskAlerts(input, rules) : []),
    ...(rules.requiredFields.length > 0 ? requiredFieldAlerts(input, rules) : []),
    ...(rules.duplicates ? duplicateAlerts(input) : []),
    ...(rules.noTasksWhenStarted ? noTasksWhenStarted(input) : []),
    ...(rules.notInSprintPlan ? sprintPlanAlerts(input) : []),
    ...fillReopenedAlerts(input),
    ...(rules.tagGroups.length > 0
      ? tagGroupFindings(input, rules.tagGroups).map(({ group, message }) => ({
          rule: "tagGroups" as const,
          message,
          subject: group,
        }))
      : []),
  ];
}
