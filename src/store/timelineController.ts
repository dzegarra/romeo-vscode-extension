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
import { defaultFolded, type SectionId } from "../core/timeline/sections";
import type { StateUpdate } from "../core/timeline/states";
import type { TimelineModel, TimelineView } from "../core/timeline/types";
import { isOwnZoomEcho, normalizeZoom, ZOOM_SAVE_DELAY_MS } from "../core/timeline/zoom";
import type { CommitRef } from "../core/timeline/codingStart";
import type { PhaseBuild, PhaseThread } from "../core/timeline/phases";
import {
  buildTimelineModel,
  historyIds,
  type PrData,
  type ViewModelInput,
} from "../core/timeline/viewModel";
import type { TimelineMessage, TimelineOption } from "../webview/timelineProtocol";
import type { IterationItems } from "./timelineIterations";
import type { HistoryItem, PrRef, Storage, TimelineStore } from "./timelineStore";

// The glue between the Sprint timeline's stores and its view model (014 T015): builds the
// `ViewModelInput` from what the host already holds, asks the histories of the rows drawn, reads
// the items of chosen iterations that are not current sprints (on a change of the choice and on
// Refresh only), and routes the page's messages. The model is always sent whole: it is a few KB
// even for a hundred rows, and the footer's loading text changes with every history that arrives.

/** The footer's text while Refresh reloads the teams and iterations. */
export const REFRESHING = "Refreshing the timeline";

export const FOLDS_KEY = "ado.timeline.folds";
/** Expanded (true) or collapsed (false) per row id (FR-008). */
export const EXPANDED_KEY = "ado.timeline.expanded";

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
  process: ProcessModel;
  meId: string;
  project: string;
  item: (id: number) => WorkItem | undefined;
}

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
  /** Reloads 004's list, so the items of newly current sprints appear. */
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
  /** Writes `ado.timeline.<name>` (user settings). */
  saveOption?: (
    name: TimelineOption["name"],
    value: TimelineOption["value"],
  ) => void | PromiseLike<void>;
  /** `workspaceState`. */
  storage: Storage;
  openItem: (id: number) => void;
  now?: () => Date;
}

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
  private starting = false;
  /** Refresh was pressed and its reload has not ended: the footer says so. */
  private refreshing = false;
  /** The project the controller last prepared for (a change reloads everything). */
  private project: string | undefined;
  private zoomTimer: ReturnType<typeof setTimeout> | undefined;
  private zoomWritten: { zoom: number; at: number } | undefined;

  constructor(private readonly deps: TimelineControllerDeps) {}

  /** What the page draws now. Starts loading what is missing, then redraws by itself. */
  model(): TimelineModel {
    const model = this.build();
    if (!this.refreshing) return model;
    if (model.footer.loading !== "") return { ...model, refreshing: true };
    return { ...model, refreshing: true, footer: { ...model.footer, loading: REFRESHING } };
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
    else void this.prepare();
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
      case "openPr": {
        const found = this.findPr(message.key);
        if (found) this.deps.openPr?.(found.fact);
        return;
      }
      case "createPr":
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
        this.deps.store.refresh();
        this.deps.reloadCurrent?.();
        // Shown at once: the reload redraws only when it ends.
        this.deps.update();
        return;
      case "fold": {
        const saved = this.folds();
        const now =
          saved[message.section] ?? defaultFolded(message.section, this.waitingKeys().length);
        await this.deps.storage.update(FOLDS_KEY, { ...saved, [message.section]: !now });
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

  private folds(): Partial<Record<SectionId, boolean>> {
    return this.deps.storage.get<Partial<Record<SectionId, boolean>>>(FOLDS_KEY) ?? {};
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
        status: { ci: fact.ci, conflicts: fact.conflicts, changesRequested: fact.changesRequested },
        workItemIds: fact.workItemIds,
        ...(h?.state === "ready"
          ? {
              threads: h.threads as PhaseThread[],
              iterations: h.iterations as { createdDate: string; reason?: string }[],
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
    if (wanted.length === 0) return false;
    this.deps.store.requestPrs(wanted);
    return true;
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
    if (generation === this.generation) this.deps.update();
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
    const { prData, taskUpdates } = this.prData(current);
    const expanded = new Map(Object.entries(this.expanded()));
    return {
      list: { groups },
      items,
      process: current.process,
      prData,
      taskUpdates,
      meId: current.meId,
      expanded,
      teams: this.teams,
      ...(this.chosen ? { chosenIds: this.chosen } : {}),
      updates,
      pending,
      ...(pullRequests ? { pullRequests } : {}),
      ...(reviews ? { reviews } : {}),
      branches,
      now: this.now(),
      showWeekends: view.showWeekends,
      dimCompleted: view.dimCompleted,
      groupCompleted: view.groupCompleted,
      eventsAlwaysVisible: view.eventsAlwaysVisible,
      asleepAfterDays: view.asleepAfterDays,
      view,
      folded: this.folds(),
    };
  }

  /** Asks the histories of the rows drawn that have none (an error is not asked again until Refresh). */
  private ask(input: ViewModelInput): boolean {
    const current = this.deps.current();
    const wanted: HistoryItem[] = [];
    for (const id of historyIds(input)) {
      if (this.deps.store.history(id)?.state === "error") continue;
      const w = input.items.get(id);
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
