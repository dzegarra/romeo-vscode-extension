import * as vscode from "vscode";
import { DEFAULT_LOCK_MINUTES } from "../core/planner/lock";
import { cleanSharedSettings, type SharedSettings } from "../core/planner/people/settings";
import type { TimelineView } from "../core/timeline/types";
import { normalizeZoom, normalizeZoomModifier } from "../core/timeline/zoom";
import { DEFAULT_DONE_FOR_DEPENDENCIES } from "../core/links/openPredecessors";
import { photosEnabled } from "../core/avatars/settings";
import type { DateFields, PlannerSettings } from "../store/plannerStore";
import type { Overrides } from "../core/planner/colours";
import type { TeamPeopleSettings } from "../store/teamPeopleStore";
import type { StateCategory } from "../core/process/model";
import type { ConnectionSettings } from "../core/connection/resolve";
import type { CoverageThresholds } from "../core/cards/coverage";
import { normalizeConfettiMinutes } from "../core/cards/confetti";
import { DUE_SOON_HOURS } from "../core/reviews/clock";
import { DEFAULT_NAME_TEMPLATE } from "../core/branches/name";
import type { ValueMaps } from "../core/naming/fill";
import { parsePattern, type NamePattern } from "../core/naming/pattern";
import { clearWhenOf, pollMinutesOf, type PrEventsSettings } from "../store/prEventsStore";
import { refreshIntervals } from "../core/freshness/intervals";
import { normalizeDetailsSettings } from "../core/details/settings";
import type { DetailsSettings } from "../core/details/inputs";
import {
  isPrOptionKey,
  isPrOptionValue,
  normalizePrOptions,
  PR_OPTION_SETTINGS,
  type PrOptionKey,
  type PrOptions,
} from "../core/sidebar/prOptions";
import { normalizeWorkingHours, type WorkingHours } from "../core/board/timeScale";
import { normalizeStatusBarSettings, type StatusBarSettings } from "../core/statusBar/settings";
import { parseCheckoutMode, type CheckoutMode } from "../core/worktrees/worktrees";

// Reading and writing the extension's settings (section `romeo-azdo`).

export const SECTION = "romeo-azdo";

export function config(): vscode.WorkspaceConfiguration {
  return vscode.workspace.getConfiguration(SECTION);
}

export function connectionSettings(): ConnectionSettings {
  const c = config();
  return {
    organization: c.get<string>("organization") || undefined,
    project: c.get<string>("project") || undefined,
  };
}

/** Saves the chosen project in the workspace settings (001/FR-005); user settings when no folder is open. */
export async function saveConnection(org: string, project: string): Promise<void> {
  const target = vscode.workspace.workspaceFolders?.length
    ? vscode.ConfigurationTarget.Workspace
    : vscode.ConfigurationTarget.Global;
  await config().update("organization", org, target);
  await config().update("project", project, target);
}

export function affectsConnection(e: vscode.ConfigurationChangeEvent): boolean {
  return (
    e.affectsConfiguration(`${SECTION}.organization`) ||
    e.affectsConfiguration(`${SECTION}.project`)
  );
}

const followedKey = (org: string, project: string): string => `${org}/${project}`.toLowerCase();

/** The followed teams of a project (003/FR-002), or undefined for "my teams". */
export function followedTeams(org: string, project: string): string[] | undefined {
  const all = config().get<Record<string, string[]>>("teams.followed") ?? {};
  const list = all[followedKey(org, project)];
  return list && list.length > 0 ? list : undefined;
}

export async function saveFollowedTeams(
  org: string,
  project: string,
  teams: readonly string[],
): Promise<void> {
  const all = { ...config().get<Record<string, string[]>>("teams.followed") };
  all[followedKey(org, project)] = [...teams];
  await config().update("teams.followed", all, vscode.ConfigurationTarget.Global);
}

export function countDaysOff(): boolean {
  return config().get<boolean>("sprints.countDaysOff") ?? false;
}

export function affectsTeams(e: vscode.ConfigurationChangeEvent): boolean {
  return (
    e.affectsConfiguration(`${SECTION}.teams.followed`) ||
    e.affectsConfiguration(`${SECTION}.sprints.countDaysOff`)
  );
}

const CATEGORIES: readonly StateCategory[] = [
  "Proposed",
  "InProgress",
  "Resolved",
  "Completed",
  "Removed",
];

/** 005/FR-004: the categories in which a predecessor counts as done. */
export function doneForDependencies(): StateCategory[] {
  const v = config().get<string[]>("dependencies.doneCategories");
  return Array.isArray(v)
    ? CATEGORIES.filter((c) => v.includes(c))
    : [...DEFAULT_DONE_FOR_DEPENDENCIES];
}

/** `romeo-azdo.resolvedCountsAsDone`: a Resolved state counts as done (off by default). */
export function resolvedCountsAsDone(): boolean {
  return config().get<boolean>("resolvedCountsAsDone") === true;
}

export function affectsDone(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.resolvedCountsAsDone`);
}

/** 010: working days after which a review reads as overdue; 0 = never. */
export function reviewOverdueDays(): number {
  const v = config().get<number>("reviews.overdueAfterDays");
  return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 2;
}

/** 021 FR-009: working hours left or fewer that read as "due soon"; a bad value reads as the default 6. */
export function reviewDueSoonHours(): number {
  const v = config().get<number>("reviews.dueSoonHours");
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : DUE_SOON_HOURS;
}

/** 021 FR-007: the coverage thresholds (percent); empty or not 0 to 100: not set (no colour). */
export function coverageThresholds(): CoverageThresholds {
  const read = (key: string): number | undefined => {
    const v = config().get<number | null>(`coverage.${key}`);
    return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100 ? v : undefined;
  };
  const minimum = read("minimum");
  const target = read("target");
  const excellent = read("excellent");
  return {
    ...(minimum !== undefined ? { minimum } : {}),
    ...(target !== undefined ? { target } : {}),
    ...(excellent !== undefined ? { excellent } : {}),
  };
}

/** 018 FR-012: the reference name of the field shown as the priority on a card; empty: off. */
export function cardsPriorityField(): string {
  const v = config().get<string>("cards.priorityField");
  return typeof v === "string" ? v.trim() : "";
}

/** 018 FR-012: working days without a change after which an in-progress card shows the asleep badge; 0 = off. */
export function cardsAsleepAfterDays(): number {
  return normalizeAsleepDays(config().get("cards.asleepAfterDays"));
}

/** `cards.ungrouped` (default on): the Work tab lists every card in one list, with no sprint cards. */
export function cardsUngrouped(): boolean {
  return config().get<unknown>("cards.ungrouped") !== false;
}

/** 022 FR-017: minutes a card of a merged PR or finished item keeps its confetti; 0 = off. */
export function cardsConfettiMinutes(): number {
  return normalizeConfettiMinutes(config().get("cards.confettiMinutes"));
}

/** 018 FR-006: the raw `teams.colors` value; core validates it (`parseTeamColors`). */
export function teamColors(): unknown {
  return config().get<unknown>("teams.colors");
}

/** 020: the four settings of the PRs tab's boxes. */
export function prOptions(): PrOptions {
  const c = config();
  return normalizePrOptions(
    Object.fromEntries(
      (Object.keys(PR_OPTION_SETTINGS) as PrOptionKey[]).map((k) => [
        k,
        c.get<unknown>(PR_OPTION_SETTINGS[k]),
      ]),
    ),
  );
}

/** 020: writes one of the four PRs-tab settings (user settings); any other key or value is refused (false). */
export async function writePrOption(key: unknown, value: unknown): Promise<boolean> {
  if (!isPrOptionKey(key) || !isPrOptionValue(key, value)) return false;
  await config().update(PR_OPTION_SETTINGS[key], value, vscode.ConfigurationTarget.Global);
  return true;
}

export function affectsSidebar(e: vscode.ConfigurationChangeEvent): boolean {
  return (
    Object.values(PR_OPTION_SETTINGS).some((s) => e.affectsConfiguration(`${SECTION}.${s}`)) ||
    e.affectsConfiguration(`${SECTION}.reviews.overdueAfterDays`) ||
    e.affectsConfiguration(`${SECTION}.reviews.dueSoonHours`) ||
    e.affectsConfiguration(`${SECTION}.coverage.minimum`) ||
    e.affectsConfiguration(`${SECTION}.coverage.target`) ||
    e.affectsConfiguration(`${SECTION}.coverage.excellent`) ||
    e.affectsConfiguration(`${SECTION}.cards.asleepAfterDays`) ||
    e.affectsConfiguration(`${SECTION}.cards.priorityField`) ||
    e.affectsConfiguration(`${SECTION}.cards.confettiMinutes`) ||
    e.affectsConfiguration(`${SECTION}.cards.ungrouped`) ||
    e.affectsConfiguration(`${SECTION}.teams.colors`) ||
    e.affectsConfiguration(`${SECTION}.workingOn`)
  );
}

/** 019 FR-005..007: how "working on" is found and shown; a value that is not a boolean reads as its default (ignoreFilters false, the others true). */
export function workingOnSettings(): {
  ignoreFilters: boolean;
  showWorktrees: boolean;
  includeLinked: boolean;
} {
  const flag = (key: string) => config().get<unknown>(`workingOn.${key}`) !== false;
  return {
    ignoreFilters: config().get<unknown>("workingOn.ignoreFilters") === true,
    showWorktrees: flag("showWorktrees"),
    includeLinked: flag("includeLinked"),
  };
}

/** 014 T054: the raw `states.colors` value of this window; core validates it (`parseStateColors`). */
export function stateColors(): unknown {
  return config().get<unknown>("states.colors");
}

export function affectsStateColors(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.states.colors`);
}

/** 039: the raw `states.categories` value of this window; core validates it (`parseStateCategories`). */
export function stateCategories(): unknown {
  return config().get<unknown>("states.categories");
}

export function affectsStateCategories(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.states.categories`);
}

/** 006 T012: the fast and slow refresh intervals, checked by `refreshIntervals`. */
export function refreshSettings(): { fastMs: number; slowMs: number } {
  const c = config();
  return refreshIntervals(c.get("refresh.intervalSeconds"), c.get("refresh.slowIntervalMinutes"));
}

/** 052 FR-002, FR-013: when the card notes clear and the poll's interval (0: off). */
export function prEventsSettings(): PrEventsSettings {
  const c = config();
  return {
    clearWhen: clearWhenOf(c.get("pullRequests.events.clearWhen")),
    pollMinutes: pollMinutesOf(c.get("pullRequests.events.pollMinutes")),
  };
}

/** 052 FR-009: the route of each kind of change; the routing reads it kind by kind. */
export function prAlertsSettings(): Record<string, unknown> {
  const v = config().get<unknown>("pullRequests.alerts");
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

export function affectsPrEvents(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.pullRequests.events`);
}

export function affectsRefresh(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.refresh`);
}

/** The settings of a repository's folder (resource scope), the workspace's when there is none. */
function resourceConfig(resource?: vscode.Uri): vscode.WorkspaceConfiguration {
  return vscode.workspace.getConfiguration(SECTION, resource);
}

/** 007 FR-004: the template of a proposed branch name (resource scope since 025 FR-014). */
export function branchNameTemplate(resource?: vscode.Uri): string {
  const v = resourceConfig(resource).get<string>("branches.nameTemplate");
  return typeof v === "string" && v.trim() !== "" ? v : DEFAULT_NAME_TEMPLATE;
}

/** 025 FR-014: the title template of a new pull request; empty keeps 008's default title. */
export function pullRequestTitleTemplate(resource?: vscode.Uri): string {
  const v = resourceConfig(resource).get<string>("pullRequests.titleTemplate");
  return typeof v === "string" ? v.trim() : "";
}

/** 025 FR-016: item type name -> branch word (empty: every type keeps its own name). */
export function branchTypeNames(resource?: vscode.Uri): Record<string, string> {
  const v = resourceConfig(resource).get<unknown>("branches.typeNames");
  const out: Record<string, string> = {};
  if (typeof v === "object" && v !== null && !Array.isArray(v)) {
    for (const [k, w] of Object.entries(v)) if (typeof w === "string") out[k] = w;
  }
  return out;
}

/** 025 FR-015: placeholder name -> values (a malformed entry is left out). */
export function namingLists(resource?: vscode.Uri): Record<string, string[]> {
  const v = resourceConfig(resource).get<unknown>("naming.lists");
  const out: Record<string, string[]> = {};
  if (typeof v === "object" && v !== null && !Array.isArray(v)) {
    for (const [k, list] of Object.entries(v)) {
      if (Array.isArray(list)) out[k] = list.filter((x): x is string => typeof x === "string");
    }
  }
  return out;
}

/** 025 FR-015: adds a value to `naming.lists[name]` in the workspace settings (Global with no folder). */
export async function addNamingListValue(name: string, value: string): Promise<void> {
  const c = config();
  const target =
    (vscode.workspace.workspaceFolders?.length ?? 0) > 0
      ? vscode.ConfigurationTarget.Workspace
      : vscode.ConfigurationTarget.Global;
  const own = c.inspect<Record<string, string[]>>("naming.lists");
  const base =
    (target === vscode.ConfigurationTarget.Workspace ? own?.workspaceValue : own?.globalValue) ??
    {};
  const list = base[name] ?? namingLists()[name] ?? [];
  if (list.includes(value)) return;
  await c.update("naming.lists", { ...base, [name]: [...list, value] }, target);
}

/** 025 FR-016: `{ <name>: { from, values } }` (a malformed entry is left out). */
export function namingValueMaps(resource?: vscode.Uri): Record<string, ValueMaps[string]> {
  const v = resourceConfig(resource).get<unknown>("naming.valueMaps");
  const out: Record<string, ValueMaps[string]> = {};
  if (typeof v !== "object" || v === null || Array.isArray(v)) return out;
  for (const [k, m] of Object.entries(v)) {
    if (typeof m !== "object" || m === null) continue;
    const { from, values } = m as { from?: unknown; values?: unknown };
    if (typeof from !== "string" || typeof values !== "object" || values === null) continue;
    const map: Record<string, string> = {};
    for (const [a, b] of Object.entries(values)) if (typeof b === "string") map[a] = b;
    out[k] = { from, values: map };
  }
  return out;
}

/** 025 FR-017: the live check of a new branch name; the caller logs `invalid` once. */
export function branchNamePattern(resource?: vscode.Uri): NamePattern {
  return parsePattern(resourceConfig(resource).get<unknown>("rules.branches.namePattern"));
}

/** 025 FR-017 (with FR-006): the live check of a new pull request title. */
export function pullRequestTitlePattern(resource?: vscode.Uri): NamePattern {
  return parsePattern(resourceConfig(resource).get<unknown>("rules.pullRequests.titlePattern"));
}

/** 017 FR-009: a branch linked to a task is linked to the task's parent too (off unless the setting says so). */
export function alsoLinkBranchToParent(): boolean {
  return config().get<boolean>("branches.alsoLinkToParent") === true;
}

/** 008 FR-004: a new pull request starts as a draft unless the setting says otherwise. */
/** 025 FR-016: the new PR's description lists the branch's commits (off by default). */
export function describeCommits(resource?: vscode.Uri): boolean {
  return resourceConfig(resource).get<boolean>("pullRequests.describeCommits") === true;
}

export function createAsDraft(): boolean {
  return config().get<boolean>("pullRequests.createAsDraft") !== false;
}

/** 011: the status bar item's settings, invalid values replaced by the defaults. */
export function statusBarSettings(): StatusBarSettings {
  const c = config();
  return normalizeStatusBarSettings({
    enabled: c.get("statusBar.enabled"),
    label: c.get("statusBar.label"),
    maxItems: c.get("statusBar.maxItems"),
  });
}

export function affectsStatusBar(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.statusBar`);
}

/** 012: the details panel's settings, invalid values replaced by the defaults. */
export function detailsSettings(): DetailsSettings {
  const c = config();
  return normalizeDetailsSettings({
    designLinkHosts: c.get("details.designLinkHosts"),
    beforeCompletionFields: c.get("details.beforeCompletion.fields"),
    beforeCompletionTags: c.get("details.beforeCompletion.tags"),
    confirmStateMove: c.get("details.confirmStateMove"),
  });
}

export function affectsDetails(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.details`);
}

/** `romeo-azdo.timeline.asleepAfterDays`: an integer 0..60, else 0 (off). */
function normalizeAsleepDays(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(60, Math.max(0, Math.round(v))) : 0;
}

/** The working hours of the boards' today line (`romeo-azdo.workingHours`). */
export function workingHours(): WorkingHours {
  return normalizeWorkingHours(config().get("workingHours"));
}

export function affectsWorkingHours(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.workingHours`);
}

/** 014: the sprint timeline's settings the host reads (the page sets the others). */
export function timelineSettings(): TimelineView {
  const c = config();
  return {
    zoom: normalizeZoom(c.get("timeline.zoom")),
    density: c.get("timeline.density") === "compact" ? "compact" : "normal",
    groupCompleted: c.get<boolean>("timeline.groupCompleted") !== false,
    eventsAlwaysVisible: c.get<boolean>("timeline.eventsAlwaysVisible") === true,
    showWeekends: c.get<boolean>("timeline.showWeekends") === true,
    completionColour: c.get("timeline.completionColour") === "process" ? "process" : "success",
    zoomModifier: normalizeZoomModifier(c.get("timeline.zoomModifier")),
    asleepAfterDays: normalizeAsleepDays(c.get("timeline.asleepAfterDays")),
    mergeSprints: c.get<boolean>("timeline.mergeSprints") !== false,
    showReviews: c.get<boolean>("timeline.showReviews") !== false,
    workingHours: workingHours(),
  };
}

export function affectsTimeline(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.timeline`);
}

/** 033/FR-001: the reference names of the start and target date fields; empty or other values are left out. */
export function plannerDateFields(raw: Record<string, unknown> | undefined): DateFields {
  const name = (v: unknown): string | undefined =>
    typeof v === "string" && v.trim() ? v.trim() : undefined;
  const start = name(raw?.start);
  const target = name(raw?.target);
  return { ...(start ? { start } : {}), ...(target ? { target } : {}) };
}

/** 032: the Release planner's settings, read on every load. */
export function plannerSettings(): PlannerSettings {
  const c = config();
  const colours = c.get<Record<string, unknown>>("planner.epicColours") ?? {};
  return {
    teams: (c.get<unknown[]>("planner.teams") ?? []).filter(
      (t): t is string => typeof t === "string",
    ),
    release: c.get<string>("planner.release") ?? "",
    epicColours: Object.fromEntries(
      Object.entries(colours).filter(([, v]) => typeof v === "string"),
    ) as Overrides,
    hideTitlePrefixes: c.get<boolean>("planner.hideTitlePrefixes") !== false,
    refreshOnReturn: c.get<boolean>("planner.refreshOnReturn") !== false,
    filterArrows: c.get<unknown>("planner.filterArrows") === "full" ? "full" : "resting",
    dateFields: plannerDateFields(c.get<Record<string, unknown>>("planner.dateFields")),
  };
}

/** The raw `romeo-azdo.planner.workEndsBy` (043/FR-010); `core/planner/workEndsBy.ts` reads it. */
export const plannerWorkEndsBy = (): unknown => config().get<unknown>("planner.workEndsBy");

/** The raw `romeo-azdo.planner.capacity` (035/FR-005); the store cleans it. */
export const plannerCapacitySetting = (): unknown => config().get<unknown>("planner.capacity");

/** 045/FR-022: `total` (default) or `perActivity`; anything else is `total`. */
export const plannerActivityCapacity = (): "total" | "perActivity" =>
  config().get<unknown>("planner.activityCapacity") === "perActivity" ? "perActivity" : "total";

/** 045/FR-021: the daily target and the repeat modifier of the Members capacity view. */
export const plannerSharedSettings = (): SharedSettings =>
  cleanSharedSettings(config().get<unknown>("planner.repeatModifier"));

export const plannerLockMinutes = (): number => {
  const n = config().get<number>("planner.lockAfterMinutes");
  return typeof n === "number" && n >= 1 && n <= 240 ? n : DEFAULT_LOCK_MINUTES;
};

export function affectsPlanner(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.planner`);
}

/** The two settings of the whole-team views (015 FR-002), user level. */
export function teamPeopleSettings(): TeamPeopleSettings {
  return {
    read: () => ({
      people: config().get<unknown>("team.people"),
      teams: config().get<unknown>("team.teams"),
    }),
    write: async (change) => {
      if (change.people)
        await config().update("team.people", change.people, vscode.ConfigurationTarget.Global);
      if (change.teams)
        await config().update("team.teams", change.teams, vscode.ConfigurationTarget.Global);
    },
  };
}

export function affectsTeamPeople(e: vscode.ConfigurationChangeEvent): boolean {
  return (
    e.affectsConfiguration(`${SECTION}.team.people`) ||
    e.affectsConfiguration(`${SECTION}.team.teams`)
  );
}

/** `romeo-azdo.avatars.showPhotos` (016 US2): a value that is not a boolean counts as true. */
export function showAvatarPhotos(): boolean {
  return photosEnabled(config().get<unknown>("avatars.showPhotos"));
}

export function affectsAvatars(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.avatars.showPhotos`);
}

/** 026 FR-001: `checkout.mode`; anything else reads as "ask". */
export function checkoutMode(): CheckoutMode {
  return parseCheckoutMode(config().get<unknown>("checkout.mode"));
}

/** 026 FR-003, FR-004: the worktree settings, each read defensively (a wrong type reads as its default). */
export interface WorktreeSettings {
  idleDays: number;
  notifyWhenStale: boolean;
  showInStatusBar: boolean;
  copyFiles: string[];
  setupCommand: string;
}

export function worktreeSettings(): WorktreeSettings {
  const c = config();
  const days = c.get<unknown>("worktrees.idleDays");
  const copyFiles = c.get<unknown>("worktrees.copyFiles");
  const command = c.get<unknown>("worktrees.setupCommand");
  return {
    idleDays:
      typeof days === "number" && Number.isFinite(days) && days >= 0 ? Math.floor(days) : 14,
    notifyWhenStale: c.get<unknown>("worktrees.notifyWhenStale") !== false,
    showInStatusBar: c.get<unknown>("worktrees.showInStatusBar") !== false,
    copyFiles: Array.isArray(copyFiles)
      ? copyFiles.filter((g): g is string => typeof g === "string" && g.trim() !== "")
      : [],
    setupCommand: typeof command === "string" ? command.trim() : "",
  };
}

export function affectsWorktrees(e: vscode.ConfigurationChangeEvent): boolean {
  return (
    e.affectsConfiguration(`${SECTION}.worktrees`) ||
    e.affectsConfiguration(`${SECTION}.checkout.mode`)
  );
}

/** Command ids of 026's non-menu commands (the menu ones are in the catalogue of core/menu). */
export const WORKTREE_COMMANDS = {
  remove: "romeo-azdo.worktrees.remove",
  removeMany: "romeo-azdo.worktrees.removeMany",
  cleanUp: "romeo-azdo.worktrees.cleanUp",
  refresh: "romeo-azdo.worktrees.refresh",
  open: "romeo-azdo.worktrees.open",
  removeAt: "romeo-azdo.worktrees.removeAt",
  openOwner: "romeo-azdo.worktrees.openOwner",
} as const;

/** 024 FR-001, FR-014, FR-016: the branch settings of one workspace folder (`resource` scope). */
export interface BranchWatchSettings {
  baseBranch: string;
  watchedBranches: string[];
  showBranchStatus: boolean;
}

export function branchWatchSettings(folder?: vscode.WorkspaceFolder): BranchWatchSettings {
  const c = vscode.workspace.getConfiguration(SECTION, folder?.uri);
  const base = c.get<unknown>("ci.baseBranch");
  const watched = c.get<unknown>("ci.watchedBranches");
  return {
    baseBranch: typeof base === "string" ? base.trim() : "",
    watchedBranches: Array.isArray(watched)
      ? watched
          .filter((b): b is string => typeof b === "string" && b.trim() !== "")
          .map((b) => b.trim())
      : [],
    showBranchStatus: c.get<unknown>("ci.showBranchStatus") !== false,
  };
}

/** 024 FR-002: the CI settings that are not per folder, each read defensively. */
export interface CiSettings {
  baseBranchAlert: boolean;
  baseBranchIgnoredPipelines: string[];
  baseBranchAlarmSound: boolean;
  showInStatusBar: boolean;
  notifyOnFinish: boolean;
  pollIntervalSeconds: number;
  idlePollIntervalSeconds: number;
  branchRunsHours: number;
}

export function ciSettings(): CiSettings {
  const c = config();
  const num = (key: string, def: number, min: number): number => {
    const v = c.get<unknown>(key);
    return typeof v === "number" && Number.isFinite(v) && v >= min ? Math.floor(v) : def;
  };
  const ignored = c.get<unknown>("ci.baseBranchIgnoredPipelines");
  return {
    baseBranchAlert: c.get<unknown>("ci.baseBranchAlert") !== false,
    baseBranchIgnoredPipelines: Array.isArray(ignored)
      ? ignored.filter((n): n is string => typeof n === "string" && n.trim() !== "")
      : [],
    baseBranchAlarmSound: c.get<unknown>("ci.baseBranchAlarmSound") !== false,
    showInStatusBar: c.get<unknown>("ci.showInStatusBar") !== false,
    notifyOnFinish: c.get<unknown>("ci.notifyOnFinish") !== false,
    pollIntervalSeconds: num("ci.pollIntervalSeconds", 15, 5),
    idlePollIntervalSeconds: num("ci.idlePollIntervalSeconds", 60, 0),
    branchRunsHours: num("ci.branchRunsHours", 24, 0),
  };
}

export function affectsCi(e: vscode.ConfigurationChangeEvent): boolean {
  return e.affectsConfiguration(`${SECTION}.ci`);
}
