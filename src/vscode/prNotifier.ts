// The notifications of 052 (FR-011): one per PR (its events grouped), Open PR on all, the
// buttons of each kind from a hook; more than 3 PRs in one poll: one summary "N pull requests
// need you" with a picker (MYPR-NOTIF-7). Ported from the old pullRequestNotifier's show and
// showSummary. No "vscode" import: the host gives the UI. The events and their routing are not
// known here: the caller passes what to say.

/** Above this many PRs in one poll, one summary replaces the notifications. */
export const MAX_PR_NOTIFICATIONS = 3;
export const OPEN_PR = "Open PR";
const SHOW = "Show";

/** One event to announce: its kind, the PR and the line to show ("!123 Fix login: 2 new comments"). */
export interface PrNotification {
  kind: string;
  prKey: string;
  text: string;
  /** readyToMerge: the source commit of the poll that raised it (008/FR-004 refusal). */
  sourceCommit?: string;
  /** merged: the source branch is deletable (007 story 4). */
  deletable?: boolean;
  /** dueSoon, requested: the PR's repository is the open one (Checkout). */
  inOpenRepo?: boolean;
}

/** A picker row: the line and the PR it opens. */
export interface PrPickItem {
  label: string;
  prKey: string;
}

export interface PrNotifierDeps {
  ui: {
    show: (text: string, buttons: string[]) => Thenable<string | undefined>;
    pick: (items: PrPickItem[], title: string) => Thenable<PrPickItem | undefined>;
  };
  /** Open PR: the PR's page in Details or the browser; the caller also marks it opened. */
  open: (prKey: string) => Thenable<unknown> | void;
  /** The buttons of a kind besides Open PR (Checkout on dueSoon, Complete… on ready…). */
  buttonsOf?: (kind: string, note: PrNotification) => readonly string[];
  /** A button other than Open PR was picked for the PR's events. */
  onButton?: (
    button: string,
    prKey: string,
    kinds: readonly string[],
    notes: readonly PrNotification[],
  ) => Thenable<unknown> | void;
}

interface Group {
  prKey: string;
  kinds: string[];
  text: string;
  notes: PrNotification[];
}

export class PrNotifier {
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: PrNotifierDeps) {}

  /** The events of one poll, one after the other (two polls never interleave their messages). */
  notify(events: readonly PrNotification[]): Promise<void> {
    this.queue = this.queue.then(async () => {
      try {
        await this.run(events);
      } catch {
        // A failed message must not stop the next poll's
      }
    });
    return this.queue;
  }

  private async run(events: readonly PrNotification[]): Promise<void> {
    const groups = groupByPr(events);
    if (groups.length === 0) return;
    if (groups.length > MAX_PR_NOTIFICATIONS) return this.summary(groups);
    await Promise.all(groups.map((g) => this.one(g)));
  }

  private async one(group: Group): Promise<void> {
    const extra = new Set<string>();
    for (const note of group.notes)
      for (const b of this.deps.buttonsOf?.(note.kind, note) ?? []) extra.add(b);
    const picked = await this.deps.ui.show(group.text, [OPEN_PR, ...extra]);
    if (!picked) return;
    if (picked === OPEN_PR) await this.deps.open(group.prKey);
    else await this.deps.onButton?.(picked, group.prKey, group.kinds, group.notes);
  }

  /** The digest (FR-008): one notification for all the reviews shown, replacing that poll's review ones. */
  digest(items: readonly PrPickItem[]): Promise<void> {
    this.queue = this.queue.then(async () => {
      try {
        if (items.length === 0) return;
        const picked = await this.deps.ui.show(digestText(items.length), [SHOW]);
        if (picked !== SHOW) return;
        const pr = await this.deps.ui.pick([...items], "Reviews waiting for you");
        if (pr) await this.deps.open(pr.prKey);
      } catch {
        // see notify
      }
    });
    return this.queue;
  }

  private async summary(groups: Group[]): Promise<void> {
    const show = await this.deps.ui.show(`${groups.length} pull requests need you`, [SHOW]);
    if (show !== SHOW) return;
    const picked = await this.deps.ui.pick(
      groups.map((g) => ({ label: g.text, prKey: g.prKey })),
      "Pull requests that need you",
    );
    if (picked) await this.deps.open(picked.prKey);
  }
}

function groupByPr(events: readonly PrNotification[]): Group[] {
  const groups = new Map<string, Group & { texts: string[] }>();
  for (const e of events) {
    const g = groups.get(e.prKey) ?? { prKey: e.prKey, kinds: [], text: "", texts: [], notes: [] };
    g.notes.push(e);
    if (!g.kinds.includes(e.kind)) g.kinds.push(e.kind);
    if (!g.texts.includes(e.text)) g.texts.push(e.text);
    groups.set(e.prKey, g);
  }
  return [...groups.values()].map(({ texts, ...g }) => ({ ...g, text: texts.join(" · ") }));
}

/** The digest's line: "3 reviews are waiting for you". */
export function digestText(count: number): string {
  return count === 1 ? "1 review is waiting for you" : `${count} reviews are waiting for you`;
}

// The buttons beyond Open PR (FR-006, FR-007, FR-008) and what they do. Host work is injected.

export const COMPLETE = "Complete…";
export const CHECKOUT = "Checkout";
export const COMPLETE_TASKS_AND_BRANCH = "Complete tasks + delete branch";
export const ONLY_COMPLETE_TASKS = "Only complete tasks";
export const COMPLETE_TASKS = "Complete tasks";
export const OPEN_TASK = "Open task";
/** The type category of tasks (constitution I: a category, never a type name). */
export const TASK_CATEGORY = "Microsoft.TaskCategory";

/** A linked work item as read on the button press. */
export interface OfferItem {
  id: number;
  type: string;
  state: string;
  rev: number;
}

export interface PrActionsDeps {
  /** Runs a VS Code command (`romeo-azdo.completePullRequest`). */
  command: (id: string, ...args: unknown[]) => Thenable<unknown> | void;
  /** Checkout of the PR's branch. */
  checkout: (prKey: string) => Thenable<unknown> | void;
  /** The ids linked to the PR (`pullRequestWorkItemIds`): read on a button press only. */
  linkedItemIds: (prKey: string) => Promise<number[]>;
  /** The items (type, state, revision) of those ids. */
  readItems: (ids: number[]) => Promise<OfferItem[]>;
  /** The process model (002): categories of a type and of one of its states. */
  model: {
    typeCategory: (type: string) => string | undefined;
    stateCategory: (type: string, state: string) => string | undefined;
    firstCompletedState: (type: string) => string | undefined;
  };
  /** The work item writer: one explicit write with its revision test (III). */
  setState: (id: number, state: string, rev: number) => Promise<void>;
  deleteBranch: (prKey: string) => Promise<void>;
  openTask: (id: number) => Thenable<unknown> | void;
  message: (text: string) => void;
}

/** The hooks of PrNotifier for the buttons of the three kinds. */
export function prActions(deps: PrActionsDeps): Pick<PrNotifierDeps, "buttonsOf" | "onButton"> {
  const tasks = async (prKey: string): Promise<OfferItem[]> => {
    const ids = await deps.linkedItemIds(prKey);
    if (ids.length === 0) return [];
    const items = await deps.readItems(ids);
    return items.filter((i) => {
      if (deps.model.typeCategory(i.type) !== TASK_CATEGORY) return false;
      const c = deps.model.stateCategory(i.type, i.state);
      return c !== "Completed" && c !== "Removed";
    });
  };

  const completeTasks = async (prKey: string, deleteBranch: boolean): Promise<void> => {
    const open = await tasks(prKey);
    const failed: string[] = [];
    for (const t of open) {
      const to = deps.model.firstCompletedState(t.type);
      if (!to) {
        failed.push(`#${t.id}: no completed state`);
        continue;
      }
      try {
        await deps.setState(t.id, to, t.rev);
      } catch (e) {
        failed.push(`#${t.id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (deleteBranch) {
      try {
        await deps.deleteBranch(prKey);
      } catch (e) {
        failed.push(`branch: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (failed.length > 0) deps.message(`Not everything was done: ${failed.join("; ")}`);
    else if (open.length === 0 && !deleteBranch) deps.message("No open tasks are linked.");
  };

  return {
    buttonsOf: (kind, note) => {
      if (kind === "readyToMerge") return [COMPLETE];
      if (kind === "merged")
        return note.deletable
          ? [COMPLETE_TASKS_AND_BRANCH, ONLY_COMPLETE_TASKS, OPEN_TASK]
          : [COMPLETE_TASKS, OPEN_TASK];
      if ((kind === "dueSoon" || kind === "requested") && note.inOpenRepo) return [CHECKOUT];
      return [];
    },
    onButton: async (button, prKey, _kinds, notes) => {
      switch (button) {
        case COMPLETE: {
          const sourceCommit = notes.find((n) => n.kind === "readyToMerge")?.sourceCommit;
          await deps.command(
            "romeo-azdo.completePullRequest",
            { adoKind: "pullRequest", adoKey: prKey },
            sourceCommit,
          );
          return;
        }
        case CHECKOUT:
          await deps.checkout(prKey);
          return;
        case COMPLETE_TASKS_AND_BRANCH:
          return completeTasks(prKey, true);
        case ONLY_COMPLETE_TASKS:
        case COMPLETE_TASKS:
          return completeTasks(prKey, false);
        case OPEN_TASK: {
          const first = (await tasks(prKey))[0];
          if (first) await deps.openTask(first.id);
          else deps.message("No open tasks are linked.");
          return;
        }
      }
    },
  };
}
