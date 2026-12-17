import { linkPackageMenus } from "../planner/linkMenu";
import { assignPackageMenus } from "../planner/people/assignMenu";
import { flagKey, menuContext, type MenuFlag, type MenuFlags, type MenuTarget } from "./target";

// Every action of the right-click menu, once (017 FR-002). The `webview/context` menus, the
// commands and their hiding from the palette in package.json are generated from this list
// (`catalog.test.ts` fails when they differ; `UPDATE_MENUS=1 npx vitest run
// src/core/menu/catalog.test.ts` rewrites them), and the Details "All actions…" QuickPick shows
// the same entries (`entriesFor`). Titles, groups and order are the approved board's. Pure.

/** One test of a `when` clause: a key that is true (or false: `not`), or equals a value. */
interface Atom {
  key: string;
  equals?: string;
  not?: true;
}

export type CatalogAction =
  | "openInDetails"
  | "openInTimeline"
  | "openInAzure"
  | "openWorkItemInDetails"
  | "openWorkItemInTimeline"
  | "openWorkItemInAzure"
  | "copyIdAndTitle"
  | "copyId"
  | "copyLink"
  | "copyPullRequestLink"
  | "openPullRequest"
  | "openRun"
  | "dismissPrEvents"
  | "showCiFailure"
  | "publishPullRequest"
  | "completePullRequest"
  | "autoCompletePullRequest"
  | "cancelAutoComplete"
  | "restartPullRequestMerge"
  | "retargetPullRequest"
  | "reviewPullRequest"
  | "votePullRequest"
  | "changeState"
  | "assignTo"
  | "addTask"
  | "fixRule"
  | "snoozeAlert"
  | "snoozeWarning"
  | "unsnoozeAlerts"
  | "fillField"
  | "createBranch"
  | "createPullRequest"
  | "checkout"
  | "openWorktree"
  | "pullLatest"
  | "rebase"
  | "linkToPullRequest"
  | "linkToWorkItem"
  | "linkBranchToTask"
  | "linkBranchToWorkItem"
  | "addPredecessor"
  | "addSuccessor"
  | "removeWorktree"
  | "deleteBranch"
  | "hideBranchStatus";

export interface CatalogEntry {
  action: CatalogAction;
  command: string;
  title: string;
  /** The section of the menu (VS Code sorts them by name) and the place in it. */
  group: string;
  order: number;
  /** Offered when one of the clauses holds (each clause: all its atoms). */
  clauses: Atom[][];
  /** Shown in the command palette too (a command from before the menu that works from there). */
  palette?: true;
}

/** The webviews that draw targets: the sidebar, the Details panel and the sprint timeline. */
export const MENU_WEBVIEWS = [
  "romeo-azdo.myWork",
  "romeo-azdo.details",
  "romeo-azdo.timeline",
] as const;

const WEBVIEW_WHEN = `webviewId =~ /^(${MENU_WEBVIEWS.map((v) => v.replaceAll(".", "\\.")).join("|")})$/`;

/** `branchArea` (024 FR-016) is a context of the sidebar's branch areas, not a target: no entry of the Details QuickPick. */
const kind = (value: MenuTarget["kind"] | "branchArea"): Atom => ({
  key: "adoKind",
  equals: value,
});
const flag = (name: MenuFlag): Atom => ({ key: flagKey(name) });
const notFlag = (name: MenuFlag): Atom => ({ key: flagKey(name), not: true });
const hasWorkItem: Atom = { key: "adoHasWorkItem" };

// A work item of the open project; another project's gets Open and Copy only.
const item = (...atoms: Atom[]): Atom[] => [kind("workItem"), flag("sameProject"), ...atoms];
const anyItem: Atom[] = [kind("workItem")];
const pr = (...atoms: Atom[]): Atom[] => [kind("pullRequest"), ...atoms];
/** Any target; a work item only of the open project. */
const anyTarget = (...atoms: Atom[]): Atom[][] => [
  item(...atoms),
  pr(...atoms),
  [kind("branch"), ...atoms],
];
const myOpenPr = [flag("prOpen"), flag("prMine")];

function entry(
  action: CatalogAction,
  title: string,
  group: string,
  order: number,
  clauses: Atom[][],
  command = `romeo-azdo.menu.${action}`,
  palette?: true,
): CatalogEntry {
  return { action, command, title, group, order, clauses, ...(palette ? { palette } : {}) };
}

// Commands from before the menu keep their ids and, where they work without a menu, their place
// in the palette (`palette`).
export const ACTION_CATALOG: readonly CatalogEntry[] = [
  entry(
    "openPullRequest",
    "Open PR in Azure DevOps",
    "1_pr",
    1,
    [pr()],
    "romeo-azdo.openPullRequest",
  ),
  entry("openRun", "Open last CI run", "1_pr", 2, [pr(flag("hasRun"))]),
  entry(
    "dismissPrEvents",
    "Dismiss events",
    "1_pr",
    4,
    [pr(flag("hasEvents"))],
    "romeo-azdo.pullRequests.dismissEvents",
  ),
  entry(
    "showCiFailure",
    "Why did the CI fail?",
    "1_pr",
    3,
    [pr(flag("prOpen"), flag("prCiFailed"))],
    "romeo-azdo.showCiFailure",
    true,
  ),
  entry(
    "publishPullRequest",
    "Publish pull request…",
    "2_pr",
    1,
    [pr(...myOpenPr, flag("prDraft"))],
    "romeo-azdo.publishPullRequest",
    true,
  ),
  entry(
    "completePullRequest",
    "Complete pull request…",
    "2_pr",
    2,
    [pr(...myOpenPr, notFlag("prDraft"), flag("prReady"), notFlag("prAuto"))],
    "romeo-azdo.completePullRequest",
    true,
  ),
  entry(
    "autoCompletePullRequest",
    "Complete pull request when policies pass…",
    "2_pr",
    3,
    [pr(...myOpenPr, notFlag("prDraft"), notFlag("prReady"), notFlag("prAuto"))],
    "romeo-azdo.autoCompletePullRequest",
    true,
  ),
  entry(
    "cancelAutoComplete",
    "Cancel auto-complete…",
    "2_pr",
    4,
    [pr(...myOpenPr, flag("prAuto"))],
    "romeo-azdo.cancelAutoComplete",
    true,
  ),
  entry(
    "restartPullRequestMerge",
    "Restart merge…",
    "2_pr",
    7,
    [pr(...myOpenPr, flag("canRestartMerge"))],
    "romeo-azdo.restartPullRequestMerge",
    true,
  ),
  entry(
    "retargetPullRequest",
    "Retarget pull request…",
    "2_pr",
    8,
    [pr(...myOpenPr, flag("canRetarget"))],
    "romeo-azdo.retargetPullRequest",
    true,
  ),
  entry(
    "reviewPullRequest",
    "Review pull request…",
    "2_pr",
    5,
    [pr(flag("prReview"))],
    "romeo-azdo.reviewPullRequest",
    true,
  ),
  entry(
    "votePullRequest",
    "Vote on pull request…",
    "2_pr",
    6,
    [pr(flag("prReview"))],
    "romeo-azdo.votePullRequest",
    true,
  ),
  entry(
    "openInDetails",
    "Open in Details panel",
    "3_open",
    1,
    [anyItem],
    "romeo-azdo.details.openCard",
  ),
  entry("openInTimeline", "Open in Sprint timeline", "3_open", 2, [item(flag("onTimeline"))]),
  entry("openInAzure", "Open in Azure DevOps", "3_open", 3, [anyItem]),
  entry("openWorkItemInDetails", "Open work item in Details panel", "3_open", 4, [pr(hasWorkItem)]),
  entry("openWorkItemInTimeline", "Open work item in Sprint timeline", "3_open", 5, [
    pr(hasWorkItem, flag("onTimeline")),
  ]),
  entry("openWorkItemInAzure", "Open work item in Azure DevOps", "3_open", 6, [pr(hasWorkItem)]),
  entry("copyIdAndTitle", "Copy ID and title", "4_copy", 1, [anyItem, pr()]),
  entry("copyId", "Copy ID", "4_copy", 2, [anyItem], "romeo-azdo.copyId"),
  entry("copyLink", "Copy link", "4_copy", 3, [anyItem], "romeo-azdo.copyLink"),
  entry("copyPullRequestLink", "Copy link", "4_copy", 3, [pr()], "romeo-azdo.copyPullRequestLink"),
  entry("changeState", "Change state…", "5_edit", 1, [item(flag("hasStateList"))]),
  entry("assignTo", "Assign to…", "5_edit", 2, [item()]),
  entry(
    "fixRule",
    "Fix a broken team rule…",
    "5_edit",
    3,
    [item(flag("hasFix"))],
    "romeo-azdo.fixTeamRule",
  ),
  entry(
    "snoozeAlert",
    "Snooze a team rule alert…",
    "5_edit",
    4,
    [item(flag("canSnooze"))],
    "romeo-azdo.snoozeAlert",
  ),
  // The title of a menu entry is static: a PR's warnings get their own command (054/FR-006).
  entry(
    "snoozeWarning",
    "Snooze a team rule warning…",
    "5_edit",
    4,
    [pr(flag("canSnooze"))],
    "romeo-azdo.snoozeWarning",
  ),
  entry(
    "unsnoozeAlerts",
    "Unsnooze team rule alerts",
    "5_edit",
    5,
    [item(flag("hasSnoozed")), pr(flag("hasSnoozed"))],
    "romeo-azdo.unsnoozeAlerts",
  ),
  entry(
    "fillField",
    "Fill field value…",
    "5_edit",
    6,
    [item(flag("hasFill"))],
    "romeo-azdo.fillField",
  ),
  entry("addTask", "Add task…", "6_create", 1, [item(flag("canAddTask"))]),
  entry(
    "createBranch",
    "Create branch for work item…",
    "6_create",
    2,
    [item(flag("canCreateBranch"))],
    "romeo-azdo.createBranch",
    true,
  ),
  entry("createPullRequest", "Create pull request", "6_create", 3, [
    item(flag("canCreatePullRequest")),
    [kind("branch"), flag("canCreatePullRequest")],
  ]),
  entry("checkout", "Checkout branch", "7_branch", 1, anyTarget(flag("canCheckout"))),
  // 026: the title says "Open worktree" when the branch has one (`titleOf`).
  entry(
    "openWorktree",
    "Open in worktree",
    "7_branch",
    2,
    anyTarget(flag("canOpenWorktree")),
    "romeo-azdo.menu.openWorktree",
  ),
  entry("pullLatest", "Pull latest changes", "7_branch", 3, anyTarget(flag("isCurrent"))),
  // The title of a menu entry is static: the QuickPick names the branch (`titleOf`).
  entry("rebase", "Rebase over the default branch", "7_branch", 4, anyTarget(flag("canRebase"))),
  entry("linkToPullRequest", "Link to a PR…", "8_link", 1, [item()]),
  entry("linkToWorkItem", "Link to a work item…", "8_link", 2, [pr()]),
  entry(
    "linkBranchToTask",
    "Link branch to a task…",
    "8_link",
    3,
    anyTarget(flag("canLinkBranch")),
  ),
  entry(
    "linkBranchToWorkItem",
    "Link branch to a work item…",
    "8_link",
    4,
    anyTarget(flag("canLinkBranch")),
  ),
  entry("addPredecessor", "Add a predecessor by ID…", "8_link", 5, [
    item(flag("canHaveDependencies")),
  ]),
  entry("addSuccessor", "Add a successor by ID…", "8_link", 6, [item(flag("canHaveDependencies"))]),
  // The command is the one of the Worktrees view and the notification: it also takes a folder.
  entry(
    "removeWorktree",
    "Remove worktree",
    "9_remove",
    1,
    anyTarget(flag("canRemoveWorktree")),
    "romeo-azdo.worktrees.remove",
  ),
  entry("deleteBranch", "Delete branch…", "9_remove", 2, anyTarget(flag("canDeleteBranch"))),
  // 024 FR-016: the area's own menu; the command is the one of src/commands/ci.ts.
  entry(
    "hideBranchStatus",
    "Hide branch status",
    "1_branchArea",
    1,
    [[kind("branchArea")]],
    "romeo-azdo.hideBranchStatus",
    true,
  ),
];

function atomText({ key, equals, not }: Atom): string {
  if (equals !== undefined) return `${key} == '${equals}'`;
  return not ? `!${key}` : key;
}

/** The `when` of the entry in package.json: the three webviews and one of its clauses. */
export function whenClause(item: CatalogEntry): string {
  return item.clauses
    .map((clause) => [WEBVIEW_WHEN, ...clause.map(atomText)].join(" && "))
    .join(" || ");
}

function holds(context: Record<string, unknown>, { key, equals, not }: Atom): boolean {
  if (equals !== undefined) return context[key] === equals;
  return not ? context[key] !== true : context[key] === true;
}

const inMenuOrder = (a: CatalogEntry, b: CatalogEntry): number =>
  a.group.localeCompare(b.group) || a.order - b.order;

/** The entries offered for a target and what is known of it, in the order of the menu. */
export function entriesFor(target: MenuTarget, flags: MenuFlags): CatalogEntry[] {
  const context = menuContext(target, flags);
  return ACTION_CATALOG.filter((e) =>
    e.clauses.some((clause) => clause.every((atom) => holds(context, atom))),
  ).sort(inMenuOrder);
}

/** The title in a QuickPick: where the menu cannot, it names the default branch. */
export function titleOf(item: CatalogEntry, flags: MenuFlags): string {
  if (item.action === "openWorktree" && flags.hasWorktree) return "Open worktree";
  return item.action === "rebase" && flags.defaultBranch
    ? `Rebase over ${flags.defaultBranch}`
    : item.title;
}

/** The parts of package.json the catalogue owns. */
export function packageMenus(): {
  commands: { command: string; title: string; category: string }[];
  palette: { command: string; when: string }[];
  context: { command: string; when: string; group: string }[];
} {
  const links = linkPackageMenus();
  const assign = assignPackageMenus();
  return {
    commands: [
      ...ACTION_CATALOG.map(({ command, title }) => ({ command, title, category: "Romeo" })),
      ...links.commands,
      ...assign.commands,
    ],
    palette: [
      ...ACTION_CATALOG.filter((e) => !e.palette).map(({ command }) => ({
        command,
        when: "false",
      })),
      ...links.palette,
      ...assign.palette,
    ],
    context: [
      ...ACTION_CATALOG.map((e) => ({
        command: e.command,
        when: whenClause(e),
        group: `${e.group}@${String(e.order)}`,
      })),
      ...links.context,
      ...assign.context,
    ],
  };
}
