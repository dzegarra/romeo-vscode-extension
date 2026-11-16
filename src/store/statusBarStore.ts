import type { PullRequestAnswer } from "../core/answers";
import { numbersInBranch } from "../core/branches/workingOn";
import { Emitter } from "../core/emitter";
import { parseArtifactLink } from "../core/links/devLinks";
import { buildEntry } from "../core/statusBar/entry";
import type { StatusBarEntry, StatusBarInputs, RemoteItem } from "../core/statusBar/inputs";
import { listedItems } from "../core/statusBar/items";
import type { StatusBarSettings } from "../core/statusBar/settings";
import type { BranchRef, PullRequestFact } from "../core/sidebar/inputs";
import type { GitWindowState } from "../vscode/gitState";
import type { MyWorkState } from "./myWorkStore";
import { allCards } from "./sidebarFacts";

// The status bar item's state (011 T015): gathers the inputs of the pure `core/statusBar` area from
// the git state, the list of 004 and the settings, and emits the entry. Stories 1 and 2 add no
// request: the list is the one already loaded, and the branch's repository id comes from 007's
// repositories list (cached an hour). It never starts a list read.

type Listen<T> = (l: (v: T) => void) => { dispose(): void };

export interface StatusBarStoreDeps {
  git: { readonly state: GitWindowState; onDidChange: Listen<GitWindowState> };
  myWork: { readonly state: MyWorkState; onDidChange: Listen<MyWorkState> };
  /** 008's pull request facts, when the sidebar has read them (no request here). */
  prs?: { facts: () => PullRequestFact[]; onDidChange: Listen<unknown> };
  settings: () => StatusBarSettings;
  /** This window's branch with its repository id (007); null: none; undefined: not known yet. */
  currentBranch: (git: GitWindowState) => Promise<BranchRef | null | undefined>;
  /** Story 3 (a colleague's branch): the only part that reads from Azure DevOps. */
  remote?: RemoteDeps;
  /** Git events come in bursts (research R9). */
  debounceMs?: number;
  now?: () => Date;
}

/** A work item of the batch, as much of it as story 3 reads. */
export interface RemoteWorkItem {
  id: number;
  fields: Record<string, unknown>;
  relations?: { rel: string; url: string }[];
}

export interface RemoteDeps {
  connection: () => { org: string; project: string } | undefined;
  /** 009's active list of pull requests, when it has been read. */
  activePrs: () => PullRequestAnswer[] | undefined;
  listActive: (org: string, project: string) => Promise<PullRequestAnswer[]>;
  prWorkItems: (org: string, repoId: string, prId: number) => Promise<number[]>;
  readItems: (org: string, ids: number[]) => Promise<RemoteWorkItem[]>;
  creator: (org: string, repoId: string, branch: string) => Promise<string | undefined>;
  /** False while Azure DevOps throttles the organization. */
  canRead: () => boolean;
  /** False while the window is not focused: no periodic read. */
  focused: () => boolean;
  slowIntervalMs: () => number;
  every: (fn: () => void, ms: number) => { dispose(): void };
}

interface RemoteEntry {
  state: "reading" | "ready" | "failed";
  items?: RemoteItem[];
}

const keyOf = (b: BranchRef) => `${b.repoId}/${b.branch}`.toLowerCase();

const text = (v: unknown): string => (typeof v === "string" ? v : "");

function remoteItemOf(w: RemoteWorkItem, inPr: Set<number>): RemoteItem {
  const f = w.fields;
  const who = f["System.AssignedTo"] as { id?: string; displayName?: string } | undefined;
  const parent = f["System.Parent"];
  return {
    id: w.id,
    title: text(f["System.Title"]),
    state: text(f["System.State"]),
    type: text(f["System.WorkItemType"]),
    ...(who?.displayName
      ? { assignee: { ...(who.id ? { id: who.id } : {}), displayName: who.displayName } }
      : {}),
    iterationPath: text(f["System.IterationPath"]),
    ...(typeof parent === "number" ? { parentId: parent } : {}),
    inPr: inPr.has(w.id),
    branchLinks: (w.relations ?? [])
      .filter((r) => r.rel === "ArtifactLink")
      .flatMap((r) => {
        const ref = parseArtifactLink(r.url);
        return ref.kind === "branch" ? [`${ref.repositoryId}/${ref.branch}`] : [];
      }),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");
export const localDay = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export class StatusBarStore {
  private readonly changed = new Emitter<StatusBarEntry | undefined>();
  readonly onDidChange = this.changed.event;
  private current: StatusBarEntry | undefined;
  private branch: BranchRef | null | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private seq = 0;
  /** Story 3, per `repoId/branch`: items until the next slow cycle. */
  private readonly remoteItems = new Map<string, RemoteEntry>();
  /** The branch's creator, per `repoId/branch`, for the session (`null`: no server ref). */
  private readonly creators = new Map<string, string | null>();
  private cycle: { dispose(): void } | undefined;
  private subscriptions: { dispose(): void }[] = [];

  constructor(private readonly deps: StatusBarStoreDeps) {}

  get entry(): StatusBarEntry | undefined {
    return this.current;
  }

  /** Starts listening (once) and draws what is known now. */
  start(): void {
    if (this.subscriptions.length > 0) return;
    this.subscriptions = [
      this.deps.git.onDidChange(() => this.gitChanged()),
      this.deps.myWork.onDidChange(() => this.redraw()),
      ...(this.deps.prs ? [this.deps.prs.onDidChange(() => this.redraw())] : []),
    ];
    this.gitChanged(0);
    const remote = this.deps.remote;
    if (remote) this.cycle = remote.every(() => this.slowCycle(), remote.slowIntervalMs());
  }

  /** The connection changed: the branch's repository is looked up again (a cached list, no list read). */
  refresh(): void {
    if (this.subscriptions.length > 0) this.gitChanged(0);
  }

  /** A change of the settings: `enabled` starts or stops everything; the rest redraws, no read. */
  settingsChanged(): void {
    if (this.deps.settings().enabled) {
      this.start();
      this.redraw();
    } else {
      this.stop();
    }
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.seq++;
    this.subscriptions.forEach((s) => s.dispose());
    this.subscriptions = [];
    this.cycle?.dispose();
    this.cycle = undefined;
    this.remoteItems.clear();
    this.branch = undefined;
    this.set(undefined);
  }

  private gitChanged(delay = this.deps.debounceMs ?? 300): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.readBranch(), delay);
  }

  private async readBranch(): Promise<void> {
    const mine = ++this.seq;
    let branch: BranchRef | null | undefined;
    try {
      branch = await this.deps.currentBranch(this.deps.git.state);
    } catch {
      branch = undefined; // nothing shown until the next git change
    }
    if (mine !== this.seq) return; // a newer git change replaced this read
    this.branch = branch;
    this.redraw();
  }

  private inputs(): StatusBarInputs | undefined {
    const settings = this.deps.settings();
    const list = this.deps.myWork.state;
    if (!settings.enabled || list.kind !== "ready" || !this.branch) return undefined;
    const { data } = list;
    const key = keyOf(this.branch);
    const remote = this.remoteItems.get(key);
    const creator = this.creators.get(key);
    return {
      branch: this.branch,
      cards: allCards(data.list),
      prs: this.deps.prs?.facts() ?? [],
      process: data.process,
      taskTypes: data.taskTypes ?? [],
      sprints: [
        ...data.list.groups.map((g) => g.sprint),
        ...data.groups.flatMap((g) => g.teams.flatMap((t) => t.sprints)),
      ],
      ...(remote?.items
        ? { remote: { items: remote.items, ...(creator ? { creator } : {}) } }
        : {}),
      meId: data.me.id,
      today: localDay((this.deps.now ?? (() => new Date()))()),
      settings: { label: settings.label, maxItems: settings.maxItems },
      connected: true,
    };
  }

  private redraw(): void {
    const inputs = this.inputs();
    this.set(inputs ? buildEntry(inputs) : undefined);
    // Story 3 starts only for a branch none of whose items is in the list, once per branch.
    if (inputs?.branch && this.deps.remote && listedItems(inputs).length === 0) {
      const key = keyOf(inputs.branch);
      if (!this.remoteItems.has(key)) void this.readRemote(inputs.branch, inputs.meId);
    }
  }

  private slowCycle(): void {
    const remote = this.deps.remote;
    if (!remote || !this.branch || !remote.focused() || !remote.canRead()) return;
    const inputs = this.inputs();
    if (!inputs || listedItems(inputs).length > 0) return;
    void this.readRemote(this.branch, inputs.meId);
  }

  /** Story 3 (research R5): the active pull request, its items and the named item, one batch. */
  private async readRemote(branch: BranchRef, meId: string): Promise<void> {
    const remote = this.deps.remote;
    const conn = remote?.connection();
    if (!remote || !conn || !remote.canRead()) return;
    const key = keyOf(branch);
    const previous = this.remoteItems.get(key);
    if (previous?.state === "reading") return;
    this.remoteItems.set(key, {
      state: "reading",
      ...(previous?.items ? { items: previous.items } : {}),
    });
    const stale = () => !this.branch || keyOf(this.branch) !== key;
    try {
      const prs = remote.activePrs() ?? (await remote.listActive(conn.org, conn.project));
      const pr = prs.find(
        (p) =>
          p.repository.id.toLowerCase() === branch.repoId.toLowerCase() &&
          p.sourceRefName === `refs/heads/${branch.branch}`,
      );
      const prIds = pr ? await remote.prWorkItems(conn.org, branch.repoId, pr.pullRequestId) : [];
      const ids = [...new Set([...prIds, ...numbersInBranch(branch.branch)])];
      const read = ids.length > 0 ? await remote.readItems(conn.org, ids) : [];
      const items = read.map((w) => remoteItemOf(w, new Set(prIds)));
      if (stale()) {
        this.remoteItems.delete(key); // another branch was read meanwhile: try again for this one
        return;
      }
      // The creator is read once per branch, and only when an owner could be shown.
      if (!this.creators.has(key) && items.some((i) => i.assignee && i.assignee.id !== meId)) {
        const creator = await remote.creator(conn.org, branch.repoId, branch.branch);
        this.creators.set(key, creator ?? null);
      }
      this.remoteItems.set(key, { state: "ready", items });
    } catch {
      // Silent: nothing is shown and the next slow cycle tries again.
      this.remoteItems.set(key, { state: "failed" });
    }
    if (!stale()) this.redraw();
  }

  private set(next: StatusBarEntry | undefined): void {
    if (JSON.stringify(next) === JSON.stringify(this.current)) return;
    this.current = next;
    this.changed.fire(next);
  }

  dispose(): void {
    this.stop();
    this.changed.dispose();
  }
}
