import type { TeamBacklogModel } from "../process/model";
import { includesName } from "../process/names";
import { levelOfType } from "../process/teamBacklog";

// The menu model of every webview (017 FR-001): what a right-click stands for, and what is known
// of it now. VS Code merges the `data-vscode-context` of the clicked element and its ancestors
// (the nearest wins); the `webview/context` menus of package.json read its keys in their `when`
// clauses and the command receives the same object. Every key is always written, whatever the
// target, so a task row inside a card never inherits what the card says. The `ado*` prefix is
// ours. Pure: the DOM side is `src/webview/contextMenu.ts`.

/**
 * What the menu tells apart (constitution I: from the team's backlog, never a type name).
 * `other`: a type on no level of the team, or the team is not known.
 */
export type MenuLevel = "portfolio" | "requirement" | "bug" | "task" | "other";

export const MENU_LEVELS: readonly MenuLevel[] = [
  "portfolio",
  "requirement",
  "bug",
  "task",
  "other",
];

export type MenuTarget =
  | { kind: "workItem"; id: number; level: MenuLevel; typeName: string }
  | { kind: "pullRequest"; key: string; id: number; workItems: number[] }
  | { kind: "branch"; repoId: string; name: string; workItem?: number };

/**
 * What is known about a target, for the `when` clauses. Only true flags are written; a flag whose
 * input is unknown stays false, so the entry is hidden, never disabled (constitution II).
 */
export const MENU_FLAGS = [
  /** The work item is of the open project: else only Open and Copy are offered. */
  "sameProject",
  /** The state list of the item's type is known (Change state…). */
  "hasStateList",
  /** A requirement, or a bug shown with the requirements, and the team has a task level. */
  "canAddTask",
  /** A requirement, or a bug shown with the requirements (FR-010). */
  "canHaveDependencies",
  /** The item (a PR: one of its items) is on the sprint timeline. */
  "onTimeline",
  /** The branch exists in the open repository, is not checked out and has no worktree. */
  "canCheckout",
  /** The branch can be opened in a worktree: it can be checked out, or it already has one (026). */
  "canOpenWorktree",
  /** The branch is checked out in another worktree of the open repository (026). */
  "hasWorktree",
  /** That worktree can be removed (026); the main working tree is refused when the command runs. */
  "canRemoveWorktree",
  /** The branch is the one checked out in this window (Pull latest). */
  "isCurrent",
  /** Checked out, and the default branch is known and is another branch (Rebase). */
  "canRebase",
  "canCreateBranch",
  "canCreatePullRequest",
  /** The branch exists and its pull request was completed (007). */
  "canDeleteBranch",
  /** The branch is in the open repository (Link branch to…). */
  "canLinkBranch",
  /** The PR has a CI run among the runs already read (017 US5; team work store, 0 requests). */
  "hasRun",
  /** The PR has notes to dismiss (052). */
  "hasEvents",
  // The pull request's state, for its menu (008 FR-004, 009).
  "prOpen",
  "prDraft",
  "prMine",
  /** Nothing blocks completing it now. */
  "prReady",
  /** Auto-complete is set. */
  "prAuto",
  "prCiFailed",
  /** My open PR's branch is behind its target (020 Restart merge). */
  "canRestartMerge",
  /** My open PR targets a merged or missing branch, and the base is known (020 Retarget). */
  "canRetarget",
  /** Someone else's open pull request that I review. */
  "prReview",
  /** The item has a broken team rule with a fix (025: Fix a broken team rule…). */
  "hasFix",
  /** The item has an active team rule alert to snooze (054). */
  "canSnooze",
  /** The item has a snoozed team rule alert (054: Unsnooze team rule alerts). */
  "hasSnoozed",
  /** A fill entry (029) applies to the item: Fill field value…. */
  "hasFill",
] as const;

export type MenuFlag = (typeof MENU_FLAGS)[number];

export type MenuFlags = Partial<Record<MenuFlag, boolean>> & {
  /** Name of the repository's default branch, for "Rebase over <name>" (the menu title is static). */
  defaultBranch?: string;
  /** A work item's level when the host knows it, for a page that has no backlog to read it from. */
  level?: MenuLevel;
};

/** The key of a flag in `data-vscode-context`: `canCheckout` becomes `adoCanCheckout`. */
export const flagKey = (flag: MenuFlag): string =>
  `ado${flag.charAt(0).toUpperCase()}${flag.slice(1)}`;

/** The key flags and targets share in a model: `workItem:24`, `pullRequest:<repoId>/<id>`. */
export const menuStateKey = (kind: MenuTarget["kind"], id: number | string): string =>
  `${kind}:${String(id)}`;

/**
 * The level of a type for this team: a bug type is `bug` (its menu follows where the team shows
 * bugs), else the kind of the level that lists it, else `other`.
 */
export function menuLevelOf(team: TeamBacklogModel | undefined, typeName: string): MenuLevel {
  if (!team) return "other";
  if (includesName(team.bugTypes, typeName)) return "bug";
  return levelOfType(team, typeName)?.kind ?? "other";
}

const workItemsOf = (target: MenuTarget): number[] => {
  switch (target.kind) {
    case "workItem":
      return [target.id];
    case "pullRequest":
      return target.workItems;
    case "branch":
      return target.workItem === undefined ? [] : [target.workItem];
  }
};

/** The work items a target stands for: itself, those of the PR, the one a branch is drawn under. */
export { workItemsOf };

export function menuContext(target: MenuTarget, flags: MenuFlags): Record<string, unknown> {
  const workItems = workItemsOf(target);
  const on = Object.fromEntries(MENU_FLAGS.map((f) => [flagKey(f), flags[f] === true]));
  return {
    adoKind: target.kind,
    adoId: target.kind === "branch" ? 0 : target.id,
    /** A pull request's `<repoId>/<id>`; empty otherwise. */
    adoKey: target.kind === "pullRequest" ? target.key : "",
    adoLevel: target.kind === "workItem" ? target.level : "",
    adoTypeName: target.kind === "workItem" ? target.typeName : "",
    adoRepoId: target.kind === "branch" ? target.repoId : "",
    adoBranch: target.kind === "branch" ? target.name : "",
    adoWorkItem: target.kind === "branch" ? (target.workItem ?? 0) : 0,
    adoWorkItems: target.kind === "pullRequest" ? target.workItems : [],
    adoHasWorkItem: workItems.length > 0,
    adoDefaultBranch: flags.defaultBranch ?? "",
    ...on,
    preventDefaultContextMenuItems: true,
  };
}

/** For an element that is no target: every key blank, so nothing of an ancestor leaks. */
export const blankMenuContext = (): Record<string, unknown> => ({
  ...menuContext({ kind: "branch", repoId: "", name: "" }, {}),
  adoKind: "none",
});

const isId = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;
const ids = (v: unknown): number[] => (Array.isArray(v) ? v.filter(isId) : []);
const KEY = /^[^/\s]{1,100}\/[1-9][0-9]{0,9}$/;

/** What a menu command receives as its argument; undefined when it is not a target of ours. */
export function parseMenuTarget(arg: unknown): MenuTarget | undefined {
  if (typeof arg !== "object" || arg === null) return undefined;
  const o = arg as Record<string, unknown>;
  switch (o["adoKind"]) {
    case "workItem": {
      const id = o["adoId"];
      if (!isId(id)) return undefined;
      const level = MENU_LEVELS.find((l) => l === o["adoLevel"]) ?? "other";
      const typeName = typeof o["adoTypeName"] === "string" ? o["adoTypeName"] : "";
      return { kind: "workItem", id, level, typeName };
    }
    case "pullRequest": {
      const id = o["adoId"];
      const key = o["adoKey"];
      if (!isId(id) || typeof key !== "string" || !KEY.test(key)) return undefined;
      return { kind: "pullRequest", key, id, workItems: ids(o["adoWorkItems"]) };
    }
    case "branch": {
      const repoId = o["adoRepoId"];
      const name = o["adoBranch"];
      if (typeof repoId !== "string" || !repoId || typeof name !== "string" || !name)
        return undefined;
      const workItem = o["adoWorkItem"];
      return { kind: "branch", repoId, name, ...(isId(workItem) ? { workItem } : {}) };
    }
    default:
      return undefined;
  }
}

/** The work item id of a context a menu command received, or undefined when it is not one. */
export function menuTargetId(arg: unknown): number | undefined {
  if (typeof arg !== "object" || arg === null) return undefined;
  const o = arg as Record<string, unknown>;
  return o["adoKind"] === "workItem" && isId(o["adoId"]) ? o["adoId"] : undefined;
}

/** The pull request key of a context a menu command received, or undefined when it is not one. */
export function menuTargetKey(arg: unknown): string | undefined {
  if (typeof arg !== "object" || arg === null) return undefined;
  const o = arg as Record<string, unknown>;
  const key = o["adoKey"];
  return o["adoKind"] === "pullRequest" && typeof key === "string" && KEY.test(key)
    ? key
    : undefined;
}
