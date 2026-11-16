import { Emitter } from "../core/emitter";
import { buildEntry } from "../core/statusBar/entry";
import type { StatusBarEntry } from "../core/statusBar/inputs";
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
  /** Git events come in bursts (research R9). */
  debounceMs?: number;
  now?: () => Date;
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

  private redraw(): void {
    const settings = this.deps.settings();
    const list = this.deps.myWork.state;
    if (!settings.enabled || list.kind !== "ready" || !this.branch) return this.set(undefined);
    const { data } = list;
    this.set(
      buildEntry({
        branch: this.branch,
        cards: allCards(data.list),
        prs: this.deps.prs?.facts() ?? [],
        process: data.process,
        taskTypes: [],
        sprints: [
          ...data.list.groups.map((g) => g.sprint),
          ...data.groups.flatMap((g) => g.teams.flatMap((t) => t.sprints)),
        ],
        meId: data.me.id,
        today: localDay((this.deps.now ?? (() => new Date()))()),
        settings: { label: settings.label, maxItems: settings.maxItems },
        connected: true,
      }),
    );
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
