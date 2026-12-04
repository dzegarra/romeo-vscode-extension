import { Emitter } from "../core/emitter";
import type { Alert } from "../core/rules/alerts";
import {
  NO_BRANCH_FACTS,
  NO_PULL_REQUEST_FACTS,
  NO_REVIEW_FACTS,
  type BranchFacts,
  type PullRequestFacts,
  type ReviewFacts,
} from "../core/sidebar/inputs";
import { NO_FILTERS, parseFilterSet, type FilterSet } from "../webview/protocol";
import type { MyWorkState } from "./myWorkStore";

// The sidebar's inputs (010 T011): the list of 004 (whose sprint groups carry 003's teams), the
// optional facts of 007–009 as Known values, the filter choices and the search text. The store
// makes no request of its own (constitution IV): it only gathers what other stores read.

/** The part of VS Code's `Memento` the store needs (`context.globalState`). */
export interface StateStorage {
  get<T>(key: string): T | undefined;
  update(key: string, value: unknown): Thenable<void> | Promise<void>;
}

export interface ProjectRef {
  org: string;
  project: string;
}

export interface SidebarDeps {
  myWork: {
    readonly state: MyWorkState;
    onDidChange(l: (s: MyWorkState) => void): { dispose(): void };
  };
  /** `globalState`: personal, per machine, never workspace settings (FR-009). */
  storage: StateStorage;
  /** The connected project, if any. */
  project: () => ProjectRef | undefined;
}

export interface SidebarInputs {
  list: MyWorkState;
  branches: BranchFacts;
  pullRequests: PullRequestFacts;
  reviews: ReviewFacts;
  filters: FilterSet;
  search: string;
  /** A revealed work item: it passes every filter until the next filter change (Edge Cases). */
  revealId?: number;
  /** 025: "Show only these" of the alerts banner is on (memory only, off at start). */
  onlyAlerts?: true;
}

/** `sidebar.filters:<org>/<project>`, lower case: type names are per project (research R7). */
export const filtersKey = (p: ProjectRef): string =>
  `sidebar.filters:${p.org}/${p.project}`.toLowerCase();

export class SidebarStore {
  private readonly changed = new Emitter<SidebarInputs>();
  readonly onDidChange = this.changed.event;
  private branches: BranchFacts = NO_BRANCH_FACTS;
  private pullRequests: PullRequestFacts = NO_PULL_REQUEST_FACTS;
  private reviews: ReviewFacts = NO_REVIEW_FACTS;
  private search = "";
  private revealId: number | undefined;
  private onlyAlerts = false;
  private alerts: ReadonlyMap<number, readonly Alert[]> = new Map();
  private readonly subscription: { dispose(): void };

  constructor(private readonly deps: SidebarDeps) {
    this.subscription = deps.myWork.onDidChange(() => this.fire());
  }

  get inputs(): SidebarInputs {
    return {
      list: this.deps.myWork.state,
      branches: this.branches,
      pullRequests: this.pullRequests,
      reviews: this.reviews,
      filters: this.filters,
      search: this.search,
      ...(this.revealId !== undefined ? { revealId: this.revealId } : {}),
      ...(this.onlyAlerts ? { onlyAlerts: true as const } : {}),
    };
  }

  /** The filter choices of the connected project; the default (nothing hidden) without one. */
  get filters(): FilterSet {
    const p = this.deps.project();
    if (!p) return NO_FILTERS;
    // A missing key reads as empty; an old set (before 019) still loads (FR-003).
    return parseFilterSet(this.deps.storage.get<unknown>(filtersKey(p))) ?? NO_FILTERS;
  }

  async setFilters(filters: FilterSet): Promise<void> {
    const p = this.deps.project();
    if (!p) return;
    await this.deps.storage.update(filtersKey(p), parseFilterSet(filters) ?? NO_FILTERS);
    this.revealId = undefined;
    this.fire();
  }

  /** Reset to default; Show all also clears the search (story 4.6). One change. */
  async resetFilters(clearSearch: boolean): Promise<void> {
    const p = this.deps.project();
    if (clearSearch) this.search = "";
    this.revealId = undefined;
    if (p) await this.deps.storage.update(filtersKey(p), undefined);
    this.fire();
  }

  /** The search text, kept in memory only (a search is a moment, not a preference). */
  setSearch(text: string): void {
    const t = text.trim();
    if (t === this.search) return;
    this.search = t;
    this.fire();
  }

  /** 025: the alerts banner's Show only these; a moment, not a preference, so it is kept in memory only. */
  setOnlyAlerts(on: boolean): void {
    if (on === this.onlyAlerts) return;
    this.onlyAlerts = on;
    this.fire();
  }

  /**
   * 025: the alerts the last render found, with their fixes (host only: the page never gets them).
   * Held without firing: the render that found them is the one that calls this.
   */
  setAlerts(items: readonly { id: number; alerts: readonly Alert[] }[]): void {
    this.alerts = new Map(items.map((i) => [i.id, i.alerts]));
  }

  /** The alerts of an item as the last render found them (with their fix); none: empty. */
  alertsOf(id: number): readonly Alert[] {
    return this.alerts.get(id) ?? [];
  }

  /** Lets a revealed item through the filters and the search (research R8). */
  reveal(id: number): void {
    this.revealId = id;
    this.fire();
  }

  setBranchFacts(f: BranchFacts): void {
    this.branches = f;
    this.fire();
  }

  setPullRequestFacts(f: PullRequestFacts): void {
    this.pullRequests = f;
    this.fire();
  }

  setReviewFacts(f: ReviewFacts): void {
    this.reviews = f;
    this.fire();
  }

  private fire(): void {
    this.changed.fire(this.inputs);
  }

  dispose(): void {
    this.subscription.dispose();
    this.changed.dispose();
  }
}
