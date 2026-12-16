// Team rules settings (025 FR-001, FR-003, FR-004, FR-006): pure read + validate of
// `romeo-azdo.rules.*`. No vscode import: the caller gives a getter of keys relative to
// `romeo-azdo.rules.` (the defaults live in package.json, the code defaults are "off").
// Every rule is off by default; a malformed value turns that rule off, never throws.

export interface RequiredFieldsRule {
  types: string[];
  states: string[];
  /** The fields' reference names (the Glossary's Reference name column). */
  referenceNames: string[];
}
export interface TagGroup {
  name: string;
  tags: string[];
  titleText?: string;
}
export interface RequiredChange {
  name: string;
  paths: string;
  skipLabel: string;
}

export interface WorkItemRules {
  tasksOpenWhenFinished: boolean;
  taskBranchNotLinked: boolean;
  taskPullRequestNotLinked: boolean;
  pullRequestTask: { enabled: boolean; titlePattern: RegExp | undefined };
  noTasksWhenStarted: boolean;
  duplicates: boolean;
  notInSprintPlan: boolean;
  requiredFields: RequiredFieldsRule[];
  tagGroups: TagGroup[];
}

export interface PullRequestRules {
  /** Undefined: off (empty or invalid). */
  titlePattern: RegExp | undefined;
  /** The source text of `titlePattern`, for the warning text. */
  titlePatternText: string;
  minDescriptionLength: number;
  minRequiredReviewers: number;
  requireLinkedWorkItem: boolean;
  autoCompleteNoBugTransition: boolean;
  autoCompleteDeleteBranch: boolean;
  maxOpenDays: number;
  maxFilesChanged: number;
  requiredChanges: RequiredChange[];
}

/**
 * Who gets the alerts of an item assigned to someone else that is listed for my tasks in it:
 * `shared`, all of them; `assignee`, only those about my tasks (an item with no owner is shared).
 */
export type AlertOwner = "shared" | "assignee";

export interface RulesSettings {
  workItems: WorkItemRules;
  pullRequests: PullRequestRules;
  alwaysShowAlerts: boolean;
  alertOwner: AlertOwner;
}

export type RulesGetter = (key: string) => unknown;
export type RulesLogger = (message: string) => void;

export const DEFAULT_PR_TASK_PATTERN = "\\b(PR|Pull Request)\\b";

const bool = (v: unknown): boolean => v === true;
const count = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
const strings = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.filter((s): s is string => typeof s === "string" && s.trim() !== "").map((s) => s.trim())
    : [];
const records = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v)
    ? v.filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    : [];
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Logs each problem once per logger (keyed by its text). */
const warned = new WeakMap<RulesLogger, Set<string>>();

function warnOnce(log: RulesLogger, message: string): void {
  const seen = warned.get(log) ?? new Set<string>();
  warned.set(log, seen);
  if (seen.has(message)) return;
  seen.add(message);
  log(message);
}

function pattern(key: string, source: string, log: RulesLogger): RegExp | undefined {
  if (source === "") return undefined;
  try {
    return new RegExp(source, "i");
  } catch {
    warnOnce(
      log,
      `Team rule off: romeo-azdo.rules.${key} is not a valid regular expression: ${source}`,
    );
    return undefined;
  }
}

export function readRulesSettings(get: RulesGetter, log: RulesLogger = () => {}): RulesSettings {
  const requiredFields = records(get("requiredFields"))
    .map((r, index) => {
      // `fields` was renamed `referenceNames`: say so instead of ignoring the rule in silence.
      if (r.referenceNames === undefined && r.fields !== undefined)
        warnOnce(
          log,
          `Team rule off: romeo-azdo.rules.requiredFields[${String(index)}] uses "fields", which is now "referenceNames"`,
        );
      return {
        types: strings(r.types),
        states: strings(r.states),
        referenceNames: strings(r.referenceNames),
      };
    })
    .filter((r) => r.referenceNames.length > 0);

  const tagGroups = records(get("tagGroups"))
    .map((r): TagGroup => {
      const titleText = text(r.titleText);
      return {
        name: text(r.name),
        tags: strings(r.tags),
        ...(titleText ? { titleText } : {}),
      };
    })
    .filter((g) => g.name !== "" && g.tags.length > 0);

  const requiredChanges = records(get("pullRequests.requiredChanges"))
    .map((r) => ({ name: text(r.name), paths: text(r.paths), skipLabel: text(r.skipLabel) }))
    .filter((r) => r.name !== "" && r.paths !== "");

  const prTitle = text(get("pullRequests.titlePattern"));
  const taskPattern = get("pullRequestTask.titlePattern");

  return {
    alwaysShowAlerts: bool(get("alwaysShowAlerts")),
    alertOwner: get("alertOwner") === "assignee" ? "assignee" : "shared",
    workItems: {
      tasksOpenWhenFinished: bool(get("tasksOpenWhenFinished")),
      taskBranchNotLinked: bool(get("taskBranchNotLinked")),
      taskPullRequestNotLinked: bool(get("taskPullRequestNotLinked")),
      pullRequestTask: {
        enabled: bool(get("pullRequestTask.enabled")),
        titlePattern: pattern(
          "pullRequestTask.titlePattern",
          typeof taskPattern === "string" ? taskPattern.trim() : DEFAULT_PR_TASK_PATTERN,
          log,
        ),
      },
      noTasksWhenStarted: bool(get("noTasksWhenStarted")),
      duplicates: bool(get("duplicates")),
      notInSprintPlan: bool(get("notInSprintPlan")),
      requiredFields,
      tagGroups,
    },
    pullRequests: {
      titlePattern: pattern("pullRequests.titlePattern", prTitle, log),
      titlePatternText: prTitle,
      minDescriptionLength: count(get("pullRequests.minDescriptionLength")),
      minRequiredReviewers: count(get("pullRequests.minRequiredReviewers")),
      requireLinkedWorkItem: bool(get("pullRequests.requireLinkedWorkItem")),
      autoCompleteNoBugTransition: bool(get("pullRequests.autoCompleteNoBugTransition")),
      autoCompleteDeleteBranch: bool(get("pullRequests.autoCompleteDeleteBranch")),
      maxOpenDays: count(get("pullRequests.maxOpenDays")),
      maxFilesChanged: count(get("pullRequests.maxFilesChanged")),
      requiredChanges,
    },
  };
}

/** The rule names a cache of reads can depend on (the data of 025's stores, FR-008). */
export type RuleReadKey = "duplicates" | "notInSprintPlan" | "requiredChanges" | "labels";

/** Whether the rule that needs the reads of `key` is on: false means ask nothing, keep nothing. */
export function readsNeeded(s: RulesSettings, key: RuleReadKey): boolean {
  switch (key) {
    case "duplicates":
      return s.workItems.duplicates;
    case "notInSprintPlan":
      return s.workItems.notInSprintPlan;
    case "requiredChanges":
    case "labels":
      return s.pullRequests.requiredChanges.length > 0;
  }
}
