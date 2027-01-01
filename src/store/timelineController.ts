import type { TeamPalette } from "../core/cards/teamColors";
import { branchForTask } from "../core/timeline/taskBranch";
import { allCards } from "./sidebarFacts";
import { str } from "../core/myWork/fields";
import type { BranchRef, MyWorkList, WorkItem } from "../core/myWork/model";
import type { ProcessModel } from "../core/process/model";
import type { PullRequestAnswer } from "../core/answers";
import type {
  BranchFacts,
  PullRequestFact,
  PullRequestFacts,
  ReviewFacts,
} from "../core/sidebar/inputs";
import type { Sprint, SprintGroup, Team } from "../core/sprints/model";
import { defaultFolded } from "../core/timeline/sections";
import type { StateUpdate } from "../core/timeline/states";
import type { ReviewedPr, TimelineModel, TimelineView } from "../core/timeline/types";
import { buildPicker, type ReadState } from "../core/timeline/peoplePicker";
import { peopleWithoutKey, type Person, type TeamChoice, type UserRef } from "../core/team/people";
import type { AvatarStore } from "./avatarStore";
import { TimelineFields, type TimelineFieldsDeps } from "./timelineFields";
import type { TeamSnapshot, TeamWorkContext } from "../core/team/snapshot";
import {
  personFold,
  teamHistoryIds,
  withPersonFolded,
  withPersonSection,
  type Folds,
  type PrHistoryOf,
  type TeamViewInput,
} from "../core/timeline/teamSections";
import { isOwnZoomEcho, normalizeZoom, ZOOM_SAVE_DELAY_MS } from "../core/timeline/zoom";
import type { CommitRef } from "../core/timeline/codingStart";
import type { PhaseBuild, PhaseThread } from "../core/timeline/phases";
import {
  buildTimelineModel,
  chosenIterationIds,
  historyIds,
  type PrData,
  type ViewModelInput,
} from "../core/timeline/viewModel";
import type { TimelineMessage, TimelineOption } from "../webview/timelineProtocol";
import type { DaysOff } from "../core/team/daysOff";
import type { DaysOffStore, DaysOffTarget } from "./daysOffStore";
import type { TeamPeopleStore } from "./teamPeopleStore";
import type { TeamWorkStore } from "./teamWorkStore";
import type { IterationItems } from "./timelineIterations";
import type { HistoryItem, PrRef, Storage, TimelineStore } from "./timelineStore";

// The glue between the Sprint timeline's stores and its view model (014 T015): builds the
// `ViewModelInput` from what the host already holds, asks the histories of the rows drawn, reads
// the items of chosen iterations that are not current sprints (on a change of the choice and on
// Refresh only), and routes the page's messages. The model is always sent whole: it is a few KB
// even for a hundred rows, and the footer's loading text changes with every history that arrives.

/** The footer's text while Refresh reloads the teams and iterations. */
export const REFRESHING = "Refreshing the timeline";

export const FOLDS_KEY = "romeo-azdo.timeline.folds";
/** Expanded (true) or collapsed (false) per row id (FR-008). */
export const EXPANDED_KEY = "romeo-azdo.timeline.expanded";

/** The fingerprint a PR's history is keyed by: last commit + votes + draft (014 plan). */
export function prFingerprint(pr: PullRequestAnswer): string {
  const votes = (pr.reviewers ?? [])
    .map((r) => `${r.id}:${r.vote}`)
    .sort()
    .join(",");
  return `${pr.lastMergeSourceCommit?.commitId ?? ""}|${votes}|${pr.isDraft ? 1 : 0}`;
}

const prKey = (repoId: string, id: number): string => `${repoId.toLowerCase()}/${id}`;

/** 004's list as it is now, with the items it was built from. */
export interface CurrentList {
  list: MyWorkList;
  /** The sprint groups the list was built from, with their teams (the team data's query). */
  groups?: SprintGroup[];
  process: ProcessModel;
  meId: string;
  project: string;
  item: (id: number) => WorkItem | undefined;
}

/** What the controller uses of the people store (015 US1). */
export type PeopleSource = Pick<
  TeamPeopleStore,
  | "scope"
  | "people"
  | "teams"
  | "setScope"
  | "togglePerson"
  | "toggleTeam"
  | "clearPeople"
  | "members"
  | "membersState"
  | "loadMembers"
  | "clear"
>;

/** What the controller uses of the team data's store (015 US2). */
export type WorkSource = Pick<TeamWorkStore, "request" | "retry" | "refresh" | "snapshot">;

/** What the host knows of the user and project for the team data; the controller adds the iterations. */
export type WorkBase = Omit<TeamWorkContext, "groups">;

/** What the controller uses of the days off store (015 US4). */
export type DaysOffSource = Pick<DaysOffStore, "request" | "daysOff" | "clear">;

/** What the controller uses of the avatar store (016 T015): the descriptors of hand-picked people. */
export type AvatarSource = Pick<AvatarStore, "identityKey" | "wantIdentities" | "onDidResolve">;

export interface TimelineControllerDeps {
  store: Pick<
    TimelineStore,
    | "choices"
    | "chooseIterations"
    | "request"
    | "history"
    | "refresh"
    | "onDidChange"
    | "requestPrs"
    | "prHistory"
    | "requestCommits"
    | "commits"
  >;
  /** The pull request as 008's store holds it (no read), by `<repoId>/<id>`. */
  answer?: (key: string) => PullRequestAnswer | undefined;
  /** Opens the pull request's page (what the sidebar does). */
  openPr?: (pr: { repoId: string; repoName: string; id: number }) => void;
  /** 008's create-pull-request flow: from `branch` when given, else the checked-out branch. */
  createPr?: (branch: BranchRef | undefined) => void | Promise<void>;
  /** Redraws the page with `model()`. */
  update: () => void;
  /** 004's list; undefined while it is not ready. */
  current: () => CurrentList | undefined;
  /** The followed teams with their sprints (003). */
  teams: () => Promise<Team[]>;
  /** Forgets the cached teams and sprints, so a refresh reads them again. */
  clearTeams?: () => void;
  /**
   * Reloads 004's list, so the items of newly current sprints and changed items (e.g. a new
   * assignee) appear. Forced: read even when another window just did (006 story 1.3).
   */
  reloadCurrent?: () => void;
  /** The items of these sprints, which are not current ones. */
  otherIterations: (groups: SprintGroup[]) => Promise<IterationItems>;
  /** 009's review checkout for the pull request with this key (`<repoId>/<id>`). */
  checkout?: (key: string) => void | PromiseLike<void>;
  facts: () => {
    pullRequests?: PullRequestFacts;
    reviews?: ReviewFacts;
    branches: Pick<BranchFacts, "current" | "worktrees" | "exists">;
  };
  settings: () => TimelineView;
  /** `romeo-azdo.teams.colors`, parsed (018 FR-006); unset: none. */
  teamColors?: () => TeamPalette;
  /** `romeo-azdo.resolvedCountsAsDone`; unset: off. */
  resolvedCountsAsDone?: () => boolean;
  /** `romeo-azdo.reviews.overdueAfterDays` and `dueSoonHours` (the sidebar's) for the review notes; unset: defaults. */
  reviewOverdueDays?: () => number;
  reviewDueSoonHours?: () => number;
  /** `romeo-azdo.reviews.includeOptional` (022 FR-015); unset: off. */
  includeOptional?: () => boolean;
  /**
   * 022: the PRs the user reviewed since this moment (the axis start) with their vote moment.
   * Called only while `showReviews` is on; undefined: unknown or failed (no review rows).
   */
  reviewed?: (sinceMs: number) => Promise<readonly ReviewedPr[] | undefined>;
  /** 022: called when the reviews are off, so the read goes back to its usual window. */
  stopReviewed?: () => void;
  /** Writes `romeo-azdo.timeline.<name>` (user settings). */
  saveOption?: (
    name: TimelineOption["name"],
    value: TimelineOption["value"],
  ) => void | PromiseLike<void>;
  /** `workspaceState`. */
  storage: Storage;
  /** The scope, the people and the members of the whole-team views (015); without it, Mine only. */
  people?: PeopleSource;
  /** The people's work of the whole-team views (015 US2); asked to load on each draw while visible. */
  work?: WorkSource;
  /** The days off of the current sprint of the teams drawn (015 US4); without it, none. */
  daysOff?: DaysOffSource;
  /** Photo keys of hand-picked people the members read does not give (016); without it, none. */
  avatars?: AvatarSource;
  /** The user, project and process for `work`; undefined while the user's data is not there. */
  workBase?: () => WorkBase | undefined;
  /** The teams the picker offers: the sidebar's (003), else the user's own (API-TEAM-1). */
  offeredTeams?: () => Promise<TeamChoice[]>;
  /** The signed-in user, never listed in the picker. Default: the id of 004's list. */
  user?: () => UserRef | undefined;
  /** Connected: the scope toggle works. Default: 004's list is ready. */
  connected?: () => boolean;
  /** The timeline tab is shown: the members of the ticked teams are read only then (SC-003). */
  visible?: () => boolean;
  openItem: (id: number) => void;
  /** The fields added with More filters… (062 US4); without it, none. */
  fields?: TimelineFieldsDeps;
  now?: () => Date;
}

/** Days before the first sprint kept in the review read: the axis starts a working day or so earlier. */
const AXIS_MARGIN_DAYS = 4;

const byStart = (a: { sprint: Sprint }, b: { sprint: Sprint }): number =>
  Number(a.sprint.start === undefined) - Number(b.sprint.start === undefined) ||
  (a.sprint.start ?? "").localeCompare(b.sprint.start ?? "") ||
  a.sprint.name.localeCompare(b.sprint.name);

export class TimelineController {
  private teams: Team[] | undefined;
  private chosen: string[] | undefined;
  private extra: IterationItems | undefined;
  private extraKey = "";
  private generation = 0;
  /** The PRs the user reviewed (022); absent while not read, off, unknown or failed. */
  private reviewed: readonly ReviewedPr[] | undefined;
  private reviewedSeq = 0;
  private starting = false;
  /** Refresh was pressed and its reload has not ended: the footer says so. */
  private refreshing = false;
  /** The project the controller last prepared for (a change reloads everything). */
  private project: string | undefined;
  private zoomTimer: ReturnType<typeof setTimeout> | undefined;
  /** The teams the picker offers, read when it opens (015 US1). */
  private offered: { state: "idle" | ReadState; teams: TeamChoice[] } = {
    state: "idle",
    teams: [],
  };
  /** Bumped when the offered teams are forgotten: an answer of an earlier read is dropped. */
  private offeredGeneration = 0;
  private zoomWritten: { zoom: number; at: number } | undefined;
  private readonly fields: TimelineFields | undefined;

  constructor(private readonly deps: TimelineControllerDeps) {
    // A descriptor arrived (or the kept ones were forgotten): the model is built again.
    deps.avatars?.onDidResolve(() => this.deps.update());
    if (!deps.fields) return;
    // A hidden or closed page is drawn again when it shows.
    const redraw = (): void => {
      if (deps.visible?.() ?? true) deps.update();
    };
    this.fields = new TimelineFields(deps.fields, redraw);
    // A field added or removed here or on another board (062/FR-021).
    deps.fields.store.onDidChange(redraw);
  }

  /** A hand-picked person carries the key the descriptor read gave, once it is known. */
  private withKey(person: Person): Person {
    if (person.personKey) return person;
    const personKey = this.deps.avatars?.identityKey(person.id);
    return personKey ? { ...person, personKey } : person;
  }

  /** What the page draws now. Starts loading what is missing, then redraws by itself. */
  model(): TimelineModel {
    const model = this.withFields(this.withTeam(this.build()));
    this.requestDaysOff();
    if (!this.refreshing) return model;
    if (model.footer.loading !== "") return { ...model, refreshing: true };
    return {
      ...model,
      refreshing: true,
      footer: { ...model.footer, loading: REFRESHING },
    };
  }

  /** The added fields and their values on the rows (062), from the items held. */
  private withFields(model: TimelineModel): TimelineModel {
    if (!this.fields) return model;
    const current = this.deps.current();
    const org = this.deps.workBase?.()?.org;
    if (!current || !org) return model;
    return this.fields.apply(model, {
      org,
      project: current.project,
      item: (id) =>
        current.item(id) ?? this.extra?.items.get(id) ?? this.deps.work?.snapshot.items.get(id),
    });
  }

  /** The scope and the picker (015 US1); in Whole team, the members of the ticked teams are read. */
  private withTeam(model: TimelineModel): TimelineModel {
    const people = this.deps.people;
    if (!people) return model;
    const scope = people.scope();
    this.loadTicked(true);
    this.requestWork();
    // Hand-picked people drawn here, without a key from the members read: one read each.
    if (this.deps.avatars && this.teamShown())
      this.deps.avatars.wantIdentities(
        peopleWithoutKey(people.people(), people.members()).map((p) => p.id),
      );
    const user = this.deps.user?.() ?? { id: this.deps.current()?.meId };
    return {
      ...model,
      scope,
      people: buildPicker({
        user,
        people: people.people().map((p) => this.withKey(p)),
        teams: people.teams(),
        available: this.offered.teams,
        members: people.members(),
        memberState: (id) => people.membersState(id)?.state,
        offered: this.offered.state === "idle" ? "loading" : this.offered.state,
      }),
      ...(this.connected() ? {} : { scopeDisabled: true }),
    };
  }

  /**
   * The team data is asked to load on each draw while the tab is shown: the store loads only in
   * Whole team and only for a new attempt key. After this draw: it tells its listeners, which redraw.
   */
  private requestWork(): void {
    const work = this.deps.work;
    if (!work || !(this.deps.visible?.() ?? true)) return;
    queueMicrotask(() => work.request());
  }

  /**
   * The teams whose days off the timeline draws (015 US4, FR-011): the sidebar's, the same in Mine
   * and in Whole team, so one hourly cache serves both. Nothing is read for a ticked team the
   * sidebar does not follow: its members get days off through the sidebar teams' Capacity.
   */
  private daysOffTargets(): DaysOffTarget[] {
    const base = this.deps.workBase?.();
    if (!base || !this.teams) return [];
    const user = this.deps.user?.() ?? { id: base.user.id, uniqueName: base.user.uniqueName };
    const out: DaysOffTarget[] = [];
    const chosen = chosenIterationIds(this.teams, this.chosen);
    for (const t of this.teams) {
      // FR-022: every chosen sprint of the team (past ones included), and its current one.
      const sprints = t.sprints.filter((sp) => chosen.has(sp.id) && sp.id !== t.current?.id);
      if (t.current) sprints.unshift(t.current);
      for (const sp of sprints) {
        out.push({
          id: t.id,
          name: t.name,
          projectId: base.projectId,
          sprint: {
            id: sp.id,
            ...(sp.start ? { start: sp.start } : {}),
            ...(sp.finish ? { finish: sp.finish } : {}),
          },
          ...(t.member ? { members: [user] } : {}),
        });
      }
    }
    return out;
  }

  /**
   * Asks the days off of those teams on each draw while the tab is shown and connected: the
   * store reads what it lacks once an hour. Logged as `sprintTimeline` in both scopes (they are
   * not part of the `teamView` load, SC-003).
   */
  private requestDaysOff(): void {
    const d = this.deps.daysOff;
    const base = this.deps.workBase?.();
    if (!d || !base || !this.connected() || !(this.deps.visible?.() ?? true)) return;
    d.request(this.daysOffTargets(), "sprintTimeline", `${base.org}/${base.projectId}`);
  }

  /** What is held of those days off. */
  heldDaysOff(): DaysOff | undefined {
    const d = this.deps.daysOff;
    return d ? d.daysOff(this.daysOffTargets()) : undefined;
  }

  /** What the team data loads with: the host's base and the chosen iterations' groups (FR-007). */
  teamContext(): TeamWorkContext | undefined {
    const base = this.deps.workBase?.();
    const current = this.deps.current();
    if (!base || !current || !this.teams) return undefined;
    const chosen = chosenIterationIds(this.teams, this.chosen);
    const groups = [
      ...(current.groups ?? []).filter((g) => chosen.has(g.sprint.id)),
      ...this.otherGroups(this.teams, this.chosen ?? [], current),
    ].sort(byStart);
    return { ...base, groups };
  }

  private connected(): boolean {
    return this.deps.connected ? this.deps.connected() : this.deps.current() !== undefined;
  }

  /** Whole team and the tab shown: the only case in which a member is read (SC-003). */
  private teamShown(): boolean {
    return (
      this.deps.people?.scope() === "team" && this.connected() && (this.deps.visible?.() ?? true)
    );
  }

  /**
   * Reads the members of the ticked teams. `missing`: only those never asked (a model is built at
   * every draw); else all of them, which the store serves from its one-hour cache.
   */
  private loadTicked(missing: boolean): void {
    const people = this.deps.people;
    if (!people || !this.teamShown()) return;
    const teams = people
      .teams()
      .filter((t) => t.projectId && (!missing || people.membersState(t.id) === undefined));
    if (teams.length === 0) return;
    // After this draw: the store tells its listeners when it starts, which redraws.
    queueMicrotask(() => void people.loadMembers(teams));
  }

  /**
   * Refresh (the page's, `romeo-azdo.refresh`), another organization or signed out: the members and the
   * offered teams are forgotten, and answers still on their way are dropped. If the teams had been
   * offered, Whole team shown, visible and connected reads them and their members again.
   */
  refreshPeople(): void {
    const people = this.deps.people;
    if (!people) return;
    const had = this.offered.state !== "idle";
    this.deps.daysOff?.clear();
    people.clear();
    this.offeredGeneration++;
    this.offered = { state: "idle", teams: [] };
    if (had && this.teamShown()) {
      void this.loadOffered().then(() => people.loadMembers(this.askable()));
    }
  }

  /** The tab was shown or hidden, or the connection changed: shown, Whole team reads what it lacks. */
  visibilityChanged(): void {
    this.loadTicked(false);
  }

  /** The picker opened: the teams it offers, then their members (read once an hour). */
  private async openPeople(): Promise<void> {
    const people = this.deps.people;
    if (!people || !this.teamShown()) return;
    await this.loadOffered();
    await people.loadMembers(this.askable());
  }

  /** Retry: the teams that failed are read again, and only those. */
  private async retryTeams(): Promise<void> {
    const people = this.deps.people;
    if (!people || !this.teamShown()) return;
    if (this.offered.state === "failed") {
      await this.loadOffered();
      // The teams just offered have no members yet.
      await people.loadMembers(
        this.askable().filter((t) => people.membersState(t.id) === undefined),
      );
    }
    const failed = this.askable().filter((t) => people.membersState(t.id)?.state === "failed");
    if (failed.length > 0) await people.loadMembers(failed, true);
  }

  /** The offered teams and the ticked ones, once each. */
  private askable(): TeamChoice[] {
    const out = new Map<string, TeamChoice>();
    for (const t of [...this.offered.teams, ...(this.deps.people?.teams() ?? [])])
      if (t.projectId && !out.has(t.id.toLowerCase())) out.set(t.id.toLowerCase(), t);
    return [...out.values()];
  }

  private async loadOffered(): Promise<void> {
    if (!this.deps.offeredTeams) {
      this.offered = { state: "ready", teams: [] };
      return;
    }
    const generation = this.offeredGeneration;
    this.offered = { state: "loading", teams: this.offered.teams };
    this.deps.update();
    try {
      const teams = await this.deps.offeredTeams();
      if (generation !== this.offeredGeneration) return;
      this.offered = { state: "ready", teams };
    } catch {
      if (generation !== this.offeredGeneration) return;
      // Unknown means silent: the picker says the teams could not be read, with Retry.
      this.offered = { state: "failed", teams: [] };
    }
    this.deps.update();
  }

  private build(): TimelineModel {
    if (!this.teams && !this.starting) void this.prepare();
    const first = this.input();
    if (first) {
      // Ask first, so the rows being read show as loading in this very model.
      let input = this.ask(first) ? (this.input() ?? first) : first;
      let model = buildTimelineModel(input);
      // The PRs under expanded rows (the user's or those that need them) are read once.
      if (this.askPrs(model)) {
        input = this.input() ?? input;
        model = buildTimelineModel(input);
      }
      return model;
    }
    return buildTimelineModel({
      items: new Map(),
      process: { types: [], bugTypes: [], hiddenTypes: [] },
      updates: new Map(),
      branches: this.deps.facts().branches,
      now: this.now(),
      view: this.deps.settings(),
    });
  }

  /** The list of 004, the facts or the settings changed. */
  sourceChanged(): void {
    // A current sprint may have changed: the extra iterations are worked out again on the next prepare.
    const project = this.deps.current()?.project;
    if (this.teams && project !== this.project) {
      // A new project: the reload shows at once (the Refresh button turns).
      this.refreshing = true;
      this.deps.update();
      void this.prepare();
    } else if (this.teams) void this.prepare();
    else this.deps.update();
  }

  /** The store's change: a new choice or Refresh reads the items again; a history redraws. */
  storeChanged(kind: "iterations" | "history"): void {
    if (kind === "history") this.deps.update();
    else {
      // FR-014: the footer says so at once; prepare() clears it when drawn.
      this.refreshing = true;
      this.deps.update();
      void this.prepare();
    }
  }

  async handle(message: Exclude<TimelineMessage, { type: "ready" }>): Promise<void> {
    switch (message.type) {
      case "chooseIterations":
        await this.deps.store.chooseIterations(message.ids);
        return;
      case "openItem":
        this.deps.openItem(message.id);
        return;
      case "expand": {
        // `ids`: the rows now expanded; a row expanded before and not listed is collapsed.
        const saved = this.expanded();
        const next: Record<string, boolean> = {};
        for (const [id, v] of Object.entries(saved)) next[id] = v && message.ids.includes(id);
        for (const id of message.ids) next[id] = true;
        await this.deps.storage.update(EXPANDED_KEY, next);
        this.deps.update();
        return;
      }
      case "hoverPr": {
        const found = this.findPr(message.key);
        if (!found) return;
        this.askPrDetails(found.ref, found.fact);
        return;
      }
      case "setOption":
        this.setOption(message.option);
        return;
      case "setScope":
        if (this.connected()) await this.deps.people?.setScope(message.scope);
        this.deps.update();
        return;
      case "togglePerson":
        await this.deps.people?.togglePerson(message.person);
        return;
      case "toggleTeam":
        await this.deps.people?.toggleTeam(message.team);
        return;
      case "clearPeople":
        await this.deps.people?.clearPeople();
        return;
      case "openPeople":
        await this.openPeople();
        return;
      case "retryTeam":
        await this.retryTeams();
        if (this.teamShown()) this.deps.work?.retry();
        return;
      case "foldPerson": {
        const id = this.personId(message.id);
        if (id === undefined) return;
        const folds = this.folds();
        await this.deps.storage.update(
          FOLDS_KEY,
          withPersonFolded(folds, id, !(personFold(folds, id).folded ?? false)),
        );
        this.deps.update();
        return;
      }
      case "foldPersonSection": {
        // The user's own sections are 014's (`fold`); only a person of the view has others.
        const id = this.personId(message.id);
        if (id === undefined || id === this.deps.current()?.meId) return;
        await this.deps.storage.update(
          FOLDS_KEY,
          withPersonSection(this.folds(), id, message.section, message.folded),
        );
        this.deps.update();
        return;
      }
      case "openPr": {
        const found = this.findPr(message.key);
        if (found) this.deps.openPr?.(found.fact);
        else {
          // Opening another person's PR in the browser changes nothing (FR-010).
          const other = this.otherPr(message.key);
          if (other) this.deps.openPr?.(other);
        }
        return;
      }
      case "createPr":
        // Only a task of the user's own list: another person's task has no such button (FR-010),
        // and an unknown one must not fall back to the checked-out branch.
        if (!this.ownsTask(message.taskId)) return;
        await this.deps.createPr?.(
          branchForTask(
            this.deps.current() ? allCards(this.deps.current()!.list) : [],
            message.taskId,
            this.deps.facts().branches.exists,
          ),
        );
        return;
      case "checkout":
        // Only a PR of the queue the page shows (FR-007: 009's own flow does the work).
        if (this.waitingKeys().includes(message.key)) await this.deps.checkout?.(message.key);
        return;
      case "refresh":
        // Reads the items of the other iterations once more; the store forgets its memory.
        this.extraKey = "";
        this.refreshing = true;
        this.deps.clearTeams?.();
        this.fields?.clear();
        this.deps.work?.refresh({ wait: true });
        // The members are read again when Whole team is shown (the picker asks again when opened).
        this.refreshPeople();
        this.deps.store.refresh();
        this.deps.reloadCurrent?.();
        // Shown at once: the reload redraws only when it ends.
        this.deps.update();
        return;
      case "fold": {
        const saved = this.folds();
        const now =
          saved[message.section] ?? defaultFolded(message.section, this.waitingKeys().length);
        await this.deps.storage.update(FOLDS_KEY, {
          ...saved,
          [message.section]: !now,
        });
        this.deps.update();
        return;
      }
      case "setFolds": {
        const next = { ...this.folds() };
        for (const id of message.sections) next[id] = message.folded;
        await this.deps.storage.update(FOLDS_KEY, next);
        this.deps.update();
        return;
      }
      case "filterFields":
      case "addFilterField":
      case "removeFilterField":
        this.fields?.handle(message);
        return;
      default:
        return;
    }
  }

  /** Commits and the linked tasks' updates of a PR: once each (the store holds them). */
  private askPrDetails(ref: PrRef, fact: PullRequestFact): void {
    this.deps.store.requestCommits(ref);
    const current = this.deps.current();
    const tasks: HistoryItem[] = [];
    for (const id of fact.workItemIds) {
      const w = current?.item(id);
      if (w)
        tasks.push({
          id,
          rev: w.rev ?? 0,
          project: str(w, "System.TeamProject") || current?.project || "",
        });
    }
    if (tasks.length) this.deps.store.request(tasks);
  }

  /** The page's choice of a view option: saved at once, the zoom after a pause (and its echo is ignored). */
  private setOption(option: TimelineOption): void {
    if (option.name !== "zoom") {
      void this.deps.saveOption?.(option.name, option.value);
      return;
    }
    const zoom = normalizeZoom(option.value);
    if (this.zoomTimer) clearTimeout(this.zoomTimer);
    this.zoomTimer = setTimeout(() => {
      this.zoomTimer = undefined;
      this.zoomWritten = { zoom, at: Date.now() };
      void this.deps.saveOption?.("zoom", zoom);
    }, ZOOM_SAVE_DELAY_MS);
  }

  /**
   * Whether a change of the settings is only the echo of the page's own zoom write: the page already draws
   * it, so the redraw is skipped. Other options changed at the same time are not echoes.
   */
  isOwnZoomEcho(changed: { zoom: boolean; others: boolean }): boolean {
    if (!changed.zoom || changed.others) return false;
    return isOwnZoomEcho(this.zoomWritten, Date.now(), this.deps.settings().zoom);
  }

  /** Keys of the PRs waiting for the user's review (009), when known. */
  private waitingKeys(): string[] {
    const waiting = this.deps.facts().reviews?.waiting;
    return waiting?.status === "known" ? waiting.value.map((r) => r.pr.key) : [];
  }

  private folds(): Folds {
    return this.deps.storage.get<Folds>(FOLDS_KEY) ?? {};
  }

  /** The id a person's folds are kept under: the user's, or one of the snapshot's, else none. */
  private personId(raw: string): string | undefined {
    const want = raw.toLowerCase();
    const me = this.deps.current()?.meId;
    if (me?.toLowerCase() === want) return me;
    return this.deps.work?.snapshot.people.find((p) => p.person.id.toLowerCase() === want)?.person
      .id;
  }

  /** The task is a task (or an item) of the user's own list. */
  private ownsTask(id: number): boolean {
    const current = this.deps.current();
    return (
      current !== undefined &&
      allCards(current.list).some((c) => c.id === id || c.rows.some((r) => r.id === id))
    );
  }

  /** A PR of the people's snapshot, by the page's key (its id): to open it, never to read more. */
  private otherPr(key: string): { repoId: string; repoName: string; id: number } | undefined {
    const snapshot = this.deps.work?.snapshot;
    // The linked PRs, and the ones that wait for somebody's review (015 US3).
    const prs = [
      ...(snapshot?.pullRequests.values() ?? []),
      ...(snapshot?.people.flatMap((p) => p.waiting.map((w) => w.pr)) ?? []),
    ];
    for (const pr of prs)
      if (String(pr.pullRequestId) === key)
        return {
          repoId: pr.repository.id,
          repoName: pr.repository.name,
          id: pr.pullRequestId,
        };
    return undefined;
  }

  /** What the store read of a PR's history, as another person's row shows it. */
  private otherHistory(key: string): PrHistoryOf | undefined {
    const h = this.deps.store.prHistory(key);
    if (!h) return undefined;
    if (h.state === "loading") return { loading: true };
    if (h.state === "error") return { failed: true };
    return {
      threads: h.threads as PhaseThread[],
      iterations: h.iterations as { createdDate: string; reason?: string }[],
      builds: h.builds as PhaseBuild[],
    };
  }

  /** The snapshot with the keys the descriptor reads gave to the hand-picked people (016). */
  private keyedSnapshot(snapshot: TeamSnapshot): TeamSnapshot {
    if (!this.deps.avatars) return snapshot;
    return {
      ...snapshot,
      people: snapshot.people.map((pw) =>
        pw.via === undefined ? { ...pw, person: this.withKey(pw.person) } : pw,
      ),
    };
  }

  /** Whole team: the snapshot the person sections are drawn from (015 US2). */
  private teamInput(current: CurrentList): TeamViewInput | undefined {
    const work = this.deps.work;
    if (!work || this.deps.people?.scope() !== "team") return undefined;
    return {
      scope: "team",
      snapshot: this.keyedSnapshot(work.snapshot),
      user: {
        id: current.meId,
        name: "You",
        ...(this.deps.user?.()?.uniqueName ? { uniqueName: this.deps.user()?.uniqueName } : {}),
      },
      history: (key) => this.otherHistory(key),
      stateUpdates: (id) => {
        const h = this.deps.store.history(id);
        const w = work.snapshot.items.get(id);
        return h?.state === "ready" && (!w || h.rev === w.rev)
          ? (h.updates as readonly StateUpdate[])
          : undefined;
      },
    };
  }

  private expanded(): Record<string, boolean> {
    return this.deps.storage.get<Record<string, boolean>>(EXPANDED_KEY) ?? {};
  }

  /** The facts of the pull requests of the rows, by lower-cased key. */
  private prFacts(): Map<string, PullRequestFact> {
    const { pullRequests } = this.deps.facts();
    const out = new Map<string, PullRequestFact>();
    if (pullRequests?.linked.status === "known")
      for (const f of Object.values(pullRequests.linked.value)) out.set(prKey(f.repoId, f.id), f);
    if (pullRequests?.mine.status === "known")
      for (const f of pullRequests.mine.value)
        if (!out.has(prKey(f.repoId, f.id))) out.set(prKey(f.repoId, f.id), f);
    // The reviews of 009's queue too: their badge opens the page of the pull request.
    const waiting = this.deps.facts().reviews?.waiting;
    if (waiting?.status === "known")
      for (const r of waiting.value)
        if (!out.has(prKey(r.pr.repoId, r.pr.id))) out.set(prKey(r.pr.repoId, r.pr.id), r.pr);
    return out;
  }

  /** The page's key of a pull request is its id as a string (`openPr`, `hoverPr`). */
  private findPr(key: string): { fact: PullRequestFact; ref: PrRef } | undefined {
    const fact = [...this.prFacts().values()].find((f) => String(f.id) === key);
    if (!fact) return undefined;
    return { fact, ref: this.refOf(fact) };
  }

  private refOf(fact: PullRequestFact): PrRef {
    const key = prKey(fact.repoId, fact.id);
    const answer = this.deps.answer?.(key);
    return {
      key,
      repoId: fact.repoId,
      id: fact.id,
      project: answer?.repository.project?.name ?? this.deps.current()?.project ?? "",
      fp: answer ? prFingerprint(answer) : "",
      closed: (answer?.status ?? fact.status) !== "active",
    };
  }

  /** What is known of each PR of the cards, and the histories already read. */
  private prData(current: CurrentList): {
    prData: Map<string, PrData>;
    taskUpdates: Map<number, readonly StateUpdate[]>;
  } {
    const prData = new Map<string, PrData>();
    const taskUpdates = new Map<number, readonly StateUpdate[]>();
    const facts = this.prFacts();
    const seen = new Set<number>();
    for (const [key, fact] of facts) {
      const answer = this.deps.answer?.(key);
      const h = this.deps.store.prHistory(key);
      const c = this.deps.store.commits(key);
      prData.set(key, {
        ...(answer ? { answer } : {}),
        status: {
          ci: fact.ci,
          conflicts: fact.conflicts,
          changesRequested: fact.changesRequested,
        },
        workItemIds: fact.workItemIds,
        ...(h?.state === "ready"
          ? {
              threads: h.threads as PhaseThread[],
              iterations: h.iterations as {
                createdDate: string;
                reason?: string;
              }[],
              builds: h.builds as PhaseBuild[],
            }
          : {}),
        ...(h?.state === "error" ? { failed: true } : {}),
        ...(c?.state === "ready" ? { commits: c.commits as CommitRef[] } : {}),
      });
      for (const id of fact.workItemIds) {
        if (seen.has(id)) continue;
        seen.add(id);
        const t = this.deps.store.history(id);
        const w = current.item(id);
        if (t?.state === "ready" && (!w || t.rev === w.rev))
          taskUpdates.set(id, t.updates as readonly StateUpdate[]);
      }
    }
    return { prData, taskUpdates };
  }

  /** Asks the history of the PRs under expanded rows that have none; true when it asked. */
  private askPrs(model: TimelineModel): boolean {
    const wanted: PrRef[] = [];
    const always = this.deps.settings().eventsAlwaysVisible;
    const byId = new Map([...this.prFacts().values()].map((f) => [`p${f.id}`, f]));
    for (const section of model.sections) {
      for (const row of section.rows) {
        if (!row.expanded) continue;
        for (const child of row.children ?? []) {
          const fact = child.kind === "pr" ? byId.get(child.id) : undefined;
          if (!fact) continue;
          const ref = this.refOf(fact);
          if (!ref.fp) continue; // the PR is not known yet
          if (always && !section.folded) this.askPrDetails(ref, fact);
          const held = this.deps.store.prHistory(ref.key);
          if (held?.state === "error") continue;
          if (held?.state === "loading") continue;
          if (held?.state === "ready" && (ref.closed || held.fp === ref.fp)) continue;
          wanted.push(ref);
        }
      }
    }
    wanted.push(...this.askOtherPrs(model));
    if (wanted.length === 0) return false;
    this.deps.store.requestPrs(wanted);
    return true;
  }

  /**
   * The history of the PRs under another person's expanded rows, as 014 US2 reads it (threads,
   * iterations, builds), each once, and never before the row is opened. Their commits are never read.
   */
  private askOtherPrs(model: TimelineModel): PrRef[] {
    const prs = this.deps.work?.snapshot.pullRequests;
    if (!prs || prs.size === 0) return [];
    const byPrId = new Map([...prs.values()].map((p) => [p.pullRequestId, p]));
    const wanted = new Map<string, PrRef>();
    for (const person of model.personSections) {
      if (person.you || person.folded) continue;
      for (const section of person.sections) {
        if (section.folded) continue;
        for (const row of section.rows) {
          if (!row.expanded) continue;
          for (const child of row.children ?? []) {
            if (child.kind !== "pr" || child.error) continue;
            const pr = byPrId.get(Number(child.id.slice(child.id.lastIndexOf("/") + 2)));
            if (!pr) continue;
            const key = prKey(pr.repository.id, pr.pullRequestId);
            const ref: PrRef = {
              key,
              repoId: pr.repository.id,
              id: pr.pullRequestId,
              project: pr.repository.project?.name ?? this.deps.current()?.project ?? "",
              fp: prFingerprint(pr),
              closed: pr.status !== "active",
            };
            const held = this.deps.store.prHistory(key);
            if (held?.state === "error" || held?.state === "loading") continue;
            if (held?.state === "ready" && (ref.closed || held.fp === ref.fp)) continue;
            wanted.set(key, ref);
          }
        }
      }
    }
    return [...wanted.values()];
  }

  private now(): Date {
    return (this.deps.now ?? (() => new Date()))();
  }

  /** Loads the teams, the choice and, when it changed, the items of the other iterations. */
  private async prepare(): Promise<void> {
    const generation = ++this.generation;
    this.starting = true;
    try {
      const teams = await this.deps.teams();
      const choices = await this.deps.store.choices();
      const chosen = choices.filter((c) => c.chosen).map((c) => c.id);
      const current = this.deps.current();
      this.project = current?.project;
      const key = this.otherKey(teams, chosen, current);
      let extra = this.extra;
      if (key !== this.extraKey) {
        const groups = this.otherGroups(teams, chosen, current);
        extra = groups.length ? await this.deps.otherIterations(groups) : undefined;
      }
      if (generation !== this.generation) return;
      this.teams = teams;
      this.chosen = chosen;
      this.extra = extra;
      this.extraKey = key;
    } catch {
      if (generation !== this.generation) return;
      // Unknown means silent: the page keeps what it draws; the next Refresh tries again.
      this.extraKey = "";
    } finally {
      if (generation === this.generation) {
        this.starting = false;
        this.refreshing = false;
      }
    }
    if (generation === this.generation) {
      this.deps.update();
      void this.loadReviewed();
    }
  }

  /** The earliest start of the sprints drawn, less a few days for the axis margin; undefined: none dated. */
  private axisStart(): number | undefined {
    if (!this.teams) return undefined;
    const chosen = chosenIterationIds(this.teams, this.chosen);
    const starts = this.teams
      .flatMap((t) => t.sprints)
      .filter((sp) => chosen.has(sp.id))
      .flatMap((sp) => {
        const t = sp.start ? Date.parse(sp.start) : Number.NaN;
        return Number.isNaN(t) ? [] : [t];
      });
    return starts.length ? Math.min(...starts) - AXIS_MARGIN_DAYS * 86_400_000 : undefined;
  }

  /** 022: reads the reviewed PRs for the axis; with the option off nothing is read and nothing is kept. */
  private async loadReviewed(): Promise<void> {
    const seq = ++this.reviewedSeq;
    const read = this.deps.reviewed;
    const since = this.axisStart();
    if (!read || since === undefined || this.deps.settings().showReviews === false) {
      this.reviewed = undefined;
      this.deps.stopReviewed?.();
      return;
    }
    let got: readonly ReviewedPr[] | undefined;
    try {
      got = await read(since);
    } catch {
      got = undefined;
    }
    if (seq !== this.reviewedSeq) return;
    this.reviewed = got;
    this.deps.update();
  }

  /** The chosen sprints that no current sprint of 004's list covers, as groups. */
  private otherGroups(
    teams: readonly Team[],
    chosen: readonly string[],
    current: CurrentList | undefined,
  ): SprintGroup[] {
    const have = new Set(current?.list.groups.map((g) => g.sprint.id));
    const groups = new Map<string, SprintGroup>();
    for (const team of teams) {
      for (const sprint of team.sprints) {
        if (!chosen.includes(sprint.id) || have.has(sprint.id)) continue;
        const g = groups.get(sprint.id);
        if (g) g.teams.push(team);
        else groups.set(sprint.id, { sprint, teams: [team] });
      }
    }
    return [...groups.values()].sort(byStart);
  }

  private otherKey(
    teams: readonly Team[],
    chosen: readonly string[],
    current: CurrentList | undefined,
  ): string {
    return this.otherGroups(teams, chosen, current)
      .map((g) => g.sprint.id)
      .sort()
      .join(",");
  }

  private input(): ViewModelInput | undefined {
    const current = this.deps.current();
    if (!current || !this.teams) return undefined;
    const groups = [...current.list.groups, ...(this.extra?.list.groups ?? [])].sort(byStart);
    const items = new Map<number, WorkItem>(this.extra?.items);
    const updates = new Map<number, readonly StateUpdate[]>();
    const pending = new Set<number>();
    for (const g of groups) {
      for (const list of [g.cards, g.other]) {
        for (const card of [...list.open, ...list.closed]) {
          const w = current.item(card.id) ?? items.get(card.id);
          if (w) items.set(card.id, w);
          const h = this.deps.store.history(card.id);
          if (h?.state === "loading") pending.add(card.id);
          else if (h?.state === "ready" && (!w || h.rev === w.rev))
            updates.set(card.id, h.updates as readonly StateUpdate[]);
        }
      }
    }
    const { pullRequests, branches, reviews } = this.deps.facts();
    const view = this.deps.settings();
    const teamColors = this.deps.teamColors?.();
    const { prData, taskUpdates } = this.prData(current);
    const expanded = new Map(Object.entries(this.expanded()));
    const team = this.teamInput(current);
    const daysOff = this.heldDaysOff();
    const uniqueName = this.deps.user?.()?.uniqueName;
    const backlogs = this.deps.workBase?.()?.backlogs;
    return {
      ...(backlogs ? { backlogs } : {}),
      list: { groups },
      items,
      process: current.process,
      ...(this.deps.resolvedCountsAsDone?.() ? { resolvedCountsAsDone: true } : {}),
      prData,
      taskUpdates,
      meId: current.meId,
      ...(uniqueName ? { meUniqueName: uniqueName } : {}),
      ...(daysOff ? { daysOff } : {}),
      expanded,
      teams: this.teams,
      ...(this.chosen ? { chosenIds: this.chosen } : {}),
      updates,
      pending,
      ...(pullRequests ? { pullRequests } : {}),
      ...(reviews ? { reviews } : {}),
      ...(this.deps.reviewOverdueDays ? { reviewOverdueDays: this.deps.reviewOverdueDays() } : {}),
      ...(this.deps.reviewDueSoonHours
        ? { reviewDueSoonHours: this.deps.reviewDueSoonHours() }
        : {}),
      ...(this.deps.includeOptional ? { includeOptional: this.deps.includeOptional() } : {}),
      ...(view.showReviews !== false && this.reviewed ? { reviewedByMe: this.reviewed } : {}),
      branches,
      now: this.now(),
      showWeekends: view.showWeekends,
      groupCompleted: view.groupCompleted,
      eventsAlwaysVisible: view.eventsAlwaysVisible,
      asleepAfterDays: view.asleepAfterDays,
      ...(view.showReviews !== undefined ? { showReviews: view.showReviews } : {}),
      ...(teamColors ? { teamColors } : {}),
      view,
      folded: this.folds(),
      ...(team ? { team } : {}),
    };
  }

  /** Asks the histories of the rows drawn that have none (an error is not asked again until Refresh). */
  private ask(input: ViewModelInput): boolean {
    const current = this.deps.current();
    const wanted: HistoryItem[] = [];
    for (const id of new Set([...historyIds(input), ...teamHistoryIds(input)])) {
      if (this.deps.store.history(id)?.state === "error") continue;
      const w = input.items.get(id) ?? input.team?.snapshot.items.get(id);
      if (!w) continue;
      wanted.push({
        id,
        rev: w.rev ?? 0,
        project: str(w, "System.TeamProject") || current?.project || "",
      });
    }
    if (wanted.length === 0) return false;
    this.deps.store.request(wanted);
    return true;
  }
}
