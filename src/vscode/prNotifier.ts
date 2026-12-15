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
  buttonsOf?: (kind: string) => readonly string[];
  /** A button other than Open PR was picked for the PR's events. */
  onButton?: (button: string, prKey: string, kinds: readonly string[]) => Thenable<unknown> | void;
}

interface Group {
  prKey: string;
  kinds: string[];
  text: string;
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
    for (const kind of group.kinds) for (const b of this.deps.buttonsOf?.(kind) ?? []) extra.add(b);
    const picked = await this.deps.ui.show(group.text, [OPEN_PR, ...extra]);
    if (!picked) return;
    if (picked === OPEN_PR) await this.deps.open(group.prKey);
    else await this.deps.onButton?.(picked, group.prKey, group.kinds);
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
    const g = groups.get(e.prKey) ?? { prKey: e.prKey, kinds: [], text: "", texts: [] };
    if (!g.kinds.includes(e.kind)) g.kinds.push(e.kind);
    if (!g.texts.includes(e.text)) g.texts.push(e.text);
    groups.set(e.prKey, g);
  }
  return [...groups.values()].map(({ texts, ...g }) => ({ ...g, text: texts.join(" · ") }));
}
