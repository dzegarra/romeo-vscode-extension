import { linkPackageMenus } from "../planner/linkMenu";
import { assignPackageMenus } from "../planner/people/assignMenu";
import { releasePackageMenus } from "../planner/releaseMenu";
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

export type SubmenuId = "workItem" | "branch" | "link" | "teamRules" | "copy";

/** The submenus of the work item and pull request menus (055), in the order of the menu. */
export const SUBMENUS: readonly { id: SubmenuId; label: string; order: number }[] = [
  { id: "workItem", label: "Work item", order: 1 },
  { id: "branch", label: "Branch", order: 2 },
  { id: "link", label: "Link", order: 3 },
  { id: "teamRules", label: "Team rules", order: 4 },
  { id: "copy", label: "Copy", order: 5 },
];

export const submenuCommandId = (id: SubmenuId): string => `romeo-azdo.menu.sub.${id}`;

export interface CatalogEntry {
  action: CatalogAction;
  command: string;
  title: string;
  /** The section of the menu (VS Code sorts them by name) and the place in it. */
  group: string;
  order: number;
  /** Offered when one of the clauses holds (each clause: all its atoms). */
  clauses: Atom[][];
  /** The place in a submenu (055): the entry's `workItem` and `pullRequest` clauses; a branch target keeps `group`/`order`. */
  submenu?: { id: SubmenuId; group: string; order: number };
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
const BASE_CATALOG: readonly CatalogEntry[] = [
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
    3,
    [item(flag("hasFill"))],
    "romeo-azdo.fillField",
  ),
  entry("addTask", "Add task…", "5_edit", 4, [item(flag("canAddTask"))]),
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

const sub = (id: SubmenuId, group: string, order: number) => ({ id, group, order });

/** Where each entry sits in a submenu (FR-002, FR-003). The others stay at the top level. */
const SUBMENU_PLACES: Partial<Record<CatalogAction, NonNullable<CatalogEntry["submenu"]>>> = {
  openWorkItemInDetails: sub("workItem", "1_open", 1),
  openWorkItemInTimeline: sub("workItem", "1_open", 2),
  openWorkItemInAzure: sub("workItem", "1_open", 3),
  createBranch: sub("branch", "1_branch", 1),
  createPullRequest: sub("branch", "1_branch", 2),
  checkout: sub("branch", "1_branch", 3),
  openWorktree: sub("branch", "1_branch", 4),
  pullLatest: sub("branch", "1_branch", 5),
  rebase: sub("branch", "1_branch", 6),
  removeWorktree: sub("branch", "2_remove", 1),
  deleteBranch: sub("branch", "2_remove", 2),
  linkToPullRequest: sub("link", "1_links", 1),
  linkToWorkItem: sub("link", "1_links", 1),
  linkBranchToTask: sub("link", "1_links", 2),
  linkBranchToWorkItem: sub("link", "1_links", 3),
  addPredecessor: sub("link", "2_dependencies", 1),
  addSuccessor: sub("link", "2_dependencies", 2),
  fixRule: sub("teamRules", "1_rules", 1),
  snoozeAlert: sub("teamRules", "1_rules", 2),
  snoozeWarning: sub("teamRules", "1_rules", 2),
  unsnoozeAlerts: sub("teamRules", "1_rules", 3),
  copyIdAndTitle: sub("copy", "1_copy", 1),
  copyId: sub("copy", "1_copy", 2),
  copyLink: sub("copy", "1_copy", 3),
  copyPullRequestLink: sub("copy", "1_copy", 3),
};

export const ACTION_CATALOG: readonly CatalogEntry[] = BASE_CATALOG.map((e) => {
  const submenu = SUBMENU_PLACES[e.action];
  return submenu ? { ...e, submenu } : e;
});

const isBranchClause = (clause: Atom[]): boolean =>
  clause.some((a) => a.key === "adoKind" && a.equals === "branch");

/** The clauses of the entry's top-level item: all of them, or with a submenu only the branch's. */
const topClauses = (e: CatalogEntry): Atom[][] =>
  e.submenu ? e.clauses.filter(isBranchClause) : e.clauses;

/** The clauses of the entry's item in its submenu. */
const submenuClauses = (e: CatalogEntry): Atom[][] =>
  e.submenu ? e.clauses.filter((c) => !isBranchClause(c)) : [];

function atomText({ key, equals, not }: Atom): string {
  if (equals !== undefined) return `${key} == '${equals}'`;
  return not ? `!${key}` : key;
}

/** The `when` of the entry in package.json: the three webviews and one of its clauses. */
export function whenClause(item: CatalogEntry): string {
  return clausesWhen(item.clauses);
}

const clausesWhen = (clauses: Atom[][]): string =>
  clauses.map((clause) => [WEBVIEW_WHEN, ...clause.map(atomText)].join(" && ")).join(" || ");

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

/** The titles of the headers shown for a target: one, by its kind and level (055/FR-008). */
export function headersFor(target: MenuTarget): string[] {
  const context = menuContext(target, {});
  return MENU_HEADERS.filter((h) =>
    h.clauses.some((clause) => clause.every((atom) => holds(context, atom))),
  ).map((h) => h.title);
}

/** One block of the All actions… list (FR-006): `groups[i]` is the group of `entries[i]`. */
export interface MenuSection {
  /** The submenu's label; none at the top level. */
  title?: string;
  entries: CatalogEntry[];
  groups: string[];
}

/**
 * The entries offered for a target as the menu lays them out: the top level, then one section per
 * submenu with an applicable entry. A branch target is flat (FR-004).
 */
export function menuSectionsFor(target: MenuTarget, flags: MenuFlags): MenuSection[] {
  const offered = entriesFor(target, flags);
  const flat = target.kind === "branch";
  const top = offered.filter((e) => flat || !e.submenu);
  const sections: MenuSection[] = [{ entries: top, groups: top.map((e) => e.group) }];
  if (!flat)
    for (const { id, label } of SUBMENUS) {
      const inside = offered
        .filter((e) => e.submenu?.id === id)
        .sort(
          (a, b) =>
            (a.submenu?.group ?? "").localeCompare(b.submenu?.group ?? "") ||
            (a.submenu?.order ?? 0) - (b.submenu?.order ?? 0),
        );
      if (inside.length > 0)
        sections.push({
          title: label,
          entries: inside,
          groups: inside.map((e) => e.submenu?.group ?? ""),
        });
    }
  return sections.filter((s) => s.entries.length > 0);
}

/** The title in a QuickPick: where the menu cannot, it names the default branch. */
export function titleOf(item: CatalogEntry, flags: MenuFlags): string {
  if (item.action === "openWorktree" && flags.hasWorktree) return "Open worktree";
  return item.action === "rebase" && flags.defaultBranch
    ? `Rebase over ${flags.defaultBranch}`
    : item.title;
}

const submenuEntries = (id: SubmenuId): CatalogEntry[] =>
  ACTION_CATALOG.filter((e) => e.submenu?.id === id && submenuClauses(e).length > 0);

/**
 * The greyed first row of a menu that names what was right-clicked (055/FR-008). A menu title is
 * static, so it names the backlog level, never the type (constitution I).
 */
export const MENU_HEADERS: readonly { command: string; title: string; clauses: Atom[][] }[] = [
  ...(
    [
      ["workItem", "Work item", ["portfolio", "requirement", "other"]],
      ["task", "Task", ["task"]],
      ["bug", "Bug", ["bug"]],
    ] as const
  ).map(([id, title, levels]) => ({
    command: `romeo-azdo.menu.header.${id}`,
    title,
    clauses: levels.map((level) => [kind("workItem"), { key: "adoLevel", equals: level }]),
  })),
  {
    command: "romeo-azdo.menu.header.pullRequest",
    title: "Pull request",
    clauses: [[kind("pullRequest")]],
  },
  { command: "romeo-azdo.menu.header.branch", title: "Branch", clauses: [[kind("branch")]] },
];

/** The clauses of a submenu's item: its entries' submenu clauses, without one that another implies. */
function submenuItemClauses(id: SubmenuId): Atom[][] {
  const key = (a: Atom): string => atomText(a);
  const all = submenuEntries(id).flatMap(submenuClauses);
  const unique = [...new Map(all.map((c) => [c.map(key).join(" && "), c])).values()];
  const implies = (wide: Atom[], narrow: Atom[]): boolean =>
    wide !== narrow && wide.every((a) => narrow.some((b) => key(a) === key(b)));
  return unique.filter((c) => !unique.some((other) => implies(other, c)));
}

/** The parts of package.json the catalogue owns. */
export function packageMenus(): {
  commands: { command: string; title: string; category: string; enablement?: string }[];
  palette: { command: string; when: string }[];
  context: (
    | { command: string; when: string; group: string }
    | { submenu: string; when: string; group: string }
  )[];
  submenus: { id: string; label: string }[];
  submenuMenus: Record<string, { command: string; when: string; group: string }[]>;
} {
  const links = linkPackageMenus();
  const assign = assignPackageMenus();
  const release = releasePackageMenus();
  return {
    commands: [
      ...ACTION_CATALOG.map(({ command, title }) => ({ command, title, category: "Romeo" })),
      ...MENU_HEADERS.map(({ command, title }) => ({
        command,
        title,
        category: "Romeo",
        enablement: "false",
      })),
      ...links.commands,
      ...assign.commands,
      ...release.commands,
    ],
    palette: [
      ...ACTION_CATALOG.filter((e) => !e.palette).map(({ command }) => ({
        command,
        when: "false",
      })),
      ...MENU_HEADERS.map(({ command }) => ({ command, when: "false" })),
      ...links.palette,
      ...assign.palette,
      ...release.palette,
    ],
    context: [
      ...MENU_HEADERS.map(({ command, clauses }) => ({
        command,
        when: clausesWhen(clauses),
        group: "0_header@1",
      })),
      ...ACTION_CATALOG.filter((e) => topClauses(e).length > 0).map((e) => ({
        command: e.command,
        when: clausesWhen(topClauses(e)),
        group: `${e.group}@${String(e.order)}`,
      })),
      ...SUBMENUS.filter(({ id }) => submenuEntries(id).length > 0).map(({ id, order }) => ({
        submenu: submenuCommandId(id),
        when: clausesWhen(submenuItemClauses(id)),
        group: `9_more@${String(order)}`,
      })),
      ...links.context,
      ...assign.context,
      ...release.context,
    ],
    submenus: SUBMENUS.map(({ id, label }) => ({ id: submenuCommandId(id), label })),
    submenuMenus: Object.fromEntries(
      SUBMENUS.map(({ id }) => [
        submenuCommandId(id),
        submenuEntries(id).map((e) => ({
          command: e.command,
          when: clausesWhen(submenuClauses(e)),
          group: `${e.submenu?.group ?? ""}@${String(e.submenu?.order ?? 0)}`,
        })),
      ]),
    ),
  };
}
