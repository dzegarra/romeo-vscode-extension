import { Emitter } from "../core/emitter";
import type { MenuFlagsMap } from "../core/menu/viewFlags";
import {
  parseDetailsMessage,
  type DetailsActionName,
  type DetailsHostMessage,
  type DetailsMessage,
  type DetailsViewModel,
} from "../webview/detailsProtocol";
import { PageChannel } from "./pageChannel";
import type { ViewMeasures } from "./viewMeasures";

// The details panels (012, research R9, data-model PanelSet): one reused panel with a history
// (open pushes, Back pops) and one panel per pinned item. Nothing is persisted or restored. The
// set does not import `vscode` (it is unit-tested in Node) and does not know the store: what it
// needs comes in through `DetailsPanelsDeps`; `detailsPanelHost.ts` supplies the real panels.

export interface Disposable {
  dispose(): void;
}

type Event<T> = (listener: (value: T) => void) => Disposable;

/** The part of `vscode.WebviewPanel` the set uses. */
export interface PanelLike {
  title: string;
  readonly visible: boolean;
  readonly webview: {
    postMessage(message: DetailsHostMessage): PromiseLike<boolean> | boolean;
    onDidReceiveMessage: Event<unknown>;
  };
  onDidChangeViewState: Event<unknown>;
  onDidDispose: Event<void>;
  /** Brings the panel forward (in its own column). */
  reveal(): void;
  dispose(): void;
}

/**
 * The flows the page's `action` message starts (012, research R7), each for the panel's item. The
 * rules (which branch, which pull request, the confirmations) are the flows' own: the set only
 * routes, then draws the panel again from the stores.
 */
export interface DetailsFlows {
  createBranch(id: number): void | Promise<void>;
  checkout(id: number): void | Promise<void>;
  createPullRequest(id: number): void | Promise<void>;
  publish(id: number): void | Promise<void>;
  openPullRequest(id: number): void | Promise<void>;
  deleteBranch(id: number): void | Promise<void>;
  /** The item's branch row this repository (any case) and branch name name; undefined: not a row of the item. */
  branchRow(
    id: number,
    repoId: string,
    branch: string,
  ): { repoId: string; branch: string } | undefined;
  /** 013: Create PR of a row (the flow of 008, then the facts are read again). */
  createBranchPullRequest(
    id: number,
    row: { repoId: string; branch: string },
  ): void | Promise<void>;
  /** 013: opens a pull request of the row; one that is not the row's is ignored. */
  openBranchPullRequest(
    id: number,
    row: { repoId: string; branch: string },
    prId: number,
  ): void | Promise<void>;
}

export interface DetailsPanelsDeps {
  /** A new webview panel (in the active editor column, `retainContextWhenHidden: false`, the strict shell). */
  createPanel: (title: string) => PanelLike;
  /** What the page draws for an id (its `nav` is filled in by the set). */
  model: (id: number) => DetailsViewModel;
  /** The page is shown for an id: the store reads it. Also called again on Reload. */
  opened: (id: number) => void;
  reload: (id: number) => void;
  /** The page's state move: the item of the panel, the state and the revision the page showed. */
  moveState?: (id: number, to: string, rev: number) => void;
  /** The page's Add task under the item: the title and the chosen task type (absent: the default). */
  addTask?: (id: number, title: string, taskType?: string) => void;
  /** Asks which of the task types to add (a QuickPick); undefined: cancelled, nothing is written. */
  pickTaskType?: (types: readonly string[]) => PromiseLike<string | undefined>;
  /** The page's activity section was scrolled into view: the store reads it (once per item). */
  activityVisible?: (id: number) => void;
  /** The page's Sign in: starts the sign-in. */
  signIn?: () => void;
  /** The web page of the item (`undefined` id of the message: the panel's own item). */
  openWeb: (id: number) => void;
  /** The page's "Show in Release planner" (042/FR-014), with the panel's item. */
  showInPlanner?: (id: number) => void;
  /** `vscode.env.openExternal`, called with http or https URLs only. */
  openExternal: (url: string) => void;
  /**
   * Ids no panel shows any more (not as an item, not in the reused panel's Back history): what is
   * kept for them can be forgotten.
   */
  closed?: (ids: number[]) => void;
  /** What the host knows of each target the panel of this item draws (017); posted after the model. */
  menuFlags?: (id: number) => MenuFlagsMap;
  /** The collector of "Developer: measure views" (037); absent: nothing is measured. */
  measures?: ViewMeasures;
  /** The flows of the page's `action` message. */
  flows?: DetailsFlows;
  /** The messages of later stories (`addTask`, `activityVisible`) with the panel's item. */
  onMessage?: (id: number, message: DetailsMessage) => void;
}

interface Entry {
  readonly panel: PanelLike;
  pinned: boolean;
  id: number;
  history: number[];
  ready: boolean;
  closing: boolean;
  /** The model's numbered path to the page (037). */
  readonly channel: PageChannel;
  readonly subscriptions: Disposable[];
}

export function isWebUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export class DetailsPanels implements Disposable {
  private reused: Entry | undefined;
  private readonly pinned = new Map<number, Entry>();
  private readonly visibleEmitter = new Emitter<number[]>();
  private lastVisible = "";
  private disposing = false;
  /** The branch rows whose Create PR flow runs, by item (013): the model marks them `creating`. */
  private readonly creating = new Map<number, Set<string>>();
  /** Fires with the ids of the visible panels when they change; the store reads only those. */
  readonly onDidChangeVisibleIds = this.visibleEmitter.event;

  constructor(private readonly deps: DetailsPanelsDeps) {}

  /** The ids the visible panels show. */
  visibleIds(): number[] {
    return this.entries()
      .filter((e) => e.panel.visible)
      .map((e) => e.id);
  }

  /** The ids of every open panel (visible or not). */
  openIds(): number[] {
    return this.entries().map((e) => e.id);
  }

  /** The item the reused panel shows. */
  get currentId(): number | undefined {
    return this.reused?.id;
  }

  /** Shows an item: its pinned panel when it has one, else the reused panel (pushes history). */
  open(id: number): void {
    const pinned = this.pinned.get(id);
    if (pinned) {
      pinned.panel.reveal();
      this.changed();
      return;
    }
    const reused = this.reused;
    if (!reused) {
      this.reused = this.create(id, false);
      return;
    }
    if (reused.id !== id) {
      reused.history.push(reused.id);
      reused.id = id;
      this.refresh(reused);
      this.deps.opened(id);
    }
    reused.panel.reveal();
    this.changed();
  }

  /** Back in the reused panel: the previous item. */
  back(): void {
    const reused = this.reused;
    const previous = reused?.history.pop();
    if (!reused || previous === undefined) return;
    const left = reused.id;
    reused.id = previous;
    this.refresh(reused);
    this.deps.opened(previous);
    this.reportClosed([left]);
    this.changed();
  }

  /** Moves the reused panel's item to a panel of its own; the reused one goes back or closes. */
  pin(): void {
    const reused = this.reused;
    if (!reused) return;
    const id = reused.id;
    const existing = this.pinned.get(id);
    if (existing) existing.panel.reveal();
    else this.create(id, true);
    const previous = reused.history.pop();
    if (previous === undefined) {
      this.reused = undefined;
      this.close(reused);
    } else {
      reused.id = previous;
      this.refresh(reused);
      this.deps.opened(previous);
    }
    this.changed();
  }

  /**
   * Unpin on a pinned tab: its item returns to the reused panel. Without a reused panel the tab
   * becomes the reused panel in place; with one, the item opens there (history pushed) and the
   * pinned tab closes.
   */
  private unpin(entry: Entry): void {
    if (!entry.pinned || this.pinned.get(entry.id) !== entry) return;
    const id = entry.id;
    this.pinned.delete(id);
    const reused = this.reused;
    if (!reused) {
      entry.pinned = false;
      entry.history = [];
      this.reused = entry;
      this.send(entry);
      this.changed();
      return;
    }
    entry.pinned = false;
    if (reused.id !== id) {
      reused.history.push(reused.id);
      reused.id = id;
      this.refresh(reused);
      this.deps.opened(id);
    }
    reused.panel.reveal();
    this.close(entry);
    this.changed();
  }

  /** The facts of these ids changed (or the store read them): posts the model to their panels. */
  update(ids?: readonly number[]): void {
    for (const e of this.entries()) {
      if (ids === undefined || ids.includes(e.id)) this.send(e);
    }
  }

  dispose(): void {
    this.disposing = true;
    for (const e of this.entries()) this.close(e);
    this.reused = undefined;
    this.pinned.clear();
    this.visibleEmitter.dispose();
  }

  private entries(): Entry[] {
    return [...(this.reused ? [this.reused] : []), ...this.pinned.values()];
  }

  private create(id: number, pinned: boolean): Entry {
    const panel = this.deps.createPanel(titleOf(id));
    const entry: Entry = {
      panel,
      pinned,
      id,
      history: [],
      ready: false,
      closing: false,
      channel: new PageChannel({
        post: (m) => void panel.webview.postMessage(m),
        isVisible: () => entry.ready && panel.visible && !entry.closing,
        ...(this.deps.measures
          ? { measure: { view: "details", measures: this.deps.measures } }
          : {}),
      }),
      subscriptions: [],
    };
    if (pinned) this.pinned.set(id, entry);
    entry.subscriptions.push(
      panel.webview.onDidReceiveMessage((raw) => this.receive(entry, raw)),
      panel.onDidChangeViewState(() => {
        // A hidden page is destroyed (no retained context): its `ready` comes again when shown.
        if (!panel.visible) entry.ready = false;
        this.changed();
      }),
      panel.onDidDispose(() => {
        if (entry.closing) return;
        entry.closing = true;
        if (this.reused === entry) this.reused = undefined;
        if (this.pinned.get(entry.id) === entry) this.pinned.delete(entry.id);
        for (const s of entry.subscriptions) s.dispose();
        entry.channel.dispose();
        this.reportClosed([entry.id, ...entry.history]);
        this.changed();
      }),
    );
    this.deps.opened(id);
    this.changed();
    return entry;
  }

  private close(entry: Entry): void {
    if (entry.closing) return;
    entry.closing = true;
    if (entry.pinned && this.pinned.get(entry.id) === entry) this.pinned.delete(entry.id);
    for (const s of entry.subscriptions) s.dispose();
    entry.channel.dispose();
    entry.panel.dispose();
    this.reportClosed([entry.id, ...entry.history]);
  }

  /** Reports the candidates no panel shows nor keeps in a Back history. */
  private reportClosed(candidates: readonly number[]): void {
    if (this.disposing || !this.deps.closed) return;
    const shown = new Set<number>();
    for (const e of this.entries()) {
      shown.add(e.id);
      for (const h of e.history) shown.add(h);
    }
    const ids = [...new Set(candidates)].filter((id) => !shown.has(id));
    if (ids.length > 0) this.deps.closed(ids);
  }

  /** The reused panel changed item: its page is told as soon as the model is there. */
  private refresh(entry: Entry): void {
    this.send(entry);
  }

  private send(entry: Entry): void {
    if (entry.closing) return;
    const buildStart = performance.now();
    const base = this.deps.model(entry.id);
    const backTo = entry.pinned ? undefined : entry.history.at(-1);
    const running = this.creating.get(entry.id);
    const branches =
      running && running.size > 0
        ? {
            ...base.branches,
            rows: base.branches.rows.map((r) =>
              r.repoId !== undefined && running.has(rowKey(r.repoId, r.name))
                ? { ...r, creating: true as const }
                : r,
            ),
          }
        : base.branches;
    const model: DetailsViewModel = {
      ...base,
      branches,
      id: entry.id,
      nav: {
        canGoBack: backTo !== undefined,
        pinned: entry.pinned,
        ...(backTo !== undefined ? { backTo } : {}),
      },
    };
    const buildMs = performance.now() - buildStart;
    entry.panel.title = base.header ? `#${entry.id} ${base.header.title}` : titleOf(entry.id);
    if (!entry.ready || !entry.panel.visible) return;
    entry.channel.send(model, buildMs);
    const flags = this.deps.menuFlags?.(entry.id);
    if (flags) void entry.panel.webview.postMessage({ type: "menuFlags", flags });
  }

  private receive(entry: Entry, raw: unknown): void {
    // `resync` and `renders` belong to the page channel.
    if (
      typeof raw === "object" &&
      raw !== null &&
      entry.channel.intercept(raw as Record<string, unknown>)
    )
      return;
    const m = parseDetailsMessage(raw);
    if (!m) return;
    switch (m.type) {
      case "ready":
        entry.ready = true;
        entry.channel.syncMeasure();
        this.send(entry);
        return;
      case "open":
        this.open(m.id);
        return;
      case "back":
        if (!entry.pinned) this.back();
        return;
      case "pin":
        if (!entry.pinned) this.pin();
        return;
      case "unpin":
        this.unpin(entry);
        return;
      case "reload":
        this.deps.reload(entry.id);
        return;
      case "moveState":
        // `id`: a task of the panel's item; without it, the item itself.
        this.deps.moveState?.(m.id ?? entry.id, m.to, m.rev);
        return;
      case "addTask":
        void this.addTask(entry.id, m.title, m.taskType);
        return;
      case "activityVisible":
        this.deps.activityVisible?.(entry.id);
        return;
      case "signIn":
        this.deps.signIn?.();
        return;
      case "showInPlanner":
        this.deps.showInPlanner?.(entry.id);
        return;
      case "openWeb":
        this.deps.openWeb(m.id ?? entry.id);
        return;
      case "openLink":
        if (isWebUrl(m.url)) this.deps.openExternal(m.url);
        return;
      case "action":
        void this.act(entry.id, m.action);
        return;
      case "branchAction":
        void this.branchAction(entry.id, m);
        return;
      default:
        this.deps.onMessage?.(entry.id, m);
    }
  }

  /** Several task types and none chosen by the page: ask first; cancelled writes nothing. */
  private async addTask(id: number, title: string, taskType: string | undefined): Promise<void> {
    let type = taskType;
    const types = this.deps.model(id).children.taskTypes;
    if (type === undefined && types.length > 1 && this.deps.pickTaskType) {
      try {
        type = await this.deps.pickTaskType(types);
      } catch {
        return;
      }
      if (type === undefined) return;
    }
    if (!this.disposing) this.deps.addTask?.(id, title, type);
  }

  /** Runs the flow of an action for an item, then draws its panels again (the stores moved). */
  private async act(id: number, action: DetailsActionName): Promise<void> {
    const flows = this.deps.flows;
    if (!flows) return;
    try {
      // 013: the Branches section button runs the same flow as the header action.
      await flows[action === "newBranch" ? "createBranch" : action](id);
    } catch {
      // The flows tell the user about their own failures (constitution III); a throw is a bug
      // that must not leave the page without its next draw.
    }
    if (!this.disposing) this.update([id]);
  }

  /** 013: a branch row's button. A row that is not the item's (or a pull request that is not the row's) is ignored. */
  private async branchAction(
    id: number,
    m: Extract<DetailsMessage, { type: "branchAction" }>,
  ): Promise<void> {
    const flows = this.deps.flows;
    const row = flows?.branchRow(id, m.repoId, m.branch);
    if (!flows || !row) return;
    if (m.action === "openPullRequest") {
      if (m.prId === undefined) return;
      try {
        await flows.openBranchPullRequest(id, row, m.prId);
      } catch {
        // The flows tell the user about their own failures (constitution III).
      }
      return;
    }
    const key = rowKey(row.repoId, row.branch);
    let running = this.creating.get(id);
    if (running?.has(key)) return;
    if (!running) this.creating.set(id, (running = new Set()));
    running.add(key);
    this.update([id]);
    try {
      await flows.createBranchPullRequest(id, row);
    } catch {
      // The flow tells the user about its own failures; the row must not stay marked.
    } finally {
      running.delete(key);
      if (running.size === 0 && this.creating.get(id) === running) this.creating.delete(id);
    }
    if (!this.disposing) this.update([id]);
  }

  private changed(): void {
    const ids = this.visibleIds();
    const key = ids.join(",");
    if (key === this.lastVisible) return;
    this.lastVisible = key;
    this.visibleEmitter.fire(ids);
  }
}

function rowKey(repoId: string, branch: string): string {
  return `${repoId.toLowerCase()}/${branch}`;
}

function titleOf(id: number): string {
  return `#${id}`;
}
