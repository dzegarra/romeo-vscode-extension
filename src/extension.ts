import { readCapacitySettings } from "./core/planner/people/settings";
import { defaultHoursPerDay } from "./core/planner/people/unitConversion";
import { downloadCalendar } from "./calendar/download";
import {
  CALENDAR_CONNECTED,
  CONNECT_CALENDAR,
  registerCalendarCommands,
} from "./commands/calendar";
import { CALENDAR_SECRET, CalendarStore } from "./store/calendarStore";
import { buildTeamPalette, parseTeamColors, type TeamPalette } from "./core/cards/teamColors";
import * as vscode from "vscode";
import * as path from "node:path";
import { randomBytes } from "node:crypto";
import { Auth } from "./azdo/auth";
import { Gateway } from "./azdo/gateway";
import { ConnectionStore } from "./store/connectionStore";
import { writeHeld as writeHeldItem } from "./store/data/menuWrite";
import { landItem, readerFor, writerFor } from "./store/data/readers";
import { setDefaultCacheHit } from "./store/data/queryCache";
import { startWriteShare } from "./store/data/writeShare";
import { workItemKey } from "./store/data/collections";
import { BranchRunsStore } from "./store/branchRunsStore";
import {
  branchBuilds,
  buildsByIds,
  manualBuilds,
  pushBuilds,
  succeededPrBuilds,
  type CiBuild,
} from "./azdo/endpoints/builds";
import { ActiveRunsLoader } from "./core/ci/activeRuns";
import { PrRunsStore } from "./store/prRunsStore";
import { BranchRunExtras } from "./store/branchRunExtras";
import { RunDetailsReader } from "./store/runDetails";
import { CoverageRecordsStore } from "./vscode/coverageRecordsStore";
import { CiStatusBar } from "./vscode/ciStatusBar";
import { RunNotifications } from "./vscode/runNotifications";
import { BranchLanes } from "./views/branchLanes";
import type { FollowedPullRequest } from "./core/ci/runsPolling";
import { branchCommits } from "./azdo/endpoints/git";
import { registerCiCommands } from "./commands/ci";
import { ActivityBadge } from "./vscode/activityBadge";
import { PrNotifier, prActions, TASK_CATEGORY } from "./vscode/prNotifier";
import { PrStatusBar } from "./vscode/prStatusBar";
import { digestItems, pollAlerts } from "./core/pullRequests/alerts";
import { stateInfo } from "./core/process/stateCategory";
import { BranchAlert } from "./vscode/branchAlert";
import { BranchWatch } from "./vscode/branchWatch";
import { affectsCi, ciSettings } from "./vscode/settings";
import { ProcessStore } from "./store/processStore";
import { TeamStore, type LoadedTeam } from "./store/teamStore";
import type { Team } from "./core/sprints/model";
import type { TeamBacklogModel } from "./core/process/model";
import { registerTeamCommands } from "./commands/teams";
import { registerConvertCapacityCommand } from "./commands/convertCapacity";
import { CapacityUnitConverter } from "./store/capacityUnitConvert";
import { registerConnectionCommands } from "./commands/connection";
import { readWorkItems, type BatchItem } from "./azdo/batch";
import type { WorkItem } from "./core/myWork/model";
import { typeInfo } from "./core/process/processModel";
import { levelOfType } from "./core/process/teamBacklog";
import { menuContext, menuLevelOf } from "./core/menu/target";
import type { ListedItem } from "./core/actions/linkChoices";
import type { PullRequestFact } from "./core/sidebar/inputs";
import { readTasksNear } from "./azdo/linkReads";
import { classify, isRemoved } from "./core/process/stateCategory";
import { personOf, readDescendants, readHeads } from "./azdo/assignReads";
import { teamBadge } from "./core/actions/assignChoices";
import { AvatarIcons } from "./vscode/avatarIcons";
import { project as readProject } from "./azdo/endpoints/core";
import { processes as readProcessList, typeRules as readTypeRules } from "./azdo/endpoints/process";
import {
  cardSettings as readCardSettings,
  teamCapacity,
  teamDaysOff,
  areaTree as readAreaTree,
  teamFieldValues as readTeamFieldValues,
  teamIterations as readTeamIterations,
  teamSettings as readTeamSettings,
} from "./azdo/endpoints/work";
import {
  imageAsDataUri,
  iterationTree as readIterationTree,
  projectTags as readProjectTags,
  projectFields as readProjectFields,
  typeFields as readTypeFields,
  typeXmlForm,
  addArtifactLink,
  createChild,
  workItemUpdates,
  linksChangedSince,
} from "./azdo/endpoints/wit";
import { buildTimeline, prBuilds, projectPrBuilds } from "./azdo/endpoints/builds";
import { teamMembers } from "./azdo/endpoints/teams";
import { descriptorOf } from "./core/avatars/descriptor";
import { personKey } from "./core/team/daysOff";
import { DaysOffStore } from "./store/daysOffStore";
import { TeamPeopleStore } from "./store/teamPeopleStore";
import { listFingerprint } from "./core/team/attempt";
import { ownItemIds } from "./core/team/query";
import { TeamWorkStore } from "./store/teamWorkStore";
import { DetailsStore } from "./store/detailsStore";
import { DetailsPanels } from "./views/detailsPanels";
import { createDetailsPanel, openExternal } from "./views/detailsPanelHost";
import { ImageRequests, detailsModel, workItemUrl } from "./views/detailsWiring";
import { guideUrl } from "./core/planner/people/guideUrl";
import { personMeter } from "./core/planner/people/personMeter";
import { registerDetailsCommands } from "./commands/details";
import {
  openWorktreeFolder,
  openWorktreeOf,
  removeWorktreeAt,
  removeWorktreeFolder,
  removeWorktreeOf,
  removeWorktreesCommand,
} from "./commands/worktrees";
import { rowOf, WorktreesView } from "./vscode/worktreesView";
import { WORKTREE_COMMANDS } from "./vscode/settings";
import { runPendingWorktreeSetup } from "./vscode/worktreeSetup";
import { setWorktreeOriginSink } from "./vscode/worktreeOrigins";
import { WorktreeTracker } from "./vscode/worktreeTracker";
import { WorktreeStatusBar } from "./vscode/worktreeStatusBar";
import { TimelineStore } from "./store/timelineStore";
import { FieldCatalogue } from "./store/fieldCatalogue";
import { FilterFieldsStore } from "./store/filterFieldsStore";
import { TimelineController } from "./store/timelineController";
import { loadIterationItems } from "./store/timelineIterations";
import { TimelinePanel } from "./views/timelinePanel";
import { createTimelinePanel } from "./views/timelinePanelHost";
import { registerTimelineCommand } from "./commands/timeline";
import { PlannerStore } from "./store/plannerStore";
import { samePath } from "./core/sprints/paths";
import { PlannerSuggestions } from "./store/plannerSuggestions";
import { PlannerWriter, releaseKeyOf } from "./store/plannerWriter";
import { workEndDay } from "./core/planner/workEndsBy";
import { CapacityWriter } from "./store/capacityWriter";
import { SharedCapacity } from "./store/sharedCapacity";
import { SprintCreator } from "./store/sprintCreator";
import { ReleaseMover } from "./store/releaseMover";
import type { PlannerHostMessage } from "./webview/plannerProtocol";
import {
  PlannerPanel,
  dialogOwner,
  plannerFeatureHandler,
  plannerFooter,
  type PlannerCalendar,
  type PlannerPanelLike,
  isWrite,
  type PlannerRouted,
} from "./views/plannerPanel";
import {
  createCapacityPlannerPanel,
  createPlannerPanel,
  openPlannerItem,
  pickPlannerRelease,
  saveCapacitySettings,
  saveEpicColour,
} from "./views/plannerPanelHost";
import {
  OPEN_PLANNER,
  registerCapacityPlannerCommand,
  registerPlannerCommand,
} from "./commands/planner";
import { registerPlannerLinkCommands } from "./commands/plannerLinks";
import { registerPlannerAssignCommand } from "./commands/plannerAssign";
import { registerPlannerReleaseCommands } from "./commands/plannerRelease";
import { GlossaryStore } from "./store/glossaryStore";
import { GlossaryPanel } from "./views/glossaryPanel";
import { createGlossaryPanel } from "./views/glossaryPanelHost";
import { registerGlossaryCommand } from "./commands/glossary";
import { StructureStore } from "./store/structureStore";
import { StructurePanel } from "./views/structurePanel";
import { createStructurePanel, openStructureLink } from "./views/structurePanelHost";
import { structureLinkUrl } from "./core/structure/links";
import { registerStructureCommand } from "./commands/structure";
import { createDetailsFlows } from "./views/detailsTargets";
import {
  checkOutBranch,
  createBranch as createBranchFlow,
  deleteBranches as deleteBranchesFlow,
  type BranchDeps,
} from "./vscode/branchActions";
import {
  createPullRequest as createPullRequestFlow,
  createPullRequestFor as createPullRequestForBranch,
  publishPullRequest as publishPullRequestFlow,
  type PullRequestDeps,
} from "./vscode/pullRequestActions";
import { syncDeps } from "./vscode/branchUi";
import { pullLatestChanges, rebaseOverDefault } from "./vscode/syncBranch";
import { headsName } from "./core/branches/key";
import { usageReport } from "./azdo/usageReport";
import { ViewMeasures } from "./views/viewMeasures";
import { DiskCache } from "./azdo/diskCache";
import { currentFeature } from "./azdo/feature";
import { registerRequestLog } from "./vscode/requestLogChannel";
import { registerDiskCache } from "./vscode/diskCacheSetup";
import { AvatarStore } from "./store/avatarStore";
import { wireAvatarStore } from "./store/avatarWiring";
import { AvatarLinks } from "./views/avatarLinks";
import { personSource } from "./views/personSource";
import { SharedRecordStore } from "./vscode/sharedRecordStore";
import { UsageTotalsStore } from "./store/usageTotals";
import { LIST_KINDS } from "./store/listSnapshot";
import { ChangeFeeds, FEED_KIND } from "./store/data/changeFeed";
import { SavedCopyStore } from "./store/data/savedCopy";
import { RefreshSchedule } from "./core/freshness/schedule";
import { sprintCounts } from "./azdo/endpoints/analytics";
import { queryIds } from "./azdo/endpoints/wiql";
import type { PrNoteSource } from "./core/pullRequests/notes";
import { buildSidebarViewModel, linkedKindOf, workingDaysOf } from "./core/sidebar/viewModel";
import { SnoozeStore } from "./store/snoozeStore";
import { teamPlan } from "./core/myWork/boardVisibility";
import { localDate } from "./core/sprints/workingDays";
import { MyWorkStore } from "./store/myWorkStore";
import { SidebarStore } from "./store/sidebarStore";
import { RulesStore } from "./store/rulesStore";
import { RulesStatusBar } from "./vscode/rulesStatusBar";
import { duplicateIdsToRead } from "./core/rules/alertInput";
import { LinkedItemsStore } from "./store/linkedItemsStore";
import { SeenStore } from "./store/seenStore";
import { BranchStore } from "./store/branchStore";
import { PullRequestStore } from "./store/pullRequestStore";
import { PrEventsStore, type PrPollResult } from "./store/prEventsStore";
import {
  detailsMenuFlags,
  heldPullRequests,
  sameIds,
  sidebarMenuFlags,
  timelineItems,
  timelineMenuFlags,
  type MenuViewContext,
} from "./core/menu/viewFlags";
import { allCards, SidebarFacts } from "./store/sidebarFacts";
import {
  branchStats,
  policyConfigurations,
  refHead,
  refCreator,
  pathExists,
  refs as gitRefs,
  repositories,
} from "./azdo/endpoints/git";
import { named, namedObject, withDefaultFeature, withFeature } from "./azdo/feature";
import {
  iterationChanges,
  policyEvaluations,
  projectPullRequests,
  changedPaths,
  addPrLabel,
  pullRequestById,
  pullRequestIterations,
  pullRequestThreads,
  pullRequestCommits,
  pullRequestWorkItemIds,
} from "./azdo/endpoints/pullRequests";
import {
  coverageCounts,
  coverageSummary,
  firstFailedTest,
  runStatistics,
  testRuns,
} from "./azdo/endpoints/tests";
import { GitState } from "./vscode/gitState";
import { StatusBarStore } from "./store/statusBarStore";
import { clearAll, dataLayerFor } from "./store/data/dataLayer";
import { registerStatusBarCommand, WorkItemStatusBarItem } from "./vscode/statusBarItem";
import { registerBranchCommands } from "./commands/branches";
import { buildUrl, registerPullRequestCommands } from "./commands/pullRequests";
import { policyRunToOpen, runToOpen } from "./core/actions/lastRun";
import { registerReviewCommands } from "./commands/reviews";
import { registerSidebarCommands } from "./commands/sidebar";
import { MY_WORK_VIEW, MyWorkView } from "./views/myWorkView";
import type { PageMessage } from "./webview/protocol";
import { PAGE_COMMANDS } from "./webview/protocol";
import { headOfItem } from "./core/actions/idAndTitle";
import {
  linkBranch as linkBranchTo,
  linkPullRequestTo,
  registerMenuCommands,
  showActionsQuickPick,
  type MenuDeps,
} from "./commands/menu";
import { addSkipLabel, registerRulesCommands } from "./commands/rules";
import { registerSnoozeCommands } from "./commands/snooze";
import { alertFixes } from "./core/rules/alertFixes";
import { clearFix, fillFix, fillWorkItem, offerAfterMove, type FillDeps } from "./commands/fill";
import {
  applicableEntries,
  resolveReferenceName,
  unknownFields,
  type FieldInfo,
} from "./core/fill/entries";
import { parseForm } from "./core/details/form";
import { labelledFields } from "./core/process/fieldLabels";
import { parseFillEntries, type FillEntry } from "./core/fill/settings";
import { statePosition } from "./core/fill/reopened";
import { watchedRepos } from "./vscode/watchedRepos";
import { GitRemotes } from "./vscode/gitRemotes";
import {
  affectsConnection,
  affectsDetails,
  affectsStateColors,
  affectsStateCategories,
  stateCategories,
  stateColors,
  affectsRefresh,
  affectsSidebar,
  affectsPrEvents,
  prAlertsSettings,
  prEventsSettings,
  affectsStatusBar,
  affectsTimeline,
  affectsWorkingHours,
  workingHours,
  affectsPlanner,
  plannerCapacitySetting,
  plannerActivityCapacity,
  plannerSharedSettings,
  plannerSettings,
  plannerWorkEndsBy,
  plannerLockMinutes,
  affectsAvatars,
  affectsTeamPeople,
  affectsTeams,
  connectionSettings,
  detailsSettings,
  doneForDependencies,
  resolvedCountsAsDone,
  affectsDone,
  followedTeams,
  refreshSettings,
  showAvatarPhotos,
  prOptions,
  reviewDueSoonHours,
  coverageThresholds,
  reviewOverdueDays,
  writePrOption,
  cardsPriorityField,
  cardsAsleepAfterDays,
  cardsUngrouped,
  cardsConfettiMinutes,
  teamColors,
  workingOnSettings,
  statusBarSettings,
  teamPeopleSettings,
  timelineSettings,
  alsoLinkBranchToParent,
} from "./vscode/settings";

// Activation wires the stores, views and commands together; nothing else lives here.

const OFFLINE_RETRY_MS = 60_000;
/** A Retry shows busy at most this long on the host's side, if its read never settles (019 FR-009). */
const RETRY_GIVE_UP_MS = 90_000;
const TIMELINE_LABEL_WIDTH_KEY = "romeo-azdo.timeline.labelWidth";

export function activate(context: vscode.ExtensionContext): void {
  const auth = new Auth({
    getSession: (provider, scopes, options) =>
      vscode.authentication.getSession(provider, scopes, options),
    state: context.globalState,
    secrets: context.secrets,
  });
  const gateway = new Gateway({ auth });
  // Per-view message/render counts for the usage report (037 FR-001); counting only while the setting is on.
  // View hosts pass `{ view, measures: viewMeasures }` to their PageChannel (T005).
  const viewMeasures = new ViewMeasures();
  const readMeasureViews = () =>
    vscode.workspace.getConfiguration("romeo-azdo.diagnostics").get<boolean>("measureViews", false);
  viewMeasures.setOn(readMeasureViews());
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("romeo-azdo.diagnostics.measureViews"))
        viewMeasures.setOn(readMeasureViews());
    }),
  );
  // Answers that can no longer change, kept between restarts (006/FR-005). No phase-one read uses it
  // yet: work item histories and pull requests will.
  // Every other time-to-live cache logs its hits under the asking feature (037/FR-013).
  setDefaultCacheHit((name) =>
    gateway.log.cacheHit(currentFeature(), Date.now(), { source: "memory", path: name }),
  );
  context.subscriptions.push({ dispose: () => setDefaultCacheHit(undefined) });
  const diskCache = new DiskCache(undefined, (info) =>
    gateway.log.cacheHit(currentFeature(), Date.now(), { source: "disk", ...info }),
  );
  // What the windows of a project share (006 FR-014..FR-017): the answer of a cycle and the pause
  // of a throttled organization. The sprint list's cycles go through `shared.fetch` (006 T026).
  const shared = new SharedRecordStore(context.globalStorageUri.fsPath, gateway);
  // The photos' memory is forgotten when "Clear the cache" ran; the store is made after the disk it
  // reads, so the command reaches it through this holder (no construction cycle).
  let avatarStore: AvatarStore | undefined;
  let savedCopy: SavedCopyStore | undefined;
  let usageTotals: UsageTotalsStore | undefined;
  const disk = registerDiskCache(
    context,
    diskCache,
    async () => {
      await Promise.all([shared.clear(), savedCopy?.clear(), usageTotals?.clear()]);
    },
    () => avatarStore?.forget(),
  );
  context.subscriptions.push(shared, ...disk.disposables);
  const git = new GitRemotes();
  const connection = new ConnectionStore({
    settings: connectionSettings,
    remotes: () => git.remotes(),
    gateway,
    auth,
  });
  // The photos of the people drawn (016): the organization and account of the ready connection
  // only; `me` and the scope are read from the same state, never from an earlier organization.
  avatarStore = new AvatarStore({
    gateway,
    disk: disk.avatars.disk,
    generation: disk.avatars.generation,
    // Off at start: the folder is cleared and stays empty, nothing is read (016 US2).
    enabled: showAvatarPhotos(),
    scope: () => {
      const ready = connection.ready;
      return ready ? { org: ready.connection.org, account: ready.me.id } : undefined;
    },
  });
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!affectsAvatars(e)) return;
      // A rejection (the folder could not be cleared) is only logged: the memory is empty anyway.
      avatarStore
        ?.setEnabled(showAvatarPhotos())
        .catch((error: unknown) =>
          console.error(
            "Romeo: the photos folder could not be cleared:",
            error instanceof Error ? error.message : "unknown error",
          ),
        );
    }),
  );
  const avatars = new AvatarLinks({
    store: avatarStore,
    me: () => connection.ready?.me.subjectDescriptor,
    // 018 FR-011: the PersonCard's lines come from memory (0 requests); Copy email goes to the clipboard.
    person: {
      source: personSource({
        cards: () => {
          const s = myWork.state;
          return s.kind === "ready" ? allCards(s.data.list) : [];
        },
        pullRequests: () => {
          const { mine, linked } = pullRequests.value;
          const { waiting } = sidebar.inputs.reviews;
          return [
            ...(mine.status === "known" ? mine.value : []),
            ...(linked.status === "known" ? Object.values(linked.value) : []),
            ...(waiting.status === "known" ? waiting.value.map((r) => r.pr) : []),
          ];
        },
        teams: () => teamPeople.teams(),
        members: () => teamPeople.members(),
        daysOff: () => timelineController.heldDaysOff(),
      }),
      copyEmail: (email) => void vscode.env.clipboard.writeText(email),
    },
  });
  context.subscriptions.push(
    avatarStore,
    wireAvatarStore({
      store: avatarStore,
      onConnectionChange: (l) => connection.onDidChange(() => l()),
      onAuthChange: (l) => auth.onDidChange(() => l()),
      onSessionsChange: (l) =>
        vscode.authentication.onDidChangeSessions((e) => {
          if (e.provider.id === "microsoft") l();
        }),
      usedAccount: () => auth.account()?.id,
      // `getAccounts` never shows a dialog.
      availableAccounts: () => vscode.authentication.getAccounts("microsoft"),
      me: () => connection.ready?.me.subjectDescriptor,
      meChanged: () => avatars.meChanged(),
      report: (error) =>
        console.error(
          "Romeo: the photos folder could not be cleared:",
          error instanceof Error ? error.message : "unknown error",
        ),
    }),
  );
  // The one write path of an organization (036/FR-013), built once beside its reader.
  // Answered writes go to the other windows through the shared folder (036/FR-013).
  const windowId = randomBytes(6).toString("hex");
  const sharedDir = path.join(context.globalStorageUri.fsPath, "shared-fetch");
  // This window's usage totals, written to the shared folder once a minute and on deactivate (037 FR-009).
  const usage = new UsageTotalsStore({
    files: shared.usageFiles(),
    dir: shared.usageDir,
    window: windowId,
    orgOf: () => connection.ready?.connection.org,
  });
  usageTotals = usage;
  const usageTimer = setInterval(() => void usage.tick(), 60_000);
  context.subscriptions.push(
    { dispose: gateway.log.onRecord((r) => usage.note(r)) },
    { dispose: () => clearInterval(usageTimer) },
  );
  flushUsage = () => usage.flush();
  const writerOf = (org: string) =>
    writerFor(
      org,
      gateway,
      (message) => void vscode.window.showWarningMessage(message),
      (layer) => {
        const share = startWriteShare(layer, sharedDir, windowId);
        context.subscriptions.push({ dispose: () => share.dispose() });
        return share.onAnswered;
      },
    );
  const processes = new ProcessStore(gateway, Date.now, stateColors, stateCategories);
  const teams = new TeamStore(gateway);
  /** The one team palette of the project on screen: the followed teams distinct, plus the user's colours. */
  const teamPalette = (): TeamPalette => {
    const c = connection.ready?.connection;
    return buildTeamPalette((c && teams.followedNames(c)) ?? [], parseTeamColors(teamColors()));
  };
  // The change feed (036/FR-009): one "changed since" query per project and cycle, shared between windows.
  const feeds = new ChangeFeeds((org) => readerFor(org, gateway), {
    query: (org, project, wiql, options) =>
      withDefaultFeature("change feed", () => queryIds(gateway, org, project, wiql, options)),
    links: (org, project, since) =>
      withFeature("change feed", () => linksChangedSince(gateway, org, project, since)),
    rerun: async (_org, keys) => {
      await myWork.queriesDue(keys);
    },
    shared: {
      fetch: shared.fetch,
      intervals: refreshSettings,
      onUsed: (kind) =>
        gateway.log.cacheHit(currentFeature(), Date.now(), { source: "shared record", path: kind }),
    },
  });
  // The saved copy (036/FR-014): loaded for the connected organization and project, saved after
  // changes and on deactivate. `load` returns the saved watermarks per project (T018 seeds the feed).
  const saved = new SavedCopyStore({
    store: () => disk.store,
    layer: dataLayerFor,
    marks: (org, project) => feeds.of(org).watermarks(project),
    log: gateway.log,
  });
  savedCopy = saved;
  flushSaved = () => saved.flush();
  let loadedFor = "";
  context.subscriptions.push(
    { dispose: () => saved.dispose() },
    connection.onDidChange(() => {
      const c = connection.ready?.connection;
      // Watch the shared writes folder from connection on, not from this window's first write (036/FR-013).
      if (c) writerOf(c.org);
      const id = c ? `${c.org}/${c.project}`.toLowerCase() : "";
      if (!c || id === loadedFor) return;
      loadedFor = id;
      // Every read waits for the load (036/FR-015); then the feed starts from the saved marks and
      // the first check runs once (FR-005). With no saved copy nothing is unsettled.
      const feed = feeds.of(c.org);
      const loaded = saved
        .load(c.org, [c.project])
        .then((marks) => {
          for (const [project, m] of marks) feed.seed(project, m);
        })
        .catch(() => undefined);
      readerFor(c.org, gateway).gate = loaded;
      void loaded.then(() => feed.firstCheck(c.project)).catch(() => undefined);
    }),
  );
  const myWork = new MyWorkStore({
    feed: (org) => feeds.of(org),
    teams,
    processes,
    query: (org, project, wiql, options) =>
      withDefaultFeature("sprint list", () => queryIds(gateway, org, project, wiql, options)),
    reader: (org) => readerFor(org, gateway),
    sprintCounts: (org, project, path, areas, excluded) =>
      withDefaultFeature("sprint list", () =>
        sprintCounts(gateway, org, project, path, areas, excluded),
      ),
    followed: followedTeams,
    doneForDependencies,
    resolvedCountsAsDone,
    shared: {
      fetch: shared.fetch,
      records: shared.records,
      intervals: refreshSettings,
      onUsed: (kind) =>
        gateway.log.cacheHit(currentFeature(), Date.now(), { source: "shared record", path: kind }),
    },
  });
  const sidebar = new SidebarStore({
    myWork,
    storage: context.globalState,
    project: () => {
      const ready = connection.ready;
      return ready ? { org: ready.connection.org, project: ready.connection.project } : undefined;
    },
  });
  // The team rules (025): the settings, and the reads only a rule that is on makes (FR-008).
  const rulesStore = new RulesStore({
    get: (key) => vscode.workspace.getConfiguration("romeo-azdo.rules").get(key),
    log: (message) => gateway.log.detail([message]),
    disk: namedObject("team rules", diskCache),
    // The required-changes rule: the paths of the last push against the base, and the files of the
    // default branch under the folder of `paths`.
    readChangedPaths: async (org, repoId, prId) =>
      withFeature("team rules", async () => {
        const its = await pullRequestIterations(gateway, org, repoId, prId);
        const last = its.reduce((m, i) => Math.max(m, i.id), 0);
        return last > 0 ? changedPaths(gateway, org, repoId, prId, last) : [];
      }),
    readRepoFiles: (org, repoId, scopePath) =>
      withFeature("team rules", () => pathExists(gateway, org, repoId, scopePath)),
    readOthers: async (org, ids) => {
      // Through the shared reader (036): the rows land in the layer. Read again each time, as before.
      const reader = readerFor(org, gateway);
      await withFeature("team rules", () =>
        reader.want(ids, ["System.State", "System.IterationPath", "System.WorkItemType"], {
          feature: "team rules",
          force: true,
        }),
      );
      return ids.flatMap((id) => {
        const row = reader.collections.workItems.get(workItemKey(org, id));
        const state = row?.fields["System.State"];
        const path = row?.fields["System.IterationPath"];
        const type = row?.fields["System.WorkItemType"];
        return row && typeof state === "string" && typeof path === "string"
          ? [
              {
                id,
                rev: row.rev,
                state,
                iterationPath: path,
                ...(typeof type === "string" ? { type } : {}),
              },
            ]
          : [];
      });
    },
    readPlans: async () => {
      const c = connection.ready?.connection;
      if (!c) return [];
      const key = { org: c.org, project: c.project, projectId: c.projectId };
      return (await teams.everyTeam(key)).flatMap(
        (t) => teamPlan(t.ref.name, t.loaded?.team) ?? [],
      );
    },
  });
  context.subscriptions.push(rulesStore);
  // The "changed" dots (004/FR-017): the revisions seen, from the lists the cycles read.
  const seen = new SeenStore({ myWork, storage: context.globalState });
  context.subscriptions.push(seen);
  // The facts of 007–009 (010 T041): read only while the sidebar is shown.
  const gitState = new GitState();
  const branches = new BranchStore(
    named("branches", {
      layer: dataLayerFor,
      refs: (org, repoId) => gitRefs(gateway, org, repoId),
      repositories: (org, project) => repositories(gateway, org, project),
      policies: (org, project) => policyConfigurations(gateway, org, project),
    }),
  );
  const pullRequests = new PullRequestStore(
    named("pull requests", {
      layer: dataLayerFor,
      list: (org, project, criteria) => projectPullRequests(gateway, org, project, criteria),
      byId: (org, id) => pullRequestById(gateway, org, id),
      evaluations: (org, project, projectId, id) =>
        policyEvaluations(gateway, org, project, projectId, id),
      threads: (org, repoId, id) => pullRequestThreads(gateway, org, repoId, id),
      iterations: (org, repoId, id) => pullRequestIterations(gateway, org, repoId, id),
      branchStats: (org, repoId, target) => branchStats(gateway, org, repoId, target),
      workItemIds: (org, repoId, id) => pullRequestWorkItemIds(gateway, org, repoId, id),
      iterationChanges: (org, repoId, id, iteration, limit) =>
        iterationChanges(gateway, org, repoId, id, iteration, limit),
      testRuns: (org, project, buildId) => testRuns(gateway, org, project, buildId),
      runStatistics: (org, project, runId) => runStatistics(gateway, org, project, runId),
      failedTest: (org, project, runId) => firstFailedTest(gateway, org, project, runId),
      coverage: (org, project, buildId) => coverageSummary(gateway, org, project, buildId),
      timeline: (org, project, buildId) => buildTimeline(gateway, org, project, buildId),
      disk: namedObject("pull requests", diskCache),
    }),
  );
  // 052: the records, the poll and the notes of the PR cards; the routing plugs into `onDidPoll`.
  const prEvents = new PrEventsStore({
    pullRequests,
    storage: context.globalState,
    settings: prEventsSettings,
    connection: () => {
      const ready = connection.ready;
      return ready ? { org: ready.connection.org, meId: ready.me.id } : undefined;
    },
    throttledUntil: () => {
      const ready = connection.ready;
      return ready ? gateway.throttledUntil(ready.connection.org) : undefined;
    },
    now: Date.now,
    every: (fn, ms) => {
      const handle = setInterval(fn, ms);
      return { dispose: () => clearInterval(handle) };
    },
  });
  let prEventsOrg: string | undefined;
  const syncPrEvents = () => {
    const org = connection.ready?.connection.org.toLowerCase();
    if (org === prEventsOrg) return;
    prEventsOrg = org;
    if (org) prEvents.connect();
    else {
      prEvents.disconnect();
      prStatusBar?.update([]);
    }
  };
  context.subscriptions.push(prEvents, connection.onDidChange(syncPrEvents));
  syncPrEvents();
  // The work items the PRs link to that the list does not hold: one batch per load (canvas v208).
  const linkedItems = new LinkedItemsStore({ reader: (org) => readerFor(org, gateway) });
  context.subscriptions.push(git, sidebar, gitState, branches, pullRequests, linkedItems, myWork);

  // The sidebar: the view model is rebuilt from the stores on every change and posted to the page.
  const clock = (ms: number) =>
    new Date(ms).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
  const view = new MyWorkView(
    context.extensionUri,
    (m) => void onPageMessage(m),
    avatars,
    viewMeasures,
  );
  /** The tab the page draws (018 FR-009): the PR threads are re-read only while it is "prs". */
  let prsTabVisible = false;
  // 054: the snoozed team rule alerts; the store draws the views again when one ends.
  const snoozeStore = new SnoozeStore({ storage: context.globalState });
  context.subscriptions.push(snoozeStore);
  const facts = new SidebarFacts({
    prs: pullRequests,
    branches,
    linked: linkedItems,
    sidebar,
    context: () => {
      const ready = connection.ready;
      const list = myWork.state;
      if (!ready || list.kind !== "ready") return undefined;
      const { org, project, projectId } = ready.connection;
      return {
        connection: { org, project, projectId },
        meId: ready.me.id,
        cards: allCards(list.data.list),
        git: gitState.state,
        prsTabVisible,
        // 025: the PR rules and the branch policy check, over what is held: no request of their own.
        rules: {
          settings: rulesStore.settings.pullRequests,
          kindOf: linkedKindOf(
            list.data.list,
            list.data.process,
            list.data.backlogs,
            linkedItems.value,
          ),
          required: {
            read: (pr) => rulesStore.readRequiredChanges(pr),
            changedPathsOf: (repoId, prId, head) => rulesStore.changedPathsOf(repoId, prId, head),
            repoHasMatch: (repoId, paths) => rulesStore.repoHasMatch(repoId, paths),
          },
          snoozes: () => snoozeStore.list(),
        },
      };
    },
    visible: () => view.visible,
    every: (fn, ms) => {
      const handle = setInterval(fn, ms);
      return { dispose: () => clearInterval(handle) };
    },
  });
  // Keeps the list fresh while the sidebar is shown (006 story 1): "changed since" every
  // `romeo-azdo.refresh.intervalSeconds`, the full ids query every `romeo-azdo.refresh.slowIntervalMinutes`.
  // Paused while Azure DevOps throttles the organization. A change of the settings starts a new one.
  const newSchedule = () => {
    const s = new RefreshSchedule({
      ...refreshSettings(),
      run: async (kind) => {
        if (kind === "full") reloadList();
        else await myWork.cycle(kind);
      },
      clearCaches: () => undefined, // the Refresh command clears them itself
      now: Date.now,
      throttledUntil: () => {
        const ready = connection.ready;
        return ready ? gateway.throttledUntil(ready.connection.org) : undefined;
      },
    });
    s.start();
    s.setVisible(view.visible);
    return s;
  };
  let schedule = newSchedule();
  context.subscriptions.push(
    facts,
    { dispose: () => schedule.stop() },
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!affectsRefresh(e)) return;
      schedule.stop();
      schedule = newSchedule();
    }),
    view.onDidChangeVisible((shown) => {
      if (shown) void gitState.start();
      facts.visibilityChanged();
      schedule.setVisible(shown);
    }),
    gitState.onDidChange(() => void facts.gitChanged()),
    myWork.onDidChange((s) => {
      if (s.kind === "ready") void facts.refresh();
    }),
  );
  // The status bar item of the branch's work items (011): git starts at activation, not when the
  // sidebar is first shown, and the item reads nothing from Azure DevOps beyond 007's cached
  // repositories list.
  const statusBar = new StatusBarStore({
    git: gitState,
    myWork,
    prs: {
      facts: () => {
        const { mine, linked } = sidebar.inputs.pullRequests;
        return [
          ...(mine.status === "known" ? mine.value : []),
          ...(linked.status === "known" ? Object.values(linked.value) : []),
        ];
      },
      onDidChange: sidebar.onDidChange,
    },
    settings: statusBarSettings,
    remote: {
      connection: () => {
        const ready = connection.ready;
        return ready ? { org: ready.connection.org, project: ready.connection.project } : undefined;
      },
      activePrs: () => {
        const a = pullRequests.active;
        return a.status === "known" ? a.value.prs : undefined;
      },
      listActive: (org, project) =>
        withFeature("statusBar", () =>
          projectPullRequests(gateway, org, project, {
            status: "active",
            top: 200,
          }),
        ),
      prWorkItems: (org, repoId, id) =>
        withFeature("statusBar", () => pullRequestWorkItemIds(gateway, org, repoId, id)),
      readItems: (org, ids) =>
        withFeature("statusBar", () => readWorkItems(gateway, org, ids, { expand: "relations" })),
      creator: (org, repoId, branch) =>
        withFeature("statusBar", () => refCreator(gateway, org, repoId, branch)),
      canRead: () => {
        const ready = connection.ready;
        return !ready || gateway.throttledUntil(ready.connection.org) === undefined;
      },
      focused: () => vscode.window.state.focused,
      slowIntervalMs: () => refreshSettings().slowMs,
      every: (fn, ms) => {
        const handle = setInterval(fn, ms);
        return { dispose: () => clearInterval(handle) };
      },
    },
    currentBranch: (g) => {
      const ready = connection.ready;
      return branches.currentBranch(
        ready ? { org: ready.connection.org, project: ready.connection.project } : undefined,
        g,
      );
    },
  });
  const statusBarItem = new WorkItemStatusBarItem();
  context.subscriptions.push(
    statusBar,
    statusBarItem,
    statusBar.onDidChange((e) => statusBarItem.update(e)),
    connection.onDidChange(() => statusBar.refresh()),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!affectsStatusBar(e)) return;
      if (statusBarSettings().enabled) void gitState.start();
      statusBar.settingsChanged();
    }),
  );
  registerStatusBarCommand(context, { entry: () => statusBar.entry });
  // The details panel (012): one store, read only for the visible panels (006/FR-006).
  // The metadata readers of Details, shared with the glossary (030).
  const readDetailsProjectFields = (org: string, project: string) =>
    withFeature("details", () => readProjectFields(gateway, org, project));
  const readDetailsTypeForm = (org: string, project: string, type: string) =>
    withFeature("details", () => typeXmlForm(gateway, org, project, type));
  const readDetailsTypeFields = (org: string, project: string, type: string) =>
    withFeature("details", () => readTypeFields(gateway, org, project, type));
  const detailsStore = new DetailsStore({
    connection: () => connection.ready?.connection,
    reader: (org) => readerFor(org, gateway),
    alerts: (id) => heldAlerts.get(id),
    snoozed: (id) => heldSnoozedUntil.get(id),
    card: (id) => {
      const list = myWork.state;
      return list.kind === "ready" ? allCards(list.data.list).find((c) => c.id === id) : undefined;
    },
    // The sidebar's facts of 007 and 008, as they are (no request of its own).
    facts: () => ({
      branchFacts: sidebar.inputs.branches,
      prFacts: sidebar.inputs.pullRequests,
    }),
    sprints: () => {
      const list = myWork.state;
      return list.kind === "ready" ? list.data.groups.map((g) => g.sprint) : [];
    },
    settings: detailsSettings,
    processes: namedObject("details", processes),
    projectRef: async (org, project) => {
      const own = connection.ready?.connection;
      if (own && own.org === org && own.project.toLowerCase() === project.toLowerCase())
        return {
          org,
          project: own.project,
          templateTypeId: own.templateTypeId,
        };
      const p = await withFeature("details", () => readProject(gateway, org, project));
      return {
        org,
        project,
        templateTypeId: p.capabilities?.processTemplate?.templateTypeId ?? "",
      };
    },
    followedTeam: async (c, project) => {
      const key = {
        org: c.org,
        project,
        projectId: project === c.project ? c.projectId : "",
      };
      const [ref] = await teams.followedTeams(key, followedTeams(c.org, project));
      if (!ref) return undefined;
      const mine = (await teams.myTeams(key)).some((t) => t.id === ref.id);
      const loaded = await teams.team(key, ref, mine);
      const backlog = await processes.teamBacklog(
        { org: c.org, project, templateTypeId: c.templateTypeId },
        ref.name,
        loaded.settings,
      );
      return { team: ref.name, ...(backlog ? { backlog } : {}) };
    },
    cardSettings: (org, project, team, boardId) =>
      withFeature("details", () => readCardSettings(gateway, org, project, team, boardId)),
    projectFields: readDetailsProjectFields,
    typeForm: readDetailsTypeForm,
    typeFields: readDetailsTypeFields,
    typeRules: (org, processId, witRefName) =>
      withFeature("details", () => readTypeRules(gateway, org, processId, witRefName)),
    image: (org, url) => withFeature("details", () => imageAsDataUri(gateway, org, url)),
    writer: writerOf,
    moved: (before, after) => {
      const type = before.fields["System.WorkItemType"];
      const state = before.fields["System.State"];
      void offerAfterMove(
        fillDeps,
        {
          type: typeof type === "string" ? type : "",
          state: typeof state === "string" ? state : "",
        },
        after,
      );
    },
    createChild: (org, project, type, fields, parentUrl) =>
      withFeature("details", () => createChild(gateway, org, project, type, fields, parentUrl)),
    me: () => connection.ready?.me,
    activity: {
      updates: (org, project, id) =>
        withFeature("details", () => workItemUpdates(gateway, org, project, id)),
      pullRequest: (org, prId) => withFeature("details", () => pullRequestById(gateway, org, prId)),
      iterations: (org, repoId, prId) =>
        withFeature("details", () => pullRequestIterations(gateway, org, repoId, prId)),
      threads: (org, repoId, prId) =>
        withFeature("details", () => pullRequestThreads(gateway, org, repoId, prId)),
      builds: (org, project, prId) =>
        withFeature("details", () => prBuilds(gateway, org, project, prId)),
    },
    disk: namedObject("details", diskCache),
  });
  context.subscriptions.push(detailsStore);
  const imageRequests = new ImageRequests();
  // The ports of 007's and 008's flows are made by their commands (below); the page's action
  // buttons run the same flows (012, research R7).
  const flowDeps: { branch?: BranchDeps; pr?: PullRequestDeps } = {};
  // What each view knows of its right-click targets (017 FR-003): from data the views hold, no
  // request (SC-004). The ids on the sprint timeline are those of its last model; unknown until
  // the timeline was opened (its entries stay hidden).
  let timelineIds: ReadonlySet<number> | undefined;
  // The default branch of each repository of the project (API-GIT-1): one read, kept; the menu
  // flags and Rebase use it (SC-004: no request per menu). A failed read is not repeated.
  const defaultBranches = new Map<string, string>();
  let defaultsOf: string | undefined;
  let defaultsRead: Promise<void> = Promise.resolve();
  const readDefaultBranches = (): Promise<void> => {
    const c = connection.ready?.connection;
    if (!c) return Promise.resolve();
    const key = `${c.org}/${c.project}`;
    if (defaultsOf === key) return defaultsRead;
    defaultsOf = key;
    defaultBranches.clear();
    defaultsRead = withFeature("branches", () => repositories(gateway, c.org, c.project)).then(
      (repos) => {
        for (const r of repos) {
          const name = r.defaultBranch ? headsName(r.defaultBranch) : undefined;
          if (name) defaultBranches.set(r.id.toLowerCase(), name);
        }
        // The menu flags and the notes of my PRs (020) both use the defaults.
        render();
      },
      () => undefined,
    );
    return defaultsRead;
  };
  // The behind counts the store holds and the default branches above: the notes of my PRs (020 story 2).
  const prNotes: PrNoteSource = {
    behindOf: (key) => pullRequests.behindOf(key),
    targetExists: (key) => pullRequests.targetExists(key),
    defaultBranch: (repoId) => defaultBranches.get(repoId.toLowerCase()),
  };
  // Fill field value (029): the entries of the setting, and the fields of the types they name, read
  // once per type as metadata. No entry: no request (SC-001).
  let fillEntries: readonly FillEntry[] = [];
  const fillLogged = new Set<string>();
  const readFillEntries = () => {
    const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
    const parsed = parseFillEntries(
      vscode.workspace.getConfiguration("romeo-azdo.fill", folder).get("fields"),
    );
    for (const p of parsed.problems)
      if (!fillLogged.has(p)) {
        fillLogged.add(p);
        gateway.log.detail([p]);
      }
    fillEntries = parsed.entries;
  };
  readFillEntries();
  const sameType = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const fillNamesType = (type: string) =>
    fillEntries.some((e) => e.types.length === 0 || e.types.some((t) => sameType(t, type)));
  /** A fill entry or a `requiredFields` rule names the type: its fields (and labels) are needed. */
  const settingsNameType = (type: string) =>
    fillNamesType(type) ||
    rulesStore.settings.workItems.requiredFields.some(
      (r) => r.types.length === 0 || r.types.some((t) => sameType(t, type)),
    );
  /** The fields of a type with their labels (as the Glossary shows them), for fill and the texts.
   * null: the read failed (not repeated until the setting changes). */
  const fillFieldsHeld = new Map<string, FieldInfo[] | null>();
  const fillFieldsReading = new Map<string, Promise<FieldInfo[] | undefined>>();
  const readFillFields = (type: string): Promise<FieldInfo[] | undefined> => {
    const c = connection.ready?.connection;
    if (!c || type === "" || !settingsNameType(type)) return Promise.resolve(undefined);
    const key = `${c.org}/${c.project}/${type}`.toLowerCase();
    const held = fillFieldsHeld.get(key);
    if (held !== undefined) return Promise.resolve(held ?? undefined);
    const reading = fillFieldsReading.get(key);
    if (reading) return reading;
    // The form gives the labels; without it the fields' names stand in (the Glossary's rule).
    const form = readDetailsTypeForm(c.org, c.project, type)
      .then((xml) => (xml ? parseForm(xml) : undefined))
      .catch(() => undefined);
    const p = withFeature("details", () => readTypeFields(gateway, c.org, c.project, type))
      .then(async (list): Promise<FieldInfo[]> => labelledFields(list, await form))
      .catch(() => undefined)
      .then((list) => {
        if (list)
          for (const p of unknownFields([...fillEntries], type, list))
            if (!fillLogged.has(p)) {
              fillLogged.add(p);
              gateway.log.detail([p]);
            }
        fillFieldsHeld.set(key, list ?? null);
        fillFieldsReading.delete(key);
        if (list) render();
        return list;
      });
    fillFieldsReading.set(key, p);
    return p;
  };
  /** The fields of a type if held; else starts the read (once) and says not known. */
  const fillFieldsOf = (type: string): FieldInfo[] | undefined => {
    const c = connection.ready?.connection;
    const held = c ? fillFieldsHeld.get(`${c.org}/${c.project}/${type}`.toLowerCase()) : undefined;
    if (held === undefined) void readFillFields(type);
    return held ?? undefined;
  };
  /** The item's type, state and fields from what the views hold (no request). */
  const fillCardOf = (id: number) => {
    const s = myWork.state;
    if (s.kind !== "ready") return undefined;
    for (const g of s.data.list.groups)
      for (const card of [...g.cards.open, ...g.cards.closed, ...g.other.open, ...g.other.closed])
        if (card.id === id) return card;
    return undefined;
  };
  const fillItemOf = (id: number) => {
    const card = fillCardOf(id);
    if (card) return { type: card.type, state: card.state, values: card.fields ?? {} };
    const item = detailsStore.inputs(id)?.item;
    return item ? { type: item.type, state: item.state, values: item.fields } : undefined;
  };
  const hasFill = (id: number): boolean => {
    if (fillEntries.length === 0) return false;
    const item = fillItemOf(id);
    if (!item) return false;
    const fields = fillFieldsOf(item.type);
    return applicableEntries([...fillEntries], item, fields).length > 0;
  };
  /** A fill entry applies to that field (rule name or reference name) of the item, from held data. */
  const fillAppliesTo = (id: number, field: string): boolean => {
    if (fillEntries.length === 0) return false;
    const item = fillItemOf(id);
    if (!item) return false;
    const fields = fillFieldsOf(item.type);
    if (!fields) return false;
    const ref = (resolveReferenceName(field, fields) ?? field).toLowerCase();
    return applicableEntries([...fillEntries], item, fields).some(
      (a) => a.referenceName.toLowerCase() === ref,
    );
  };
  const menuView = (): MenuViewContext => {
    const i = sidebar.inputs;
    const list = myWork.state;
    const open = i.branches.current.status === "known" ? i.branches.current.value : null;
    if (open) void readDefaultBranches();
    const defaultBranch = open ? defaultBranches.get(open.repoId.toLowerCase()) : undefined;
    return {
      ...(connection.ready ? { project: connection.ready.connection.project } : {}),
      ...(list.kind === "ready" ? { process: list.data.process } : {}),
      branches: i.branches,
      pullRequests: i.pullRequests,
      reviews: i.reviews,
      prNotes,
      ...(defaultBranch !== undefined ? { defaultBranch } : {}),
      ...(timelineIds ? { onTimeline: timelineIds } : {}),
      hasFix: (id) => alertFixes(id, sidebar.alertsOf(id), (f) => fillAppliesTo(id, f)).length > 0,
      canSnooze: (id) => sidebar.alertsOf(id).length > 0,
      hasSnoozed: (id) =>
        snoozeStore
          .list()
          .some(
            (s) =>
              s.kind === "wi" && s.id === id && s.project === connection.ready?.connection.project,
          ),
      hasFill,
      hasEvents: (key) => (prEvents.cardSignalsOf(key)?.events.length ?? 0) > 0,
      hasRun: (key) =>
        runToOpen(teamWork.runsOf(key)) !== undefined ||
        policyRunToOpen(pullRequests.policyRunsOf(key)) !== undefined,
    };
  };
  let menuDeps: MenuDeps;
  const reloadDetails = (id: number): void => {
    // The cached branches and closed PRs are read again too: a branch just linked may be new.
    branches.clear();
    pullRequests.invalidate();
    void detailsStore.reload(id).then(() => facts.refresh({ asked: true }));
  };
  const detailsPanels = new DetailsPanels({
    // The ⋯ menu's All actions…: the entries of the item with the flags the panel already holds.
    onMessage: (id, m) => {
      if (m.type !== "allActions") return;
      const inputs = detailsStore.inputs(id);
      const flags = (inputs ? detailsMenuFlags(inputs, menuView()) : {})[`workItem:${id}`] ?? {};
      void showActionsQuickPick(
        menuDeps,
        { kind: "workItem", id, level: flags.level ?? "other", typeName: inputs?.item?.type ?? "" },
        flags,
        () => reloadDetails(id),
      );
    },
    menuFlags: (id) => {
      const inputs = detailsStore.inputs(id);
      return inputs ? detailsMenuFlags(inputs, menuView()) : {};
    },
    flows: createDetailsFlows({
      inputs: (id) => detailsStore.inputs(id),
      createBranch: async (id) => {
        if (!flowDeps.branch) return;
        // 013: the panel always picks the repository, and knows where the item's branches are.
        const linked = detailsStore.inputs(id)?.card?.branchRefs ?? [];
        await createBranchFlow(flowDeps.branch, id, {
          pick: "always",
          workspace: await git.workspaceRepos(),
          linked,
        });
      },
      checkOut: async (b) => {
        const deps = flowDeps.branch;
        const c = connection.ready?.connection;
        if (!deps || !c) return;
        // The button reads Open worktree when another worktree has the branch (026).
        const wt = branches.facts.worktrees;
        if (
          wt.status === "known" &&
          wt.value.some(
            (w) => w.repoId.toLowerCase() === b.repoId.toLowerCase() && w.branch === b.branch,
          )
        ) {
          await openWorktreeOf(b.branch);
          return;
        }
        const repos = await deps.api.repositories(c.org, c.project).catch(() => []);
        const repo = repos.find((r) => r.id.toLowerCase() === b.repoId.toLowerCase());
        if (repo) await checkOutBranch(deps, repo, b.branch);
      },
      deleteBranch: (b) => flowDeps.branch && deleteBranchesFlow(flowDeps.branch, b),
      createPullRequest: () => flowDeps.pr && createPullRequestFlow(flowDeps.pr),
      publish: (key) => flowDeps.pr && publishPullRequestFlow(flowDeps.pr, key),
      createPullRequestFor: (row) => flowDeps.pr && createPullRequestForBranch(flowDeps.pr, row),
      openPullRequest: (pr) => {
        const c = connection.ready?.connection;
        if (!c) return;
        prEvents.opened(`${pr.repoId.toLowerCase()}/${pr.id}`);
        const url = `https://dev.azure.com/${encodeURIComponent(c.org)}/${encodeURIComponent(c.project)}/_git/${encodeURIComponent(pr.repoName)}/pullrequest/${pr.id}`;
        return void vscode.env.openExternal(vscode.Uri.parse(url));
      },
    }),
    createPanel: createDetailsPanel(context.extensionUri, avatars),
    measures: viewMeasures,
    model: (id) => {
      const inputs = detailsStore.inputs(id);
      // The settings are read again at each draw: a change needs no new read (affectsDetails).
      return detailsModel(
        inputs && {
          ...inputs,
          settings: detailsSettings(),
          resolvedCountsAsDone: resolvedCountsAsDone(),
        },
        connection.ready?.connection,
        detailsSettings(),
      );
    },
    opened: (id) => {
      seen.seen(id);
      void detailsStore.open(id);
    },
    reload: reloadDetails,
    moveState: (id, to, rev) => void detailsStore.moveState(id, to, rev),
    addTask: (id, title, taskType) => void detailsStore.addTask(id, title, taskType),
    pickTaskType: (types) =>
      vscode.window.showQuickPick([...types], {
        placeHolder: "Type of the new task",
      }),
    activityVisible: (id) => void detailsStore.loadActivity(id),
    signIn: () => void vscode.commands.executeCommand("romeo-azdo.signIn"),
    openWeb: (id) => {
      const c = connection.ready?.connection;
      const project = detailsStore.inputs(id)?.item?.project ?? c?.project;
      if (c && project)
        void vscode.env.openExternal(vscode.Uri.parse(workItemUrl(c.org, project, id)));
    },
    showInPlanner: (id) => void vscode.commands.executeCommand(OPEN_PLANNER, id),
    openExternal,
    // A closed panel's data is forgotten (T023b); the images come again if it is opened again.
    closed: (ids) => {
      for (const id of ids) {
        detailsStore.forget(id);
        imageRequests.forget(id);
      }
    },
  });
  // Organization images come after the first draw, once per id and URL.
  context.subscriptions.push(
    detailsPanels,
    detailsStore.onDidChange(({ id }) => {
      detailsPanels.update([id]);
      const org = connection.ready?.connection.org;
      if (!org) return;
      const urls = imageRequests.next(id, detailsStore.inputs(id), org);
      if (urls.length > 0) void detailsStore.loadImages(id, urls);
    }),
    detailsPanels.onDidChangeVisibleIds((ids) => void detailsStore.refresh(ids)),
    // The sidebar's facts or list changed: the open items take them (the panels draw again).
    sidebar.onDidChange(() => detailsStore.factsChanged()),
    // The sidebar's cycle ended: the visible panels read again (nothing when none is visible).
    myWork.onDidChange((s) => {
      if (s.kind === "ready") void detailsStore.refresh(detailsPanels.visibleIds());
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (affectsDetails(e)) detailsPanels.update();
    }),
  );
  registerDetailsCommands(context, { panels: detailsPanels });
  // A worktree this extension made: run its setup once and open the Details panels it asked for (026).
  void runPendingWorktreeSetup().then((ids) => ids.forEach((id) => detailsPanels.open(id)));
  // The worktrees of the repository, classified from what the stores hold (026 US3; the view and the status bar read it).
  const worktreeTracker = new WorktreeTracker({
    state: context.globalState,
    git: gitState,
    pullRequests,
    cards: () => {
      const s = myWork.state;
      return s.kind === "ready" ? allCards(s.data.list) : undefined;
    },
    onDidChangeCards: (listener) => myWork.onDidChange(listener),
    branches,
    meId: () => connection.ready?.me.id,
    removeWorktree: removeWorktreeAt,
  });
  setWorktreeOriginSink((origin) => void worktreeTracker.recordOrigin(origin));
  context.subscriptions.push(
    worktreeTracker,
    new WorktreeStatusBar(worktreeTracker, gitState.onDidChange),
    { dispose: () => setWorktreeOriginSink(undefined) },
  );
  // The Worktrees view shows when a repository is open in this window (026 plan: View visibility).
  const setRepositoryContext = () =>
    void vscode.commands.executeCommand(
      "setContext",
      "romeo-azdo.repositoryOpen",
      gitState.state.kind === "repository",
    );
  setRepositoryContext();
  const worktreesView = new WorktreesView(worktreeTracker);
  context.subscriptions.push(
    worktreesView,
    gitState.onDidChange(setRepositoryContext),
    vscode.commands.registerCommand(WORKTREE_COMMANDS.removeMany, () =>
      removeWorktreesCommand(worktreeTracker),
    ),
    vscode.commands.registerCommand(WORKTREE_COMMANDS.cleanUp, () =>
      removeWorktreesCommand(worktreeTracker, true),
    ),
    vscode.commands.registerCommand(WORKTREE_COMMANDS.refresh, () => worktreeTracker.refresh()),
    vscode.commands.registerCommand(WORKTREE_COMMANDS.open, async (node?: unknown) => {
      const row = rowOf(node);
      if (row) await openWorktreeFolder(row.path);
    }),
    vscode.commands.registerCommand(WORKTREE_COMMANDS.removeAt, async (node?: unknown) => {
      // From a row of the view (its node) or with a folder
      const folder = typeof node === "string" ? node : rowOf(node)?.path;
      if (folder) await removeWorktreeFolder(worktreeTracker, folder);
    }),
    vscode.commands.registerCommand(WORKTREE_COMMANDS.openOwner, async (node?: unknown) => {
      const owner = rowOf(node)?.owner;
      if (!owner) return;
      if (owner.kind === "workItem" || owner.kind === "task") {
        detailsPanels.open(owner.id);
        return;
      }
      const git = gitState.state;
      if (git.kind !== "repository" || !git.remote) return;
      const { org, project, repo } = git.remote;
      const url = `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(project)}/_git/${encodeURIComponent(repo)}/pullrequest/${String(owner.id)}`;
      await vscode.env.openExternal(vscode.Uri.parse(url));
    }),
  );
  // The break alert of the watched branches (024 US1): status bar item, activity bar badge on the
  // Worktrees view, one modal per break. The store is shared with the sidebar areas (T009), which
  // switch their own interest on it.
  // The run step reads (a minute per going run) are shared by the branch runs and the PR runs.
  const activeRunsLoader = new ActiveRunsLoader();
  // API-BLD-8, the project's PR builds: read once per idle interval for the PR runs (through the
  // shared fetch, kind PROJECT_BUILDS_KIND) and for the team's CI state, which takes the answer
  // held when its window is covered (no second read).
  let projectBuildsHeld:
    | { key: string; minTime: string; top: number; at: number; answer: CiBuild[] }
    | undefined;
  const projectBuilds = async (
    org: string,
    project: string,
    minTime: string,
    top: number,
  ): Promise<CiBuild[]> => {
    const key = `${org}/${project}`.toLowerCase();
    const ttl = Math.max(ciSettings().idlePollIntervalSeconds, 1) * 1000;
    const held = projectBuildsHeld;
    if (held && held.key === key && Date.now() - held.at < ttl && held.top >= top) {
      // A page cut by `top` only covers back to its oldest build
      const cut = held.answer.length >= held.top;
      const oldest = Math.min(
        ...held.answer.map((b) => Date.parse(b.queueTime ?? "")).filter((t) => !Number.isNaN(t)),
      );
      const from = cut && Number.isFinite(oldest) ? oldest : Date.parse(held.minTime);
      if (from <= Date.parse(minTime))
        return held.answer.filter((b) => !b.queueTime || b.queueTime >= minTime).slice(0, top);
    }
    const answer = (await withFeature("pull requests", () =>
      projectPrBuilds(gateway, org, project, minTime, top),
    )) as CiBuild[];
    projectBuildsHeld = { key, minTime, top, at: Date.now(), answer };
    return answer;
  };
  const branchRuns = new BranchRunsStore({
    layer: dataLayerFor,
    loader: activeRunsLoader,
    fetch: shared.fetch,
    builds: (org, project, repoId, ref, minTime, top) =>
      withFeature("branchRuns", () =>
        branchBuilds(gateway, org, project, repoId, ref, minTime, top),
      ),
    timeline: (org, project, id) =>
      withFeature("branchRuns", () => buildTimeline(gateway, org, project, id)),
    commits: (org, project, repoId, branch, from, to) =>
      withFeature("branchRuns", () =>
        branchCommits(gateway, org, project, repoId, branch, from, to),
      ),
    disk: namedObject("branchRuns", diskCache),
  });
  const activityBadge = new ActivityBadge({ set: (b) => worktreesView.setBadge(b) });
  // 025: "N to fix" beside the other items, and +1 per item with alerts on the badge.
  const rulesStatusBar = new RulesStatusBar(activityBadge);
  context.subscriptions.push(rulesStatusBar);
  const branchAlert = new BranchAlert({
    state: context.globalState,
    badge: activityBadge,
    alertOn: () => ciSettings().baseBranchAlert,
    itemOn: () => ciSettings().showInStatusBar,
    me: () => {
      const me = connection.ready?.me;
      return me ? [me.displayName, me.uniqueName] : [];
    },
    pullRequestUrl: (repo, id) => {
      const c = connection.ready?.connection;
      return c
        ? `https://dev.azure.com/${encodeURIComponent(c.org)}/${encodeURIComponent(c.project)}/_git/${encodeURIComponent(repo.name)}/pullrequest/${String(id)}`
        : undefined;
    },
    open: (url) => vscode.env.openExternal(vscode.Uri.parse(url)),
  });
  const branchWatch = new BranchWatch({
    store: branchRuns,
    connection: () => connection.ready?.connection,
    repositories: (org, project) =>
      withFeature("branchRuns", () => repositories(gateway, org, project)),
    onConnection: (l) => connection.onDidChange(() => l()),
  });
  registerCiCommands(context, {
    whatBroke: () => branchAlert.firstUrl(),
    open: (url) => vscode.env.openExternal(vscode.Uri.parse(url)),
    hidden: () => void branchWatch.refresh(),
    ciGroups: () => ciStatusBar.groups(),
  });
  // The sidebar areas (T009) share the store; `hidden` redraws them through the config listener.
  // The CI runs of the user's PRs (024 US2): the idle read is the project builds read above; the
  // tests, coverage and failure cause of a finished run come from `runDetails` (once per run).
  const runDetails = new RunDetailsReader(
    named("branchRuns", {
      testRuns: (org, project, id) => testRuns(gateway, org, project, id),
      runStatistics: (org, project, id) => runStatistics(gateway, org, project, id),
      failedTest: (org, project, id) => firstFailedTest(gateway, org, project, id),
      coverage: (org, project, id) => coverageSummary(gateway, org, project, id),
      timeline: (org, project, id) => buildTimeline(gateway, org, project, id),
    }),
  );
  // Coverage of the green runs and the failure cause of the red ones, for the areas.
  const branchExtras = new BranchRunExtras({
    coverage: (org, project, id) =>
      withDefaultFeature("branchRuns", () => coverageCounts(gateway, org, project, id)),
    enrich: (c, runs) => runDetails.enrich(c, runs),
  });
  view.setBranchRunsStore(branchRuns, {
    userId: () => connection.ready?.me.id,
    details: (s) => branchExtras.details(s),
    coverage: (s) => branchExtras.coverage(s),
  });
  branchExtras.update(connection.ready?.connection, branchRuns.snapshots);
  context.subscriptions.push(
    branchExtras,
    branchExtras.onDidChange(() => view.refreshAreas()),
    branchRuns.onDidChange((snapshots) =>
      branchExtras.update(connection.ready?.connection, snapshots),
    ),
    connection.onDidChange(() => branchExtras.clear()),
    activityBadge,
    branchAlert,
    branchWatch,
    branchRuns.onDidChange((snapshots) => void branchAlert.update(snapshots)),
  );
  // 052 FR-010, FR-011: each poll's events, routed by `romeo-azdo.pullRequests.alerts`, to the
  // notifier and to the activity badge (one line per PR); a dismiss or open redraws the badge.
  const prUrl = (key: string): string | undefined => {
    const c = connection.ready?.connection;
    const [repoId, id] = key.split("/");
    return c
      ? `https://dev.azure.com/${encodeURIComponent(c.org)}/${encodeURIComponent(c.project)}/_git/${encodeURIComponent(repoId ?? "")}/pullrequest/${id ?? ""}`
      : undefined;
  };
  /** The source branch of the PRs of the last poll, for "delete branch" after a merge. */
  const prBranches = new Map<string, { repoId: string; branch: string }>();
  /** The model and the task types of the project of the linked items last read (the buttons' hooks are sync). */
  let offerModel: Awaited<ReturnType<typeof processes.processModel>> | undefined;
  let offerTaskTypes: readonly string[] = [];
  const offerState = (type: string, state: string) =>
    offerModel ? stateInfo(offerModel, type, state) : undefined;
  const prNotifier = new PrNotifier({
    ui: {
      show: (text, buttons) => vscode.window.showInformationMessage(text, ...buttons),
      pick: (items, title) => vscode.window.showQuickPick(items, { title }),
    },
    open: async (key) => {
      prEvents.opened(key);
      const url = prUrl(key);
      if (url) await vscode.env.openExternal(vscode.Uri.parse(url));
    },
    ...prActions({
      command: (id, ...args) => vscode.commands.executeCommand(id, ...args),
      checkout: (key) =>
        vscode.commands.executeCommand("romeo-azdo.reviewPullRequest", {
          adoKind: "pullRequest",
          adoKey: key,
        }),
      linkedItemIds: async (key) => {
        const c = connection.ready?.connection;
        const [repoId, id] = key.split("/");
        if (!c || !repoId || !id) return [];
        return withFeature("pull requests", () =>
          pullRequestWorkItemIds(gateway, c.org, repoId, Number(id)),
        );
      },
      readItems: async (ids) => {
        const c = connection.ready?.connection;
        if (!c) return [];
        const reader = readerFor(c.org, gateway);
        await withFeature("pull requests", () =>
          reader.want(ids, ["System.WorkItemType", "System.State"], { feature: "pull requests" }),
        );
        offerModel = await processes.processModel({
          org: c.org,
          project: c.project,
          templateTypeId: c.templateTypeId,
        });
        const s = myWork.state;
        offerTaskTypes =
          s.kind === "ready"
            ? [...(s.data.backlogs?.values() ?? [])].flatMap(
                (b) => b?.levels.find((l) => l.kind === "task")?.types ?? [],
              )
            : [];
        return ids.flatMap((id) => {
          const row = reader.collections.workItems.get(workItemKey(c.org, id));
          const text = (f: string) => (typeof row?.fields[f] === "string" ? row.fields[f] : "");
          return row
            ? [
                {
                  id,
                  type: text("System.WorkItemType") as string,
                  state: text("System.State") as string,
                  rev: row.rev,
                },
              ]
            : [];
        });
      },
      model: {
        typeCategory: (type) =>
          offerTaskTypes.some((t) => t.toLowerCase() === type.toLowerCase())
            ? TASK_CATEGORY
            : undefined,
        stateCategory: (type, state) => offerState(type, state)?.category,
        firstCompletedState: (type) =>
          offerModel
            ? typeInfo(offerModel, type)?.states.find((s) => s.category === "Completed")?.name
            : undefined,
      },
      setState: async (id, state) => {
        const c = connection.ready?.connection;
        if (!c) throw new Error("Not connected.");
        // The writer tests the revision of the row the layer holds (read just before).
        const out = await writerOf(c.org).write({
          id,
          ops: [{ op: "add", path: "/fields/System.State", value: state }],
        });
        if (!out.ok) throw new Error(out.reason);
      },
      deleteBranch: async (key) => {
        const b = prBranches.get(key);
        if (!b || !flowDeps.branch) throw new Error("the branch is not known");
        await deleteBranchesFlow(flowDeps.branch, b);
      },
      openTask: (id) => detailsPanels.open(id),
      message: (text) => void vscode.window.showInformationMessage(text),
    }),
  });
  const EMPTY_SIGNALS = { events: [], states: [] };
  /** The last poll's results: the badge is drawn again from them on a dismiss, an open or a setting change. */
  let lastPoll: readonly PrPollResult[] = [];
  let prBadgeKeys: ReadonlySet<string> = new Set();
  const drawPrBadge = () => {
    const now = lastPoll.map((r) => ({ ...r, card: prEvents.signalsOf(r.key) ?? EMPTY_SIGNALS }));
    const { badge } = pollAlerts(now, prAlertsSettings());
    prBadgeKeys = new Set(badge.map((b) => b.prKey.toLowerCase()));
    activityBadge.set(
      "prs",
      badge.length,
      badge.map((b) => b.line),
    );
  };
  const prStatusBar = new PrStatusBar();
  context.subscriptions.push(
    prStatusBar,
    prEvents.onDidPoll(async (results) => {
      prStatusBar.update(results);
      for (const r of results) {
        const m = /^refs\/heads\/(.+)$/.exec(r.pr.sourceRefName);
        if (m?.[1]) prBranches.set(r.key, { repoId: r.pr.repository.id, branch: m[1] });
      }
      const repos = (await git.workspaceRepos().catch(() => undefined)) ?? [];
      const c = connection.ready?.connection;
      const out = pollAlerts(results, prAlertsSettings(), {
        inOpenRepo: (repo) =>
          repos.some(
            (t) =>
              t.org.toLowerCase() === c?.org.toLowerCase() &&
              t.repo.toLowerCase() === repo.name.toLowerCase(),
          ),
      });
      lastPoll = results;
      drawPrBadge();
      render();
      void prNotifier.notify(
        out.notifications.map((n) =>
          n.kind === "merged" ? { ...n, deletable: prBranches.has(n.prKey) } : n,
        ),
      );
    }),
    prEvents.onDidDigest(
      ({ digest, results }) =>
        void prNotifier.digest(digestItems(digest, results, prAlertsSettings())),
    ),
    prEvents.onDidChange(() => {
      drawPrBadge();
      render();
    }),
  );
  const prRunsStore = new PrRunsStore({
    layer: dataLayerFor,
    fetch: shared.fetch,
    loader: activeRunsLoader,
    projectBuilds,
    prBuilds: (org, project, id) =>
      withFeature("pull requests", () => prBuilds(gateway, org, project, id)) as Promise<CiBuild[]>,
    buildsByIds: (org, project, ids) =>
      withFeature("pull requests", () => buildsByIds(gateway, org, project, ids)),
    succeededBuilds: (org, project, defs, top) =>
      withFeature("pull requests", () => succeededPrBuilds(gateway, org, project, defs, top)),
    timeline: (org, project, id) =>
      withFeature("pull requests", () => buildTimeline(gateway, org, project, id)),
    manualBuilds: (org, project, minTime, top) =>
      withFeature("pull requests", () => manualBuilds(gateway, org, project, minTime, top)),
    pushBuilds: (org, project, minTime, top) =>
      withFeature("pull requests", () => pushBuilds(gateway, org, project, minTime, top)),
    settings: () => ciSettings(),
    details: async (runs) => {
      const c = connection.ready?.connection;
      return c ? runDetails.enrich(c, runs) : runs;
    },
  });
  const prFactById = (id: number) => {
    const { mine, linked } = pullRequests.value;
    const { waiting } = sidebar.inputs.reviews;
    return [
      ...(mine.status === "known" ? mine.value : []),
      ...(linked.status === "known" ? Object.values(linked.value) : []),
      ...(waiting.status === "known" ? waiting.value.map((r) => r.pr) : []),
    ].find((f) => f.id === id);
  };
  const prWebUrl = (repoName: string, id: number): string | undefined => {
    const c = connection.ready?.connection;
    return c
      ? `https://dev.azure.com/${encodeURIComponent(c.org)}/${encodeURIComponent(c.project)}/_git/${encodeURIComponent(repoName)}/pullrequest/${String(id)}`
      : undefined;
  };
  const followedOf = (f: {
    id: number;
    title: string;
    sourceBranch: string;
    repoName: string;
  }): FollowedPullRequest => {
    const webUrl = prWebUrl(f.repoName, f.id);
    return {
      id: f.id,
      title: f.title,
      sourceRefName: `refs/heads/${f.sourceBranch}`,
      ...(webUrl ? { webUrl } : {}),
    };
  };
  /** What the PR runs store follows: the user's PRs, those linked to the cards, those to review. */
  const syncPrRuns = () => {
    const ready = connection.ready;
    const { mine, linked } = pullRequests.value;
    const { waiting } = sidebar.inputs.reviews;
    if (!ready || mine.status !== "known") {
      void prRunsStore.setInput(undefined);
      return;
    }
    const own = mine.value.filter((f) => f.status === "active");
    void prRunsStore.setInput({
      connection: { org: ready.connection.org, project: ready.connection.project },
      meId: ready.me.id,
      linkedIds: [
        ...(linked.status === "known" ? Object.values(linked.value).map((f) => f.id) : []),
        ...own.map((f) => f.id),
      ],
      own: own.map(followedOf),
      completed: mine.value.filter((f) => f.status === "completed").map(followedOf),
      stepIds: new Set([
        ...own.map((f) => f.id),
        ...(waiting.status === "known" ? waiting.value.map((r) => r.pr.id) : []),
      ]),
    });
  };
  const ciStatusBar = new CiStatusBar({
    store: prRunsStore,
    pullRequest: (id) => {
      const f = prFactById(id);
      if (!f) return undefined;
      const webUrl = prWebUrl(f.repoName, id);
      return {
        title: f.title,
        sourceRefName: `refs/heads/${f.sourceBranch}`,
        ...(webUrl ? { webUrl } : {}),
      };
    },
    currentBranch: () => (gitState.state.kind === "repository" ? gitState.state.branch : undefined),
    onDidChangeBranch: (l) => gitState.onDidChange(() => l()),
    enabled: () => ciSettings().showInStatusBar,
  });
  const runNotifications = new RunNotifications({
    state: context.globalState,
    enabled: () => ciSettings().notifyOnFinish,
    records: new CoverageRecordsStore(context.globalState),
    scope: () => {
      const c = connection.ready?.connection;
      return c ? `${c.org}/${c.project}`.toLowerCase() : undefined;
    },
    isMine: (id) => prFactById(id)?.mine === true,
    title: (id) => prFactById(id)?.title,
    workItems: (id) => {
      return (prFactById(id)?.workItemIds ?? []).map((wid) => ({ id: wid }));
    },
    thresholds: coverageThresholds,
    ui: {
      show: (text, warning, buttons) =>
        warning
          ? vscode.window.showWarningMessage(text, ...buttons)
          : vscode.window.showInformationMessage(text, ...buttons),
      open: (url) => vscode.env.openExternal(vscode.Uri.parse(url)),
    },
  });
  context.subscriptions.push(
    prRunsStore,
    ciStatusBar,
    prRunsStore.onDidFinish((list) => void runNotifications.handle(list)),
    pullRequests.onDidChange(syncPrRuns),
    connection.onDidChange(syncPrRuns),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (affectsCi(e)) prRunsStore.reschedule();
    }),
  );
  // The Sprint timeline (014): one tab; its store reads only while the tab is shown. The
  // controller builds the view model from the stores above and routes the page's messages.
  const timelineTeams = new Map<string, LoadedTeam>();
  const loadTeams = async (): Promise<Team[]> => {
    const c = connection.ready?.connection;
    if (!c) return [];
    const key = { org: c.org, project: c.project, projectId: c.projectId };
    const refs = await teams.followedTeams(key, followedTeams(c.org, c.project));
    const mine = new Set((await teams.myTeams(key)).map((t) => t.id));
    const loaded = await Promise.all(refs.map((r) => teams.team(key, r, mine.has(r.id))));
    for (const l of loaded) timelineTeams.set(l.team.id, l);
    return loaded.map((l) => l.team);
  };
  const filterFields = new FilterFieldsStore(context.globalState);
  const timelineStore = new TimelineStore({
    connection: () => connection.ready?.connection,
    iterations: async () =>
      (await loadTeams()).flatMap((team) =>
        team.sprints.map((sp) => ({
          id: sp.id,
          name: sp.name,
          team: team.name,
          ...(sp.start ? { start: sp.start } : {}),
          ...(sp.finish ? { finish: sp.finish } : {}),
          current: sp.id === team.current?.id,
        })),
      ),
    storage: context.workspaceState,
    updates: (org, project, id) =>
      withDefaultFeature("sprintTimeline", () => workItemUpdates(gateway, org, project, id)),
    disk: namedObject("sprintTimeline", diskCache),
    pr: named("sprintTimeline", {
      threads: (org, repoId, id) => pullRequestThreads(gateway, org, repoId, id),
      iterations: (org, repoId, id) => pullRequestIterations(gateway, org, repoId, id),
      builds: (org, project, id) => prBuilds(gateway, org, project, id),
      commits: (org, repoId, id) => pullRequestCommits(gateway, org, repoId, id),
    }),
  });
  // The people of the whole-team views (015): the two settings, the scope and the members of the
  // teams, read only while Whole team is shown (the controller asks, SC-003).
  const teamPeople = new TeamPeopleStore({
    settings: teamPeopleSettings(),
    storage: context.globalState,
    org: () => connection.ready?.connection.org,
    readMembers: (org, projectId, teamId) =>
      withDefaultFeature("teamView", () => teamMembers(gateway, org, projectId, teamId)),
  });
  // The work of the people chosen (015 US2): loads only while the tab is shown and in Whole team.
  // `userRevision` changes when 004's list was read again (the attempt key, FR-007).
  let userRevision = 0;
  let listPrint: string | undefined;
  const otherBacklogs = new Map<string, TeamBacklogModel | undefined>();
  const teamWork = new TeamWorkStore({
    people: teamPeople,
    context: () => timelineController.teamContext(),
    shown: () => timelinePanel.visible && connection.ready !== undefined,
    ownIds: () => {
      const s = myWork.state;
      return s.kind === "ready" ? ownItemIds(allCards(s.data.list)) : new Set<number>();
    },
    held: (id) => myWork.heldItem(id),
    active: () => {
      const a = pullRequests.active;
      return a.status === "known" ? a.value : undefined;
    },
    query: (org, project, wiql) =>
      withDefaultFeature("teamView", () => queryIds(gateway, org, project, wiql, {})),
    reader: (org) => readerFor(org, gateway),
    listPrs: (org, project, criteria) =>
      withDefaultFeature("teamView", () => projectPullRequests(gateway, org, project, criteria)),
    prById: (org, id) => withDefaultFeature("teamView", () => pullRequestById(gateway, org, id)),
    builds: (org, project, minTime, top) =>
      withDefaultFeature("teamView", () => projectBuilds(org, project, minTime, top)),
    threads: (org, repoId, id) =>
      withDefaultFeature("teamView", () => pullRequestThreads(gateway, org, repoId, id)),
  });
  // The days off of the current sprint of the teams drawn (015 US4): the Capacity and the team
  // days off, one hour, read only while the timeline is shown (the controller asks).
  const daysOff = new DaysOffStore({
    org: () => connection.ready?.connection.org,
    capacity: (org, projectId, teamId, sprintId) =>
      teamCapacity(gateway, org, projectId, teamId, sprintId),
    teamDaysOff: (org, projectId, teamId, sprintId) =>
      teamDaysOff(gateway, org, projectId, teamId, sprintId),
    disk: namedObject("sprintTimeline", diskCache),
  });
  const timelineController = new TimelineController({
    avatars: avatarStore,
    store: timelineStore,
    people: teamPeople,
    work: teamWork,
    daysOff,
    workBase: () => {
      const ready = connection.ready;
      const state = myWork.state;
      if (!ready || state.kind !== "ready") return undefined;
      return {
        org: ready.connection.org,
        project: ready.connection.project,
        projectId: ready.connection.projectId,
        user: { id: ready.me.id, uniqueName: ready.me.uniqueName },
        userRevision,
        process: state.data.process,
        backlogs: new Map([...otherBacklogs, ...(state.data.backlogs ?? [])]),
      };
    },
    // The teams the picker offers: the sidebar's (003), else the user's own (API-TEAM-1).
    offeredTeams: async () => {
      const c = connection.ready?.connection;
      if (!c) return [];
      const key = { org: c.org, project: c.project, projectId: c.projectId };
      const refs = await teams.followedTeams(key, followedTeams(c.org, c.project));
      return refs.map((r) => ({ id: r.id, name: r.name, projectId: r.projectId ?? c.projectId }));
    },
    user: () => {
      const me = connection.ready?.me;
      return me ? { id: me.id, uniqueName: me.uniqueName } : undefined;
    },
    connected: () => connection.ready !== undefined,
    visible: () => timelinePanel.visible,
    update: () => timelinePanel.update(),
    current: () => {
      const state = myWork.state;
      const ready = connection.ready;
      if (state.kind !== "ready" || !ready) return undefined;
      return {
        list: state.data.list,
        groups: state.data.groups,
        process: state.data.process,
        meId: ready.me.id,
        project: ready.connection.project,
        item: (id) => myWork.heldItem(id)?.item,
      };
    },
    teams: loadTeams,
    clearTeams: () => teams.clear(),
    reloadCurrent: () => reloadList(true),
    otherIterations: (groups) =>
      withDefaultFeature("sprintTimeline", async () => {
        const ready = connection.ready;
        if (!ready) return { list: { groups: [] }, items: new Map() };
        const { org, project, templateTypeId } = ready.connection;
        const ref = { org, project, templateTypeId };
        const backlogs = new Map<string, TeamBacklogModel | undefined>();
        await Promise.all(
          groups
            .flatMap((g) => g.teams)
            .map(async (t) => {
              if (backlogs.has(t.id)) return;
              const backlog = await processes.teamBacklog(
                ref,
                t.id,
                timelineTeams.get(t.id)?.settings,
              );
              backlogs.set(t.id, backlog);
              otherBacklogs.set(t.id, backlog);
            }),
        );
        return loadIterationItems(
          {
            meId: ready.me.id,
            process: await processes.processModel(ref),
            resolvedCountsAsDone: resolvedCountsAsDone(),
            backlogs,
            query: (wiql) =>
              withDefaultFeature("sprintTimeline", () => queryIds(gateway, org, project, wiql, {})),
            reader: readerFor(org, gateway),
          },
          groups,
        );
      }),
    facts: () => ({
      pullRequests: sidebar.inputs.pullRequests,
      reviews: sidebar.inputs.reviews,
      branches: sidebar.inputs.branches,
    }),
    checkout: (key) =>
      vscode.commands.executeCommand("romeo-azdo.reviewPullRequest", {
        adoKind: "pullRequest",
        adoKey: key,
      }),
    settings: timelineSettings,
    stopReviewed: () => pullRequests.forgetReviewedSince(),
    reviewed: async (since) => {
      const ready = connection.ready;
      if (!ready) return undefined;
      const { org, project, projectId } = ready.connection;
      const got = await pullRequests.reviewedWithVotes(
        { org, project, projectId },
        ready.me.id,
        since,
      );
      return got.status === "known" ? got.value : undefined;
    },
    teamColors: () => teamPalette(),
    resolvedCountsAsDone,
    reviewOverdueDays,
    reviewDueSoonHours,
    includeOptional: () => prOptions().includeOptional,
    saveOption: (name, value) =>
      vscode.workspace
        .getConfiguration("romeo-azdo")
        .update(`timeline.${name}`, value, vscode.ConfigurationTarget.Global),
    storage: context.workspaceState,
    openItem: (id) => detailsPanels.open(id),
    fields: {
      store: filterFields,
      catalogue: namedObject("sprintTimeline", new FieldCatalogue(gateway)),
      post: (m) => timelinePanel.fields(m),
    },
    answer: (key) => pullRequests.answerOf(key),
    openPr: (pr) => {
      const c = connection.ready?.connection;
      if (!c) return;
      const url = `https://dev.azure.com/${encodeURIComponent(c.org)}/${encodeURIComponent(c.project)}/_git/${encodeURIComponent(pr.repoName)}/pullrequest/${pr.id}`;
      void vscode.env.openExternal(vscode.Uri.parse(url));
    },
    // The task's one linked branch on the server, else the checked-out branch of this window.
    createPr: (branch) =>
      flowDeps.pr &&
      (branch
        ? createPullRequestForBranch(flowDeps.pr, branch)
        : createPullRequestFlow(flowDeps.pr)),
  });
  // The lanes of the watched branches under the timeline's rows (024 US3): the current sprint from
  // the branch runs store, a past one read once and kept on disk.
  const branchLanes = new BranchLanes({
    connection: () => {
      const c = connection.ready?.connection;
      return c ? { org: c.org, project: c.project } : undefined;
    },
    snapshots: () => branchRuns.snapshots,
    watched: () => branchWatch.watched(),
    ignoredPipelines: () => ciSettings().baseBranchIgnoredPipelines,
    builds: (org, project, repoId, ref, minTime, top, maxTime) =>
      withFeature("branchRuns", () =>
        branchBuilds(gateway, org, project, repoId, ref, minTime, top, maxTime),
      ),
    commits: (org, project, repoId, branch, from, to) =>
      withFeature("branchRuns", () =>
        branchCommits(gateway, org, project, repoId, branch, from, to),
      ),
    disk: namedObject("branchRuns", diskCache),
  });
  const timelinePanel = new TimelinePanel({
    createPanel: createTimelinePanel(context.extensionUri, avatars),
    branchLanes: (model) => branchLanes.lanes(model.axis),
    // One width per user and machine, for both densities.
    labelWidth: {
      get: () => context.globalState.get(TIMELINE_LABEL_WIDTH_KEY),
      set: (w) => void context.globalState.update(TIMELINE_LABEL_WIDTH_KEY, w),
    },
    model: () => timelineController.model(),
    measures: viewMeasures,
    menuFlags: (model) => {
      const items = timelineItems(model);
      const ids = new Set(items.map((i) => i.id));
      const changed = timelineIds === undefined || !sameIds(timelineIds, ids);
      timelineIds = ids;
      // The sidebar and Details offer "Open in Sprint timeline" for these: they draw again.
      if (changed)
        queueMicrotask(() => {
          renderSidebar();
          detailsPanels.update();
        });
      const list = myWork.state;
      const backlogs = list.kind === "ready" ? list.data.backlogs : undefined;
      const cards = new Map(
        list.kind === "ready" ? allCards(list.data.list).map((c) => [c.id, c]) : [],
      );
      return timelineMenuFlags(
        model,
        backlogs ? [...backlogs.values()].find((b) => b !== undefined) : undefined,
        menuView(),
        (id) => cards.get(id)?.branchRefs,
      );
    },
    onMessage: (m) => void timelineController.handle(m),
  });
  let peopleOrg: string | undefined;
  let peopleWhere: string | undefined;
  context.subscriptions.push(
    timelinePanel,
    // The lanes of the watched branches: read while the timeline is shown, redrawn as they arrive.
    branchLanes.onDidChange(() => timelinePanel.updateLanes()),
    branchRuns.onDidChange(() => timelinePanel.isOpen && timelinePanel.updateLanes()),
    branchWatch.onDidChangeWatched(() => timelinePanel.isOpen && timelinePanel.updateLanes()),
    timelinePanel.onDidChangeVisible((v) => {
      branchRuns.setInterest("lanes", v);
      if (v) void branchWatch.refresh();
      timelineStore.setVisible(v);
      timelineController.visibilityChanged();
    }),
    // The scope, the people or their members changed: the page draws them.
    teamPeople.onDidChange(() => timelinePanel.isOpen && timelinePanel.update()),
    // The people's work loading, loaded or failed: the page draws it.
    teamWork.onDidChange(() => timelinePanel.isOpen && timelinePanel.update()),
    // The days off arrived: the axis and the sections draw them.
    daysOff.onDidChange(() => timelinePanel.isOpen && timelinePanel.update()),
    // The user's own list was read again: the people's work is worth reading again (FR-007).
    myWork.onDidChange((s) => {
      if (s.kind === "idle" || s.kind === "loading") return;
      // Only a change of the list itself (ids or revisions) is worth a new load: a fast cycle
      // that found nothing commits a new `asOf` too, and must not reload the team (FR-007).
      if (s.kind === "ready" && s.stale === undefined) {
        const print = listFingerprint(allCards(s.data.list));
        if (print !== listPrint) {
          listPrint = print;
          userRevision++;
        }
      }
      // A Refresh waits for the user's reload: its one load starts when that ends, in any way.
      teamWork.release();
    }),
    // Another organization or project, or signed out: what the old one held goes at once.
    connection.onDidChange(() => {
      const c = connection.ready?.connection;
      const org = c?.org.toLowerCase();
      const where = c ? `${org}/${c.project.toLowerCase()}` : undefined;
      if (!c) teamWork.release();
      branchLanes.clear();
      if (org !== peopleOrg) {
        peopleOrg = org;
        timelineController.refreshPeople();
      }
      if (where !== peopleWhere) {
        peopleWhere = where;
        teamWork.clear();
      }
    }),
    timelineStore.onDidChange((c) => timelineController.storeChanged(c.kind)),
    myWork.onDidChange(() => timelinePanel.isOpen && timelineController.sourceChanged()),
    sidebar.onDidChange(() => timelinePanel.isOpen && timelineController.sourceChanged()),
    vscode.workspace.onDidChangeConfiguration((e) => {
      // A hand edit of the people or teams (our own writes are ignored by the store).
      if (affectsTeamPeople(e)) teamPeople.settingsChanged();
      if (
        e.affectsConfiguration("romeo-azdo.teams.colors") ||
        e.affectsConfiguration("romeo-azdo.reviews.includeOptional")
      )
        timelinePanel.update();
      if (affectsWorkingHours(e)) timelinePanel.update();
      if (!affectsTimeline(e)) return;
      // The page's own zoom write comes back as a change: the page draws it already.
      const zoom = e.affectsConfiguration("romeo-azdo.timeline.zoom");
      const others = [
        "completionColour",
        "zoomModifier",
        "density",
        "groupCompleted",
        "eventsAlwaysVisible",
        "showWeekends",
        "asleepAfterDays",
        "mergeSprints",
        "showReviews",
      ].some((n) => e.affectsConfiguration(`romeo-azdo.timeline.${n}`));
      if (!timelineController.isOwnZoomEcho({ zoom, others })) timelinePanel.update();
    }),
  );
  registerTimelineCommand(context, { panel: timelinePanel });
  // The user's calendar (061). Nothing is downloaded here: the Capacity planner asks for reads.
  const calendarStore = new CalendarStore({
    secrets: context.secrets,
    download: (link) => downloadCalendar(link, { log: gateway.log }),
    dailyTargetHours: () => {
      const c = connection.ready?.connection;
      return defaultHoursPerDay(
        c ? readCapacitySettings(plannerCapacitySetting(), `${c.org}/${c.project}`) : undefined,
      );
    },
  });
  const setCalendarContext = () =>
    void calendarStore
      .state()
      .then(({ connected }) =>
        vscode.commands.executeCommand("setContext", CALENDAR_CONNECTED, connected),
      );
  setCalendarContext();
  context.subscriptions.push(calendarStore, calendarStore.onDidChange(setCalendarContext));
  registerCalendarCommands(context, { store: calendarStore });
  // The Release planner (032): one tab; its store reads only while the tab is shown. The page's
  // feature messages are wired in T013 (plan on ready, release, options, colours, open) and chat C.
  const plannerStore = new PlannerStore({
    gateway,
    filterFields,
    teams,
    process: processes,
    connection: () => connection.ready?.connection,
    settings: plannerSettings,
    capacity: plannerCapacitySetting,
    activityCapacity: plannerActivityCapacity,
    projectFields: (org, project) =>
      withFeature("releasePlanner", () => readProjectFields(gateway, org, project)),
    followed: () => {
      const c = connection.ready?.connection;
      return c ? followedTeams(c.org, c.project) : undefined;
    },
    storage: context.workspaceState,
    disk: namedObject("releasePlanner", diskCache),
  });
  // The planner panel whose write the writer is running (035): its dialog and refusals go there.
  let writeFrom: "release" | "capacity" = "release";
  // The dialogs, a refusal and `moved` go to the panel that asked; the progress, the pending marks, the changes
  // and the closing of a dialog to both.
  const postFromWrite = (m: PlannerHostMessage): void => {
    // `moved` comes after the write: the other panel may have been refused meanwhile, so the writer's owner counts.
    if (m.type === "moved") (dialogs.current === "capacity" ? capacityPanel : plannerPanel).send(m);
    else if (
      ((m.type === "moveDialog" || m.type === "sprintDialog") && m.dialog !== null) ||
      m.type === "error" ||
      m.type === "linkOffers"
    )
      (writeFrom === "capacity" ? capacityPanel : plannerPanel).send(m);
    else for (const panel of [plannerPanel, capacityPanel]) panel.send(m);
  };
  const plannerProcess = async () => {
    const c = connection.ready?.connection;
    if (!c) throw new Error("Not connected.");
    return withDefaultFeature("releasePlanner", () =>
      processes.processModel({
        org: c.org,
        project: c.project,
        templateTypeId: c.templateTypeId,
      }),
    );
  };
  // The date lines of a move (033/FR-003, 041/FR-013): children read by the store.
  const plannerDates = {
    gateway,
    readMissing: (ids: readonly number[]) => plannerStore.readMissingChildren(ids),
    childrenRead: (id: number) => plannerStore.childrenRead(id),
  };
  // The page's writes (drop, confirm, cancel, undo): one at a time; the host checks every drop again.
  const plannerWriter = new PlannerWriter({
    gateway,
    writer: writerOf,
    connection: () => connection.ready?.connection,
    plan: () => plannerStore.state.plan,
    process: plannerProcess,
    teamDays: async (name, sprintPath) => {
      const c = connection.ready?.connection;
      if (!c) return undefined;
      const k = { org: c.org, project: c.project, projectId: c.projectId };
      const ref = (await teams.allTeams(k)).find((t) => t.name === name);
      if (!ref) return undefined;
      const mine = (await teams.myTeams(k)).some((t) => t.id === ref.id);
      const { team } = await teams.team(k, ref, mine);
      const sprint = team.sprints.find((sp) => samePath(sp.path, sprintPath));
      const daysOff = sprint ? await teams.teamDaysOff(k, team, sprint.id) : [];
      return { workingDays: team.workingDays, daysOff };
    },
    dates: plannerDates,
    storage: context.globalState,
    // The capacity setting of the project and its estimate field (the setting's, else the Effort role's): assign and estimate writes (035).
    capacity: () => {
      const c = connection.ready?.connection;
      if (!c) return undefined;
      const cfg = readCapacitySettings(plannerCapacitySetting(), `${c.org}/${c.project}`);
      const estimateField = cfg.estimateField ?? plannerStore.state.plan?.effortField;
      return {
        ...(cfg.mode ? { mode: cfg.mode } : {}),
        ...(estimateField ? { estimateField } : {}),
      };
    },
    // The capacity line of the assign dialog (035/FR-015): the new person's meter in a sprint, from the reads the People board uses.
    meters: (person, team, sprintPath) => {
      const sprint = plannerStore.state.plan?.cadences
        .flatMap((c) => c.sprints)
        .find((sp) => sp.members.some((m) => m.team === team && samePath(m.path, sprintPath)));
      const capacity = plannerStore.capacity;
      if (!sprint || !capacity?.mode) return undefined;
      return personMeter(capacity, capacity.mode, [person], team, {
        path: sprintPath,
        start: sprint.start,
        end: sprint.end,
      }).meter;
    },
    estimateOf: (id) => plannerStore.capacity?.loads.find((l) => l.item.id === id)?.item.amount,
    personOf: (key) => plannerStore.personOf(key),
    reload: () => plannerStore.load(),
    applyLinkEdit: (edit) => plannerStore.applyLinkEdit(edit),
    post: postFromWrite,
    sprints: {
      openForMove: (move) => sprintCreator.openForMove(move),
      owns: (id) => sprintCreator.owns(id),
      undo: (id) => sprintCreator.undo(id),
    },
  });
  const dialogs = dialogOwner<"release" | "capacity">(plannerWriter);
  // Creating the projected sprints (040): the writer lends its busy flag and its change log.
  const sprintCreator = new SprintCreator({
    gateway,
    connection: () => connection.ready?.connection,
    plan: () => plannerStore.state.plan,
    teams: () => plannerStore.sprintTeams,
    writer: plannerWriter,
    forget: (ids) => {
      const c = connection.ready?.connection;
      if (c) teams.forget({ org: c.org, project: c.project, projectId: c.projectId }, ids);
      plannerStore.forgetIterations();
    },
    reload: () => plannerStore.load(),
    post: postFromWrite,
  });
  // Moving to another release (041): the Release planner's only, so its dialog and refusals go there, whoever
  // the writer works for; the progress, the pending marks and the changes go to both panels.
  const releaseMover = new ReleaseMover({
    gateway,
    connection: () => connection.ready?.connection,
    plan: () => plannerStore.state.plan,
    process: plannerProcess,
    writer: plannerWriter,
    dates: plannerDates,
    reload: () => plannerStore.load(),
    post: (m) => {
      if (m.type === "releaseDialog" || m.type === "releaseParts" || m.type === "error")
        plannerPanel.send(m);
      else for (const panel of [plannerPanel, capacityPanel]) panel.send(m);
    },
  });
  // Shared capacity (045): its writes are Team Sprint capacity writes, apart from the plan lock.
  const sharedCapacity = new SharedCapacity({
    base: () => plannerStore.sharedBase(),
    store: plannerStore.capacityStore,
    writer: new CapacityWriter(gateway, plannerStore.capacityStore),
    record: (group) => plannerWriter.record(group),
    group: (id) => plannerWriter.groupById(id),
    post: (m) => {
      plannerPanel.send(m);
      capacityPanel.send(m);
    },
    settings: plannerSharedSettings,
    // The written pages are held: the capacity is rebuilt from them, no reload (051/FR-016).
    afterWrite: () => plannerStore.rebuildCapacity(),
    // The members of the planner teams, for the people with no capacity entry yet (045/FR-004).
    members: async (k, id) => {
      const names: Record<string, string> = {};
      const photos: Record<string, string> = {};
      const list = await teams.teamMembers(k, { id, name: id });
      const members = list.flatMap(({ identity }) => {
        const key = personKey(identity);
        if (key && identity.displayName) names[key] = identity.displayName;
        const photo = descriptorOf(identity);
        if (key && photo) photos[key] = photo;
        return key ? [key] : [];
      });
      return { members, names, photos };
    },
  });
  // Convert team capacity between hours and days (048/FR-011): writes through the Shared capacity writer.
  registerConvertCapacityCommand(context, {
    connection,
    teams,
    processes,
    converter: new CapacityUnitConverter(
      gateway,
      plannerStore.capacityStore,
      new CapacityWriter(gateway, plannerStore.capacityStore),
    ),
    record: (group) => plannerWriter.record(group),
    afterWrite: () => {
      plannerStore.capacityStore.clear();
      plannerStore.rebuildCapacity();
      void plannerStore.load();
    },
    saveSettings: saveCapacitySettings,
    openChanges: () => {
      plannerPanel.open();
      plannerPanel.send({ type: "showChanges" });
    },
    canUndo: () => plannerStore.state.plan !== undefined,
  });
  // The Suggestions (043), the Release planner's only: its answers go there.
  /** The day work must end by in the release on screen (043/FR-010). */
  const workEndsBy = () => {
    const release = plannerStore.state.plan?.release;
    return release ? workEndDay(plannerWorkEndsBy(), releaseKeyOf(release)) : undefined;
  };
  const plannerSuggestions = new PlannerSuggestions({
    workEndsBy,
    plan: () => plannerStore.state.plan,
    capacity: () => plannerStore.capacity,
    capacityLoading: () => plannerStore.capacityLoading,
    capacityFailed: () => plannerStore.capacityFailed,
    writer: plannerWriter,
    family: () => plannerStore.suggestionFamily,
    preview: (edits) => plannerStore.preview(edits),
    post: (m) => plannerPanel.send(m),
    storage: context.globalState,
    hooks: {
      // As the card's own "Move to…" and "Split…" commands: only while editing, and a use of the lock.
      secondary: ({ type, featureId, target }) => {
        if (plannerPanel.use())
          void releaseMover.open(featureId, type === "split" ? "split" : "move", target);
      },
    },
  });
  const plannerFeatures = plannerFeatureHandler({
    store: plannerStore,
    writer: plannerWriter,
    shared: sharedCapacity,
    sprints: sprintCreator,
    releases: releaseMover,
    suggestions: plannerSuggestions,
    post: (m) => {
      plannerPanel.send(m);
      capacityPanel.send(m);
    },
    openCapacityPlanner: () => capacityPanel.open(),
    openGuide: (anchor) => {
      const url = guideUrl(
        (context.extension.packageJSON as { repository?: unknown }).repository,
        anchor,
      );
      if (url) void vscode.env.openExternal(vscode.Uri.parse(url));
    },
    pickRelease: pickPlannerRelease,
    setEpicColour: saveEpicColour,
    openItem: openPlannerItem,
    saveCapacity: (value) => {
      const c = connection.ready?.connection;
      return c ? saveCapacitySettings(`${c.org}/${c.project}`, value) : undefined;
    },
  });
  // The Release planner and the Capacity planner (035) are two panels of one store and one writer, each with its own
  // lock. Which of them asked for the capacity reads is kept apart: the store reads while either does.
  // The open Suggestions panel of the Release planner is a third reason (043/FR-017).
  const wantsCapacity = { release: false, capacity: false, suggestions: false };
  const capacityNeeded = (): boolean =>
    wantsCapacity.release || wantsCapacity.capacity || wantsCapacity.suggestions;
  // The user's days off from their calendar (061): the Capacity planner's only.
  const plannerCalendar: PlannerCalendar = {
    store: calendarStore,
    me: () => {
      const me = connection.ready?.me;
      return me ? personKey(me) : undefined;
    },
    connect: () => void vscode.commands.executeCommand(CONNECT_CALENDAR),
  };
  const newPlannerPanel = (createPanel: () => PlannerPanelLike, from: "release" | "capacity") =>
    new PlannerPanel({
      createPanel,
      ...(from === "capacity"
        ? { calendar: plannerCalendar }
        : { show: plannerStore, suggestions: () => plannerSuggestions.message(), workEndsBy }),
      measures: viewMeasures,
      plan: () => plannerStore.state.plan?.snapshot,
      loading: () => plannerStore.state.loading,
      error: () => plannerStore.state.error,
      footer: () => plannerFooter(plannerStore.state),
      options: () => plannerStore.options,
      unread: () => plannerStore.state.unread,
      capacity: () => plannerStore.capacity,
      filterFields: () => plannerStore.filterFields,
      capacityLoading: () => plannerStore.capacityLoading,
      changes: () => plannerWriter.changes(),
      dateFields: () => {
        const f = plannerStore.state.plan?.dateFields;
        return !!f && (!!f.start || !!f.target);
      },
      dateMismatches: () => plannerWriter.mismatches(),
      dateFieldProblems: () => plannerStore.state.plan?.dateFieldProblems,
      teamPalette: () => teamPalette(),
      workingHours,
      epicColours: () => {
        const chosen = plannerStore.state.plan?.epicColours;
        return chosen
          ? Object.fromEntries(
              Object.entries(chosen).filter((e): e is [string, string] => typeof e[1] === "string"),
            )
          : undefined;
      },
      lockAfterMinutes: plannerLockMinutes,
      onLocked: () => {
        // The sprint and release dialogs are only the Release planner's, whoever the writer works for (040, 041).
        if (from === "release") {
          sprintCreator.cancel();
          releaseMover.close();
        }
        dialogs.locked(from);
      },
      notice: (text) => void vscode.window.showInformationMessage(text),
      onMessage: (m: PlannerRouted) => {
        if (isWrite(m) || m.type === "cancelMove") writeFrom = from;
        if (isWrite(m)) dialogs.asked(from);
        if (m.type === "capacityNeeded") {
          wantsCapacity[from] = m.visible;
          plannerStore.setCapacityNeeded(capacityNeeded());
          return;
        }
        if (m.type === "suggestionsOpen") {
          wantsCapacity.suggestions = m.visible;
          plannerStore.setCapacityNeeded(capacityNeeded());
          plannerStore.setSuggestionsOpen(m.visible);
          return;
        }
        void plannerFeatures(m).catch(
          (e: unknown) =>
            void vscode.window.showErrorMessage(e instanceof Error ? e.message : String(e)),
        );
      },
    });
  const plannerPanel = newPlannerPanel(
    createPlannerPanel(context.extensionUri, avatars),
    "release",
  );
  const capacityPanel = newPlannerPanel(
    createCapacityPlannerPanel(context.extensionUri, avatars),
    "capacity",
  );
  const eitherVisible = (): boolean => plannerPanel.visible || capacityPanel.visible;
  context.subscriptions.push(
    plannerPanel,
    capacityPanel,
    plannerStore,
    plannerStore.onDidChange((c) => {
      for (const panel of [plannerPanel, capacityPanel]) {
        if (!panel.isOpen) continue;
        if (c.kind === "capacity") panel.sendCapacity();
        else if (c.kind === "capacityLoading") panel.sendCapacityLoading();
        else if (c.kind === "filterFields") panel.sendFilterFields();
        else if (c.kind !== "family") panel.update();
        if (c.kind === "capacity" || c.kind === "capacityLoading" || c.kind === "family")
          panel.sendSuggestions();
      }
    }),
    plannerPanel.onDidChangeVisible((v) => {
      if (!v) {
        wantsCapacity.release = false;
        wantsCapacity.suggestions = false;
        plannerStore.setSuggestionsOpen(false);
      }
      plannerStore.setVisible(eitherVisible());
      if (!v && eitherVisible()) plannerStore.setCapacityNeeded(capacityNeeded());
      if (v) void plannerStore.returned(); // a tab brought back reads what changed (PLANNER-187)
    }),
    capacityPanel.onDidChangeVisible((v) => {
      if (!v) wantsCapacity.capacity = false;
      plannerStore.setVisible(eitherVisible());
      if (!v && eitherVisible()) plannerStore.setCapacityNeeded(capacityNeeded());
      if (v) void plannerStore.returned();
    }),
    vscode.window.onDidChangeWindowState((s) => {
      if (s.focused && eitherVisible()) void plannerStore.returned();
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      // The target line and the repeat key (045/FR-021): the screen gets its data again.
      if (e.affectsConfiguration("romeo-azdo.planner.repeatModifier"))
        void sharedCapacity.settingsChanged();
      if (affectsWorkingHours(e)) for (const panel of [plannerPanel, capacityPanel]) panel.update();
      // Only the Release planner marks it: the plan is not read again (043/FR-010).
      const workEnds = e.affectsConfiguration("romeo-azdo.planner.workEndsBy");
      if (workEnds) plannerPanel.update();
      if (affectsPlanner(e) && eitherVisible()) {
        if (e.affectsConfiguration("romeo-azdo.planner.dateFields")) plannerStore.rebuild();
        else if (
          e.affectsConfiguration("romeo-azdo.planner.capacity") ||
          e.affectsConfiguration("romeo-azdo.planner.activityCapacity")
        )
          plannerStore.rebuildCapacity(); // no request for a hand edit (035/FR-005)
        else if (workEnds || e.affectsConfiguration("romeo-azdo.planner.repeatModifier")) return; // sent to the screen above: the plan itself is not read again
        else void plannerStore.refresh();
      }
    }),
  );
  registerPlannerCommand(context, { panel: plannerPanel });
  registerCapacityPlannerCommand(context, { panel: capacityPanel });
  registerPlannerLinkCommands(context, {
    items: () => plannerStore.state.plan?.model.items ?? [],
    editing: () => plannerPanel.isOpen && !plannerPanel.locked,
    write: (edit) => plannerWriter.writeLink(edit),
  });
  // Move to and Split into another release on a planner card (041/FR-001).
  registerPlannerReleaseCommands(context, {
    use: () => plannerPanel.use(),
    open: (id, mode) => releaseMover.open(id, mode),
  });
  // Assign to… on a planner card (035/FR-015, FR-019): people of the planner teams, ranked by the capacity reads.
  registerPlannerAssignCommand(context, {
    editing: () =>
      (plannerPanel.isOpen && !plannerPanel.locked) ||
      (capacityPanel.isOpen && !capacityPanel.locked),
    item: (id) => {
      const it = plannerStore.state.plan?.snapshot.items.find((i) => i.id === id);
      if (!it?.lane) return undefined;
      const activity = plannerStore.capacity?.itemActivities?.[String(id)];
      const estimate =
        it.effort ?? plannerStore.capacity?.loads.find((l) => l.item.id === id)?.item.amount;
      return {
        team: it.lane,
        sprint: it.iterationPath,
        ...(activity ? { activity } : {}),
        ...(estimate === undefined ? {} : { estimate }),
      };
    },
    capacity: () => plannerStore.capacity,
    people: async () => {
      const c = connection.ready?.connection;
      if (!c) return [];
      const k = { org: c.org, project: c.project, projectId: c.projectId };
      const all = await teams.allTeams(k);
      const lists = await Promise.all(
        (plannerStore.state.plan?.teams ?? []).map(async (name) => {
          const ref = all.find((t) => t.name === name);
          if (!ref) return [];
          return (await teams.teamMembers(k, ref)).map(({ identity }) => ({
            team: name,
            ...(identity.id ? { id: identity.id } : {}),
            signIn: identity.uniqueName ?? identity.displayName,
            name: identity.displayName,
          }));
        }),
      );
      return lists.flat();
    },
    assign: (ids, signIn) => {
      // The menu's card is on the unlocked panel: the Capacity planner's when both are.
      writeFrom = capacityPanel.isOpen && !capacityPanel.locked ? "capacity" : "release";
      dialogs.asked(writeFrom);
      return plannerWriter.assignDrop(ids, signIn);
    },
  });
  // The glossary (030): one tab; the field readers are those of Details, so both share their caches.
  const glossaryStore = new GlossaryStore({
    connection: () => connection.ready?.connection,
    teams: async (org, project) => {
      const c = connection.ready?.connection;
      if (!c) return [];
      const key = { org, project, projectId: project === c.project ? c.projectId : "" };
      return (await teams.allTeams(key)).map((t) => t.name);
    },
    tags: (org, project) => withFeature("glossary", () => readProjectTags(gateway, org, project)),
    processList: (org) => withFeature("glossary", () => readProcessList(gateway, org)),
    projectFields: readDetailsProjectFields,
    typeForm: readDetailsTypeForm,
    typeFields: readDetailsTypeFields,
    backlog: async (org, project) => {
      const c = connection.ready?.connection;
      if (!c?.defaultTeam) return undefined;
      const key = { org, project, projectId: c.projectId };
      const loaded = await teams.team(key, c.defaultTeam, false);
      return processes.teamBacklog(
        { org, project, templateTypeId: c.templateTypeId },
        c.defaultTeam.name,
        loaded.settings,
      );
    },
    processModel: async (org, project) => {
      const c = connection.ready?.connection;
      if (!c) return undefined;
      return withDefaultFeature("glossary", () =>
        processes.processModel({ org, project, templateTypeId: c.templateTypeId }),
      );
    },
  });
  const glossaryPanel = new GlossaryPanel({
    createPanel: createGlossaryPanel(context.extensionUri),
    model: () => glossaryStore.model(),
    measures: viewMeasures,
    connection: () => {
      const c = connection.ready?.connection;
      return { signedIn: connection.ready !== undefined, ...(c ? { project: c.project } : {}) };
    },
    clipboard: vscode.env.clipboard,
    onMessage: (m) => {
      if (m.type === "refresh") glossaryStore.refresh();
      else if (m.type === "loadType") glossaryStore.loadType(m.name);
      else if (m.type === "loadAllTypes") void glossaryStore.loadAllTypes();
      else if (m.type === "signIn") void vscode.commands.executeCommand("romeo-azdo.signIn");
      else if (m.type === "chooseProject")
        void vscode.commands.executeCommand("romeo-azdo.chooseProject");
    },
  });
  context.subscriptions.push(
    glossaryPanel,
    glossaryStore.onDidChange(() => glossaryPanel.update()),
    connection.onDidChange(() => {
      glossaryStore.projectChanged();
    }),
  );
  registerGlossaryCommand(context, { panel: glossaryPanel });
  // The project structure (049): one tab; reads only while it is visible (FR-015).
  const structureKey = (org: string, project: string) => {
    const c = connection.ready?.connection;
    return { org, project, projectId: c && project === c.project ? c.projectId : "" };
  };
  const structureStore = new StructureStore({
    connection: () => connection.ready?.connection,
    projectTeams: async (org, project) => teams.allTeams(structureKey(org, project)),
    myTeamIds: async (org, project) =>
      (await teams.myTeams(structureKey(org, project))).map((t) => t.id),
    iterationTree: (org, project) =>
      withFeature("structure", () => readIterationTree(gateway, org, project)),
    areaTree: (org, project) => withFeature("structure", () => readAreaTree(gateway, org, project)),
    teamSettings: (org, project, team) =>
      withFeature("structure", () => readTeamSettings(gateway, org, project, team)),
    teamFieldValues: (org, project, team) =>
      withFeature("structure", () => readTeamFieldValues(gateway, org, project, team)),
    teamIterations: (org, project, team) =>
      withFeature("structure", () => readTeamIterations(gateway, org, project, team)),
  });
  const structurePanel = new StructurePanel({
    createPanel: createStructurePanel(context.extensionUri),
    model: () => structureStore.model(),
    measures: viewMeasures,
    connection: () => {
      const c = connection.ready?.connection;
      return { signedIn: connection.ready !== undefined, ...(c ? { project: c.project } : {}) };
    },
    onMessage: (m) => {
      if (m.type === "refresh") {
        structurePanel.setRefreshing(true);
        const done = structureStore.onDidChange(() => {
          if (structureStore.model()?.iterations.state === "loading") return;
          done.dispose();
          structurePanel.setRefreshing(false);
        });
        structureStore.refresh();
      }
    },
    openExternal: openStructureLink,
    linkUrl: (target, teamId) => {
      const c = connection.ready?.connection;
      return c
        ? structureLinkUrl(
            `https://dev.azure.com/${encodeURIComponent(c.org)}`,
            c.project,
            target,
            teamId,
          )
        : undefined;
    },
  });
  context.subscriptions.push(
    structurePanel,
    structureStore.onDidChange(() => {
      if (structurePanel.visible) structurePanel.update();
    }),
    connection.onDidChange(() => structureStore.projectChanged()),
  );
  registerStructureCommand(context, { panel: structurePanel });
  if (statusBarSettings().enabled) {
    void gitState.start();
    statusBar.start();
  }
  const sidebarInputs = () => {
    const i = sidebar.inputs;
    // Retarget needs the base branch of the repositories of my PRs: the same one read, kept (API-GIT-1).
    if (i.pullRequests.mine.status === "known" && i.pullRequests.mine.value.length > 0)
      void readDefaultBranches();
    return {
      pullRequests: i.pullRequests,
      reviews: i.reviews,
      prNotes,
      runsOf: (id: number) => prRunsStore.runsOf(id),
      prEvents: {
        of: (key: string) => prEvents.cardSignalsOf(key),
        dismissible: prEvents.settings.clearWhen !== "nextRead",
        counted: (key: string) => prBadgeKeys.has(key.toLowerCase()),
      },
      completedThreadsOf: (key: string) => pullRequests.completedThreadsOf(key),
      completedThreadsFailed: (key: string) => pullRequests.completedThreadsFailed(key),
      reviewOverdueDays: reviewOverdueDays(),
      reviewDueSoonHours: reviewDueSoonHours(),
      coverageThresholds: coverageThresholds(),
      prOptions: prOptions(),
      resolvedCountsAsDone: resolvedCountsAsDone(),
      priorityField: cardsPriorityField(),
      asleepAfterDays: cardsAsleepAfterDays(),
      ungrouped: cardsUngrouped(),
      teamColors: teamPalette(),
      ...(fillEntries.length ? { fillEntries } : {}),
      // The fields of the types settings name: fill (029) and the labels of the alerts' texts.
      ...(fillEntries.length || rulesStore.settings.workItems.requiredFields.length
        ? { typeFieldsOf: fillFieldsOf }
        : {}),
      workingOnSettings: workingOnSettings(),
      branches: i.branches,
      filters: i.filters,
      search: i.search,
      ...(i.revealId !== undefined ? { revealId: i.revealId } : {}),
      ...(i.onlyAlerts ? { onlyAlerts: true } : {}),
      rules: {
        settings: rulesStore.settings,
        others: rulesStore.originals,
        ...(rulesStore.teamPlans ? { teamPlans: rulesStore.teamPlans } : {}),
      },
    };
  };
  const renderSidebar = () => {
    const list = myWork.state;
    view.setMenuFlags(
      list.kind === "ready" ? sidebarMenuFlags(list.data.list, list.data.backlogs, menuView()) : {},
    );
  };
  /** The alerts the last render found, by item id (the details panel lists them first). */
  let heldAlerts = new Map<number, { message: string }[]>();
  let alertsSeen = "[]";
  /** 054: the messages of the snoozed alerts the last render found, by `id|rule|subject`. */
  let heldSnoozed = new Map<string, string>();
  /** 054: the snoozed alerts of each item with their end, for the details panel (Before completion). */
  let heldSnoozedUntil = new Map<number, { message: string; until: string }[]>();
  /** 054: a PR fact the sidebar holds (mine, linked, waiting for my review). */
  const heldPullRequest = (match: (p: PullRequestFact) => boolean) =>
    heldPullRequests(sidebar.inputs).find(match);
  const render = () => {
    const ready = connection.ready;
    const until = ready ? gateway.throttledUntil(ready.connection.org) : undefined;
    view.setProject(ready?.connection.project);
    // The items to fix go to the status bar and the badge, not to the page (025 FR-005).
    const buildStart = performance.now();
    const { toFix, snoozedAlerts, ...model } = buildSidebarViewModel({
      connection: connection.state,
      ...sidebarInputs(),
      changed: seen.changed,
      // Loaded from the saved copy and not checked yet: no alerts, waiting lists or dots (036/FR-016).
      ...(ready && !feeds.of(ready.connection.org).settled(ready.connection.project)
        ? { settled: false }
        : {}),
      linkedItems: linkedItems.value,
      list: myWork.state,
      today: localDate(new Date()),
      now: Date.now(),
      snoozes: snoozeStore.list(),
      locale: vscode.env.language,
      ...(ready ? { meId: ready.me.id } : {}),
      ...(until !== undefined ? { throttledUntil: until } : {}),
      clock,
    });
    view.update(
      { ...model, confettiMinutes: cardsConfettiMinutes(), teamPalette: teamPalette() },
      performance.now() - buildStart,
    );
    rulesStatusBar.update(toFix ?? [], snoozedAlerts?.length ?? 0);
    heldSnoozed = new Map(
      (snoozedAlerts ?? []).flatMap((i) =>
        i.alerts.map((a) => [`${i.id}|${a.rule}|${a.subject ?? ""}`, a.message] as const),
      ),
    );
    heldSnoozedUntil = new Map((snoozedAlerts ?? []).map((i) => [i.id, i.until]));
    const alertsPrint = JSON.stringify([toFix ?? [], snoozedAlerts?.map((i) => i.until) ?? []]);
    heldAlerts = new Map(
      (toFix ?? []).map((i) => [i.id, i.alerts.map((a) => ({ message: a.message }))]),
    );
    sidebar.setAlerts(toFix ?? []);
    if (alertsPrint !== alertsSeen) {
      alertsSeen = alertsPrint;
      detailsStore.factsChanged();
    }
    renderSidebar();
  };
  // The run foot of the PR cards draws again when the PR runs change; the store starts now.
  context.subscriptions.push(prRunsStore.onDidChange(() => render()));
  // 054: a snooze made or ended: the PR facts judged again from what is held, then the views.
  context.subscriptions.push(
    snoozeStore.onDidChange(() => {
      facts.rulesChanged();
      render();
    }),
  );
  const settledOrgs = new Set<string>();
  context.subscriptions.push(
    connection.onDidChange(() => {
      const org = connection.ready?.connection.org;
      if (!org || settledOrgs.has(org)) return;
      settledOrgs.add(org);
      context.subscriptions.push(feeds.of(org).onSettled(() => render()));
    }),
  );
  syncPrRuns();
  void prRunsStore.start();
  /** Set by the Refresh command: the next load reads even if another window just did. */
  let forceList = false;
  /** `force`: reads even if another window (or this one) just did, as the Refresh command does. */
  const reloadList = (force = false) => {
    const ready = connection.ready;
    force ||= forceList;
    forceList = false;
    if (ready) void myWork.refresh(ready.connection, ready.me, { force });
    else myWork.reset();
  };
  // Another window's newer list shows at once (006 FR-017), for the project of this connection.
  let followed: { key: string; stop: vscode.Disposable } | undefined;
  const follow = () => {
    const ready = connection.ready;
    const key = ready ? `${ready.connection.org}\n${ready.connection.project}`.toLowerCase() : "";
    if (followed?.key === key) return;
    followed?.stop.dispose();
    followed = undefined;
    if (!ready) return;
    const { org, project } = ready.connection;
    // Another window's feed answer: the held rows it names are read here too, and the list runs again.
    const feed = feeds.of(org);
    const due = feed.onQueriesDue((e) => void myWork.queriesDue(e.keys));
    const list = shared.follow({ org, project, kind: LIST_KINDS.fast }, (r) => myWork.adopt(r));
    const changes = shared.follow({ org, project, kind: FEED_KIND }, (r) => void feed.adopt(r));
    followed = {
      key,
      stop: {
        dispose: () => {
          due.dispose();
          list.dispose();
          changes.dispose();
        },
      },
    };
  };

  async function onPageMessage(m: PageMessage): Promise<void> {
    const ready = connection.ready;
    switch (m.type) {
      case "tab":
        {
          const was = prsTabVisible;
          prsTabVisible = m.tab === "prs";
          if (prsTabVisible && !was) void facts.prsTabShown();
        }
        return;
      case "seen":
        seen.seen(m.id);
        return;
      case "open":
      case "copyLink": {
        if (!ready) return;
        if (m.type === "open") seen.seen(m.id);
        const { org, project } = ready.connection;
        const url = `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(project)}/_workitems/edit/${m.id}`;
        if (m.type === "open") await vscode.env.openExternal(vscode.Uri.parse(url));
        else {
          await vscode.env.clipboard.writeText(url);
          vscode.window.setStatusBarMessage(`Copied the link to #${m.id}`, 3000);
        }
        return;
      }
      case "changeState": {
        // The state pill is the menu's Change state… (017 FR-006) on this item: the same command, with
        // the target the right-click menu would have sent.
        const held = myWork.state;
        const head = held.kind === "ready" ? headOfItem(held.data.list, m.id) : undefined;
        await vscode.commands.executeCommand(
          "romeo-azdo.menu.changeState",
          menuContext(
            { kind: "workItem", id: m.id, level: "other", typeName: head?.type ?? "" },
            {},
          ),
        );
        return;
      }
      case "refresh":
        await vscode.commands.executeCommand("romeo-azdo.refresh");
        return;
      case "command":
        if ((PAGE_COMMANDS as readonly string[]).includes(m.command))
          await vscode.commands.executeCommand(m.command);
        return;
      case "retry": {
        // The page shows "Retrying…" until it hears this, whatever came of the read: done, failed,
        // refused (a read is running), dropped (hidden, no context, another project). The safety
        // timer ends it too, for a read that never settles (the gateway has no request timeout).
        let giveUp: NodeJS.Timeout | undefined;
        try {
          await Promise.race([
            facts.retry(m.source),
            new Promise<void>((resolve) => (giveUp = setTimeout(resolve, RETRY_GIVE_UP_MS))),
          ]);
        } finally {
          clearTimeout(giveUp);
          view.retryEnded(m.source);
        }
        return;
      }
      case "setSearch":
        sidebar.setSearch(m.text);
        return;
      case "setFilters":
        await sidebar.setFilters(m.filters);
        return;
      case "resetFilters":
        await sidebar.resetFilters(m.clearSearch);
        return;
      case "showOnlyAlerts":
        sidebar.setOnlyAlerts(m.on);
        return;
      case "readLinked":
        // The hover card of a linked item the page lacks opened: one read (the store keeps the rest).
        if (ready) await linkedItems.readOne(ready.connection.org, m.id);
        return;
      case "readPrPhases":
        // A merged PR card was unfolded: the threads of its timeline, once (020 FR-011).
        if (ready && (await pullRequests.readCompletedThreadsOf(ready.connection.org, m.key)))
          render();
        return;
      case "openPullRequest":
      case "copyPullRequestLink": {
        if (!ready) return;
        const { org, project } = ready.connection;
        const [repoId, id] = m.key.split("/");
        // The repository id in the web URL is not verified yet (constitution V): 008's details
        // bring the pull request's own web link and replace this.
        const url = `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(project)}/_git/${encodeURIComponent(repoId ?? "")}/pullrequest/${id ?? ""}`;
        if (m.type === "openPullRequest") {
          prEvents.opened(m.key);
          await vscode.env.openExternal(vscode.Uri.parse(url));
        } else await vscode.env.clipboard.writeText(url);
        return;
      }
      case "dismissPrEvents":
        prEvents.dismiss(m.key);
        return;
      case "openCleanup":
        await vscode.commands.executeCommand("romeo-azdo.deleteBranches");
        return;
      case "setPrOption":
        // Only the four keys, with a valid value; the setting's change redraws the sidebar.
        await writePrOption(m.key, m.value);
        return;
      case "restartMerge":
        await vscode.commands.executeCommand("romeo-azdo.restartPullRequestMerge", {
          adoKind: "pullRequest",
          adoKey: m.key,
        });
        return;
      case "retarget":
        await vscode.commands.executeCommand("romeo-azdo.retargetPullRequest", {
          adoKind: "pullRequest",
          adoKey: m.key,
        });
        return;
      case "addSkipLabel": {
        if (!ready) return;
        const { org } = ready.connection;
        await addSkipLabel(
          {
            addLabel: async (repoId, prId, label) => {
              await withFeature("team rules", () => addPrLabel(gateway, org, repoId, prId, label));
            },
            refresh: () => {
              pullRequests.invalidate();
              void facts.refresh({ asked: true });
            },
          },
          m.prKey,
          m.label,
        );
        return;
      }
      case "ready":
        return;
    }
  }

  let offlineTimer: NodeJS.Timeout | undefined;
  const onState = connection.onDidChange((s) => {
    clearTimeout(offlineTimer);
    shared.watchOrg(connection.ready?.connection.org);
    follow();
    if (s.kind === "offline")
      offlineTimer = setTimeout(() => void connection.refresh(), OFFLINE_RETRY_MS);
    // A project switch: the old project's list goes, so the sidebar shows its first-load state.
    if (s.kind === "loading") myWork.reset();
    if (s.kind !== "loading") {
      reloadList();
      // Signed in or out: what the store kept is stale; the visible panels say so or read again.
      detailsStore.clear();
      imageRequests.forget();
      void detailsStore.refresh(detailsPanels.visibleIds());
    }
    render();
  });
  // The sidebar store fires on every change of the list, the facts, the filters and the search.
  const onList = sidebar.onDidChange(render);
  const onSeen = seen.onDidChange(render);
  const onLinked = linkedItems.onDidChange(render);
  // 025: the reads only a rule that is on makes, after each list and when a rule is turned on.
  const readRules = () => {
    const ready = connection.ready;
    const list = myWork.state;
    if (!ready || list.kind !== "ready") return;
    void rulesStore.readDuplicates(
      ready.connection.org,
      duplicateIdsToRead(allCards(list.data.list), list.data.process),
    );
    void rulesStore.readTeamPlans();
  };
  const onRulesSettings = rulesStore.onDidChange(() => {
    facts.rulesChanged();
    render();
    readRules();
  });
  const onRulesData = rulesStore.onDidChangeData(() => {
    facts.rulesChanged();
    render();
  });
  const onRulesList = myWork.onDidChange(readRules);
  const onRulesConnection = connection.onDidChange(() => rulesStore.clear());
  // The throttled banner (006 T013) shows while the pause lasts and goes when it ends: the gateway
  // says when a pause starts, not when it is over.
  let pauseEnd: NodeJS.Timeout | undefined;
  const offThrottle = gateway.onThrottleChange(({ until }) => {
    render();
    clearTimeout(pauseEnd);
    if (until !== undefined) pauseEnd = setTimeout(render, Math.max(0, until - Date.now()) + 100);
  });
  context.subscriptions.push(vscode.window.registerWebviewViewProvider(MY_WORK_VIEW, view), view, {
    dispose: () => {
      onState.dispose();
      onList.dispose();
      onSeen.dispose();
      onLinked.dispose();
      onRulesSettings.dispose();
      onRulesData.dispose();
      onRulesList.dispose();
      onRulesConnection.dispose();
      offThrottle();
      clearTimeout(pauseEnd);
      clearTimeout(offlineTimer);
      followed?.stop.dispose();
    },
  });

  registerConnectionCommands(context, {
    store: connection,
    auth,
    gateway,
    clearSaved: () => saved.clear(),
  });
  registerTeamCommands(context, { connection, teams });
  registerSidebarCommands(context, { view, sidebar });
  const avatarIcons = new AvatarIcons(context.globalStorageUri);
  const projectOf = (item: BatchItem, fallback: string): string => {
    const p = item.fields["System.TeamProject"];
    return typeof p === "string" && p !== "" ? p : fallback;
  };
  // A menu write goes through the writer: the item the menu just read is landed in the layer first
  // (a write to an item the layer does not hold fails), the writer adds `test /rev` and rolls back.
  const writeHeld = (
    org: string,
    item: BatchItem,
    ops: readonly { op: string; path: string; value?: unknown }[],
    optimistic?: (d: { fields: Record<string, unknown> }) => void,
  ) => writeHeldItem(readerFor(org, gateway), writerOf(org), item, ops, optimistic);
  const fillDeps: FillDeps = {
    write: {
      read: (id) => menuDeps.write.read(id),
      applied: (item) => menuDeps.write.applied(item),
      error: (text) => menuDeps.write.error(text),
    },
    entries: () => fillEntries,
    typeFields: readFillFields,
    positionOf: (type, state) => {
      const s = myWork.state;
      return s.kind === "ready" ? statePosition(s.data.process, type, state) : undefined;
    },
    context: async (item) => {
      const c = connection.ready?.connection;
      if (!c) return undefined;
      const project = projectOf(item, c.project);
      const repos = await withFeature("branches", () =>
        repositories(gateway, c.org, project),
      ).catch(() => undefined);
      const base = { gateway, org: c.org, project, ...(repos ? { repositories: repos } : {}) };
      // The item's folder: the one whose repository holds the item's branch, else the first.
      const card = fillCardOf(item.id);
      const refs = card?.branchRefs ?? [];
      if (repos && refs.length > 0) {
        const watched = await watchedRepos({ org: c.org, project, repositories: repos });
        const found = watched.find((w) =>
          refs.some((r) => r.repoId.toLowerCase() === w.repository.id.toLowerCase()),
        );
        const folder = found?.folders[0]?.uri.fsPath;
        if (folder) return { ...base, folderPath: folder };
      }
      return base;
    },
    writeField: async (item, referenceName, value) => {
      const c = connection.ready?.connection;
      if (!c) return { ok: false, error: { kind: "refused", message: "Not connected." } };
      return writeHeld(c.org, item, [
        value === undefined
          ? { op: "remove", path: `/fields/${referenceName}` }
          : { op: "replace", path: `/fields/${referenceName}`, value },
      ]);
    },
  };
  menuDeps = {
    fill: (id) => fillWorkItem(fillDeps, id),
    afterMove: (before, after) => {
      const type = before.fields["System.WorkItemType"];
      const state = before.fields["System.State"];
      return offerAfterMove(
        fillDeps,
        {
          type: typeof type === "string" ? type : "",
          state: typeof state === "string" ? state : "",
        },
        after,
      );
    },
    lastRunUrl: (key) => {
      const c = connection.ready?.connection;
      const buildId =
        runToOpen(teamWork.runsOf(key))?.id ?? policyRunToOpen(pullRequests.policyRunsOf(key));
      return c && buildId !== undefined ? buildUrl(c, buildId) : undefined;
    },
    branch: {
      checkOut: async (b) => {
        const deps = flowDeps.branch;
        const c = connection.ready?.connection;
        if (!deps || !c) return;
        const repos = await deps.api.repositories(c.org, c.project).catch(() => []);
        const repo = repos.find((r) => r.id.toLowerCase() === b.repoId.toLowerCase());
        if (repo) await checkOutBranch(deps, repo, b.name);
        else void vscode.window.showErrorMessage(`The repository of ${b.name} could not be read.`);
      },
      openWorktree: (b) => openWorktreeOf(b.name),
      removeWorktree: (b) => removeWorktreeOf(b.name),
      createPullRequest: async (b) => {
        if (flowDeps.pr)
          await createPullRequestForBranch(flowDeps.pr, { repoId: b.repoId, branch: b.name });
      },
      deleteBranch: async (b) => {
        if (flowDeps.branch)
          await deleteBranchesFlow(flowDeps.branch, { repoId: b.repoId, branch: b.name });
      },
      pull: (branch) => pullLatestChanges(syncDeps, branch),
      rebase: async (b) => {
        await readDefaultBranches();
        await rebaseOverDefault(syncDeps, b.name, defaultBranches.get(b.repoId.toLowerCase()));
      },
    },
    page: onPageMessage,
    openDetails: (id) => detailsPanels.open(id),
    openTimeline: (id) => timelinePanel.reveal(id),
    openWeb: (id) => {
      const c = connection.ready?.connection;
      const project = detailsStore.inputs(id)?.item?.project ?? c?.project;
      if (c && project)
        void vscode.env.openExternal(vscode.Uri.parse(workItemUrl(c.org, project, id)));
    },
    headOf: (id) => {
      const s = myWork.state;
      const held = s.kind === "ready" ? headOfItem(s.data.list, id) : undefined;
      if (held) return held;
      const item = detailsStore.inputs(id)?.item;
      const title = item?.fields["System.Title"];
      return item && typeof title === "string" ? { type: item.type, title } : undefined;
    },
    pullRequestTitle: (key) => {
      const { mine, linked } = sidebar.inputs.pullRequests;
      return (
        (mine.status === "known" ? mine.value : []).find((p) => p.key === key) ??
        (linked.status === "known" ? linked.value[key] : undefined)
      )?.title;
    },
    statesOf: (type) => {
      const s = myWork.state;
      return s.kind === "ready" && s.data.process
        ? typeInfo(s.data.process, type)?.states
        : undefined;
    },
    taskTypesFor: (type) => {
      const s = myWork.state;
      const backlogs = s.kind === "ready" ? [...(s.data.backlogs?.values() ?? [])] : [];
      const team = backlogs.find((b) => b && levelOfType(b, type)) ?? backlogs.find((b) => b);
      return team?.levels.find((l) => l.kind === "task")?.types ?? [];
    },
    me: () => connection.ready?.me.uniqueName,
    writeState: async (fresh, to) => {
      const c = connection.ready?.connection;
      if (!c) return { ok: false, error: { kind: "refused", message: "Not connected." } };
      return writeHeld(
        c.org,
        fresh,
        [{ op: "replace", path: "/fields/System.State", value: to }],
        (d) => {
          d.fields["System.State"] = to;
        },
      );
    },
    createChild: async (parent, type, fields) => {
      const c = connection.ready?.connection;
      if (!c) return { ok: false, error: { kind: "refused", message: "Not connected." } };
      const project = projectOf(parent, c.project);
      return withFeature("details", () =>
        createChild(gateway, c.org, project, type, fields, parent.url),
      );
    },
    addDependency: async (fresh, rel, otherUrl) => {
      const c = connection.ready?.connection;
      if (!c) return { ok: false, error: { kind: "refused", message: "Not connected." } };
      return writeHeld(c.org, fresh, [
        { op: "add", path: "/relations/-", value: { rel, url: otherUrl } },
      ]);
    },
    taskAdded: (parent, child) => {
      const item = (b: BatchItem): WorkItem => ({
        id: b.id,
        rev: b.rev,
        fields: b.fields,
        ...(b.relations ? { relations: b.relations } : {}),
      });
      myWork.applyChild(
        {
          ...item(parent),
          relations: [
            ...(parent.relations ?? []),
            { rel: "System.LinkTypes.Hierarchy-Forward", url: child.url },
          ],
        },
        item(child),
      );
    },
    assign: {
      heads: async (ids) => {
        const c = connection.ready?.connection;
        return c ? withFeature("details", () => readHeads(gateway, c.org, ids)) : [];
      },
      isAboveRequirement: (type) => {
        const s = myWork.state;
        const backlogs = s.kind === "ready" ? [...(s.data.backlogs?.values() ?? [])] : [];
        return backlogs.some((b) => b && levelOfType(b, type)?.kind === "portfolio");
      },
      descendants: async (root) => {
        const c = connection.ready?.connection;
        if (!c) throw new Error("Not connected.");
        const s = myWork.state;
        const process = s.kind === "ready" ? s.data.process : undefined;
        return withFeature("details", () =>
          readDescendants(
            gateway,
            c.org,
            c.project,
            root,
            (type, state) => process !== undefined && isRemoved(classify(process, type, state)),
          ),
        );
      },
      teams: async () => {
        const c = connection.ready?.connection;
        if (!c) return [];
        const key = { org: c.org, project: c.project, projectId: c.projectId };
        const refs = await teams.followedTeams(key, followedTeams(c.org, c.project));
        return Promise.all(
          refs.map(async (ref) => ({
            name: ref.name,
            badge: teamBadge(ref.name),
            members: (await teams.teamMembers(key, ref)).flatMap((m) => {
              const person = personOf(m.identity);
              return person ? [person] : [];
            }),
          })),
        );
      },
      icon: async (photoKey) => {
        if (!avatarStore) return undefined;
        const store = avatarStore;
        if (!store.photos().has(photoKey)) {
          store.want([photoKey]);
          await new Promise<void>((resolve) => {
            const timer = setTimeout(done, 5000);
            const sub = store.onDidChange((keys) => {
              if (keys.includes(photoKey)) done();
            });
            function done(): void {
              clearTimeout(timer);
              sub.dispose();
              resolve();
            }
          });
        }
        return avatarIcons.iconFor(photoKey, store.photos().get(photoKey));
      },
      write: async (fresh, to) => {
        const c = connection.ready?.connection;
        if (!c) return { ok: false, error: { kind: "refused", message: "Not connected." } };
        return writeHeld(c.org, fresh, [
          to === undefined
            ? { op: "remove", path: "/fields/System.AssignedTo" }
            : { op: "add", path: "/fields/System.AssignedTo", value: to },
        ]);
      },
    },
    link: {
      pullRequests: () => {
        const { pullRequests, reviews } = sidebar.inputs;
        const choice = (p: PullRequestFact) => ({
          id: p.id,
          repoId: p.repoId,
          title: p.title,
          sourceBranch: p.sourceBranch,
        });
        return {
          mine: (pullRequests.mine.status === "known" ? pullRequests.mine.value : [])
            .filter((p) => p.status === "active")
            .map(choice),
          reviews: (reviews.waiting.status === "known" ? reviews.waiting.value : []).map((r) =>
            choice(r.pr),
          ),
        };
      },
      pullRequestRef: async (id) => {
        const c = connection.ready?.connection;
        if (!c) throw new Error("Not connected.");
        const pr = await withFeature("details", () => pullRequestById(gateway, c.org, id));
        const projectId = pr.repository.project?.id;
        if (!projectId) throw new Error(`The project of PR ${String(id)} is not known.`);
        return { repoId: pr.repository.id, projectId };
      },
      projectId: () => connection.ready?.connection.projectId,
      listed: () => {
        const s = myWork.state;
        if (s.kind !== "ready") return [];
        const backlogs = [...(s.data.backlogs?.values() ?? [])];
        const me = connection.ready?.me.displayName.toLowerCase();
        const who = (name: string | undefined) =>
          name === undefined ? undefined : name.toLowerCase() === me ? "You" : name;
        const out: ListedItem[] = [];
        for (const card of allCards(s.data.list)) {
          const team = backlogs.find((b) => b && levelOfType(b, card.type));
          const assignee = who(card.assignee?.displayName);
          out.push({
            id: card.id,
            title: card.title,
            type: card.type,
            level: menuLevelOf(team, card.type),
            state: card.state,
            ...(assignee ? { assignee } : {}),
            branches: card.branchRefs.map((b) => b.branch),
          });
          for (const row of card.rows) {
            const owner = row.mine ? "You" : who(row.assignee?.displayName);
            out.push({
              id: row.id,
              title: row.title,
              type: row.type,
              level: "task",
              parentId: card.id,
              state: row.state,
              ...(owner ? { assignee: owner } : {}),
              branches: [],
            });
          }
        }
        return out;
      },
      tasksNear: async (ids) => {
        const c = connection.ready;
        const s = myWork.state;
        if (!c || s.kind !== "ready") return [];
        const backlogs = [...(s.data.backlogs?.values() ?? [])];
        const process = s.data.process;
        return withFeature("details", () =>
          readTasksNear(gateway, c.connection.org, ids, {
            isTask: (type) => backlogs.some((b) => b && levelOfType(b, type)?.kind === "task"),
            isRemoved: (type, state) =>
              process !== undefined && isRemoved(classify(process, type, state)),
            me: c.me.uniqueName,
          }),
        );
      },
      branchesOf: (id) => {
        const s = myWork.state;
        const card =
          s.kind === "ready" ? allCards(s.data.list).find((c) => c.id === id) : undefined;
        return (card?.branchRefs ?? []).map((b) => ({ repoId: b.repoId, name: b.branch }));
      },
      pullRequestBranch: (key) => {
        const { pullRequests, reviews } = sidebar.inputs;
        const facts = [
          ...(pullRequests.mine.status === "known" ? pullRequests.mine.value : []),
          ...(pullRequests.linked.status === "known"
            ? Object.values(pullRequests.linked.value)
            : []),
          ...(reviews.waiting.status === "known" ? reviews.waiting.value.map((r) => r.pr) : []),
        ];
        const pr = facts.find((p) => p.key === key);
        return pr ? { repoId: pr.repoId, name: pr.sourceBranch } : undefined;
      },
      branchExists: async (repoId, name) => {
        const c = connection.ready?.connection;
        if (!c) return false;
        return (
          (await withFeature("details", () => refHead(gateway, c.org, repoId, name))) !== undefined
        );
      },
      addLink: async (fresh, url, name) => {
        const c = connection.ready?.connection;
        if (!c) throw new Error("Not connected.");
        const project = projectOf(fresh, c.project);
        return withFeature("details", () =>
          addArtifactLink(gateway, c.org, project, fresh.id, url, name),
        );
      },
      alsoLinkToParent: () => alsoLinkBranchToParent(),
      changed: () => void facts.refresh(),
    },
    write: {
      read: async (id) => {
        const ready = connection.ready;
        if (!ready) return undefined;
        const [item] = await withDefaultFeature("details", () =>
          readWorkItems(gateway, ready.connection.org, [id], { expand: "relations" }),
        );
        if (item) landItem(readerFor(ready.connection.org, gateway), item);
        return item;
      },
      applied: (item) => detailsStore.adopt(item),
      info: (text) => void vscode.window.showInformationMessage(text),
      error: (text) => void vscode.window.showErrorMessage(text),
    },
  };
  registerMenuCommands(context, menuDeps);
  registerSnoozeCommands(context, {
    alertsOf: (id) => sidebar.alertsOf(id),
    project: () => connection.ready?.connection.project,
    workingDays: () => {
      const s = myWork.state;
      return s.kind === "ready" ? workingDaysOf(s.data.groups) : workingDaysOf([]);
    },
    add: (...snoozes) => snoozeStore.add(...snoozes),
    prLinesOf: (key) => {
      const rules = heldPullRequest((p) => p.key.toLowerCase() === key.toLowerCase())?.rules;
      return [...(rules?.warnings ?? []), ...(rules?.reviewerNote ?? [])];
    },
    list: () => snoozeStore.list(),
    remove: (match) => snoozeStore.remove(match),
    messageOf: (s) =>
      s.kind === "wi"
        ? heldSnoozed.get(`${s.id}|${s.rule}|${s.subject ?? ""}`)
        : heldPullRequest((p) => p.id === s.id)?.rules?.snoozed?.find(
            (l) => l.rule === s.rule && l.subject === s.subject,
          )?.text,
    locale: vscode.env.language,
  });
  registerRulesCommands(context, {
    alertsOf: (id) => sidebar.alertsOf(id),
    typeOf: (id) => menuDeps.headOf(id)?.type ?? "",
    linkBranch: async (itemId, taskId, name) => {
      // The repository of the branch, from the card (the branch of one of its tasks).
      const s = myWork.state;
      const card =
        s.kind === "ready" ? allCards(s.data.list).find((c) => c.id === itemId) : undefined;
      const row = card?.rows.find((r) => r.id === taskId);
      const ref = [...(row?.branchRefs ?? []), ...(card?.branchRefs ?? [])].find(
        (b) => b.branch === name,
      );
      if (!ref) {
        void vscode.window.showErrorMessage(
          `The repository of ${name} is not known: nothing was linked.`,
        );
        return;
      }
      await linkBranchTo(menuDeps, itemId, { repoId: ref.repoId, name });
    },
    linkPullRequest: async (id, prId) => {
      await linkPullRequestTo(menuDeps, id, prId);
    },
    openItem: (id) => detailsPanels.open(id),
    canFill: (id, field) => fillAppliesTo(id, field),
    fill: (id, field) => fillFix(fillDeps, id, field),
    clear: (id, field) => clearFix(fillDeps, id, field),
  });
  flowDeps.branch = registerBranchCommands(context, {
    gateway,
    connection,
    myWork,
    sidebar,
    branches,
    gitState,
    refreshFacts: () => facts.refresh(),
  });
  registerReviewCommands(context, {
    gateway,
    connection,
    myWork,
    sidebar,
    branches,
    gitState,
    refreshFacts: () => facts.refresh(),
  });
  flowDeps.pr = registerPullRequestCommands(context, {
    gateway,
    connection,
    myWork,
    sidebar,
    pullRequests,
    branches,
    gitState,
    defaultBranch: (repoId) => defaultBranches.get(repoId.toLowerCase()),
    outcome: (event) => view.prWrite(event),
    refreshFacts: () => facts.refresh(),
  });
  // The usage report is a read-only virtual document: the preview opens alone, with no editor
  // and no "save changes?" on close (an untitled document is dirty and shows both).
  const usageUri = vscode.Uri.from({ scheme: "romeo-usage", path: "/Azure DevOps usage.md" });
  const usageChanged = new vscode.EventEmitter<vscode.Uri>();
  let usageText = "";
  context.subscriptions.push(
    usageChanged,
    vscode.workspace.registerTextDocumentContentProvider("romeo-usage", {
      onDidChange: usageChanged.event,
      provideTextDocumentContent: () => usageText,
    }),
  );
  context.subscriptions.push(
    ...registerRequestLog(gateway.log),
    // Refresh reads everything again, the caches of 002 and 003 included (006 story 1).
    // Show Azure DevOps usage (006 story 3): a read-only Markdown preview of the request log.
    vscode.commands.registerCommand("romeo-azdo.showUsage", async () => {
      const snapshot = connection.ready
        ? await usage.read(connection.ready.connection.org).catch(() => undefined)
        : undefined;
      const content = usageReport({
        ...(connection.ready ? { org: connection.ready.connection.org } : {}),
        now: Date.now(),
        startedAt: gateway.log.startedAt,
        records: gateway.log.all(),
        sinceStart: gateway.log.sinceStart(),
        clock,
        views: viewMeasures.snapshot(),
        ...(snapshot ? { usage: snapshot } : {}),
        ...(await disk.info().then((info) => (info ? { disk: info } : {}))),
      });
      usageText = content;
      usageChanged.fire(usageUri);
      await vscode.commands.executeCommand("markdown.showPreview", usageUri);
    }),
    vscode.commands.registerCommand("romeo-azdo.myWork.markAllSeen", () => seen.markAll()),
    vscode.commands.registerCommand("romeo-azdo.refresh", () => {
      forceList = true;
      detailsStore.clear();
      processes.clear();
      teams.clear();
      if (structurePanel.isOpen) structureStore.refresh(); // FR-013
      timelineController.refreshPeople();
      teamWork.refresh({ wait: true });
      branches.clear();
      pullRequests.clear();
      return connection.refresh().then((state) => {
        // No reload of the user's list followed (offline, signed out): nothing will release the hold.
        if (state.kind !== "loading" && !myWork.loading) teamWork.release();
        return state;
      });
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("romeo-azdo.rules")) rulesStore.refresh();
      if (e.affectsConfiguration("romeo-azdo.fill")) {
        readFillEntries();
        fillFieldsHeld.clear();
        render();
      }
      if (affectsConnection(e)) void connection.refresh();
      else if (affectsTeams(e)) reloadList();
      else if (affectsSidebar(e)) render();
      if (e.affectsConfiguration("romeo-azdo.pullRequests.alerts")) drawPrBadge();
      if (affectsPrEvents(e)) {
        prEvents.settingsChanged();
        render();
      }
      const categories = affectsStateCategories(e);
      // The colors change (014 T054), or the categories that give a color (039): the held models are
      // adjusted again from the pristine one, no request is sent.
      if (affectsStateColors(e) || categories) {
        myWork.recolor(); // the sidebar, the timeline and the status bar read its state
        detailsStore.recolor(); // each open item, by its own project
      }
      // The team's items drop the Removed ones by category: they are read again once the list is.
      if (categories) teamWork.refresh({ wait: connection.ready !== undefined });
      // What counts as done changes every list, as do the state lists of the queries (039/FR-006):
      // rebuild them (the cache answers; a query whose state list changed is sent again). The process
      // metadata is not read again.
      if (affectsDone(e) || categories) {
        reloadList();
        detailsPanels.update();
        if (timelinePanel.isOpen) timelinePanel.update();
      }
      if (categories) {
        void plannerStore.refresh(); // hidden: marked stale, read again when shown
        glossaryStore.projectChanged(); // it holds the categories of its project: rebuilt from the caches
      }
    }),
    myWork.onDidRecolor(() => {
      render();
      if (timelinePanel.isOpen) timelinePanel.update();
    }),
    git.onDidChange(() => void connection.refresh()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => void connection.refresh()),
    context.secrets.onDidChange(({ key }) => {
      if (key === CALENDAR_SECRET) return; // not a sign-in: nothing to read again (061)
      auth.forgetPatCache();
      void connection.refresh();
    }),
    vscode.authentication.onDidChangeSessions((e) => {
      if (e.provider.id !== "microsoft") return;
      auth.sessionsChanged();
      clearAll(); // change of account (036/FR-017)
      void saved.clear();
      void connection.refresh({ forgetIdentity: true });
    }),
  );

  void connection.refresh();
}

/** Writes the saved copy (036/FR-014); the rest is released through context.subscriptions. */
let flushSaved: (() => Promise<void>) | undefined;

let flushUsage: (() => Promise<void>) | undefined;

export function deactivate(): Promise<void> {
  return Promise.all([flushSaved?.(), flushUsage?.()]).then(
    () => undefined,
    () => undefined,
  );
}
