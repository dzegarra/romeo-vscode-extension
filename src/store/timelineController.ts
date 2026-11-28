import { str } from "../core/myWork/fields";
import type { MyWorkList, WorkItem } from "../core/myWork/model";
import type { ProcessModel } from "../core/process/model";
import type { BranchFacts, PullRequestFacts } from "../core/sidebar/inputs";
import type { Sprint, SprintGroup, Team } from "../core/sprints/model";
import { DEFAULT_FOLDED, type SectionId } from "../core/timeline/sections";
import type { StateUpdate } from "../core/timeline/states";
import type { TimelineModel } from "../core/timeline/types";
import { buildTimelineModel, historyIds, type ViewModelInput } from "../core/timeline/viewModel";
import type { TimelineMessage } from "../webview/timelineProtocol";
import type { IterationItems } from "./timelineIterations";
import type { HistoryItem, Storage, TimelineStore } from "./timelineStore";

// The glue between the Sprint timeline's stores and its view model (014 T015): builds the
// `ViewModelInput` from what the host already holds, asks the histories of the rows drawn, reads
// the items of chosen iterations that are not current sprints (on a change of the choice and on
// Refresh only), and routes the page's messages. The model is always sent whole: it is a few KB
// even for a hundred rows, and the footer's loading text changes with every history that arrives.

export const FOLDS_KEY = "ado.timeline.folds";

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
    "choices" | "chooseIterations" | "request" | "history" | "refresh" | "onDidChange"
  >;
  /** Redraws the page with `model()`. */
  update: () => void;
  /** 004's list; undefined while it is not ready. */
  current: () => CurrentList | undefined;
  /** The followed teams with their sprints (003). */
  teams: () => Promise<Team[]>;
  /** The items of these sprints, which are not current ones. */
  otherIterations: (groups: SprintGroup[]) => Promise<IterationItems>;
  facts: () => {
    pullRequests?: PullRequestFacts;
    branches: Pick<BranchFacts, "current" | "worktrees">;
  };
  settings: () => { showWeekends: boolean; dimCompleted: boolean };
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

  constructor(private readonly deps: TimelineControllerDeps) {}

  /** What the page draws now. Starts loading what is missing, then redraws by itself. */
  model(): TimelineModel {
    if (!this.teams && !this.starting) void this.prepare();
    const first = this.input();
    if (first) {
      // Ask first, so the rows being read show as loading in this very model.
      return buildTimelineModel(this.ask(first) ? (this.input() ?? first) : first);
    }
    return buildTimelineModel({
      items: new Map(),
      process: { types: [], bugTypes: [], hiddenTypes: [] },
      updates: new Map(),
      branches: this.deps.facts().branches,
      now: this.now(),
    });
  }

  /** The list of 004, the facts or the settings changed. */
  sourceChanged(): void {
    // A current sprint may have changed: the extra iterations are worked out again on the next prepare.
    if (this.teams) void this.prepare();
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
      case "refresh":
        // Reads the items of the other iterations once more; the store forgets its memory.
        this.extraKey = "";
        this.deps.store.refresh();
        return;
      case "fold": {
        const saved = this.folds();
        const now = saved[message.section] ?? DEFAULT_FOLDED[message.section];
        await this.deps.storage.update(FOLDS_KEY, { ...saved, [message.section]: !now });
        this.deps.update();
        return;
      }
      default:
        return;
    }
  }

  private folds(): Partial<Record<SectionId, boolean>> {
    return this.deps.storage.get<Partial<Record<SectionId, boolean>>>(FOLDS_KEY) ?? {};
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
      if (generation === this.generation) this.starting = false;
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
    const { pullRequests, branches } = this.deps.facts();
    const { showWeekends, dimCompleted } = this.deps.settings();
    return {
      list: { groups },
      items,
      process: current.process,
      teams: this.teams,
      ...(this.chosen ? { chosenIds: this.chosen } : {}),
      updates,
      pending,
      ...(pullRequests ? { pullRequests } : {}),
      branches,
      now: this.now(),
      showWeekends,
      dimCompleted,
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
