import type { PullRequestAnswer } from "../core/answers";
import { Emitter } from "../core/emitter";
import {
  isCardEvent,
  localDay,
  mergedEvent,
  moveMark,
  pollSignals,
  pruneRecords,
  reviewDigest,
  type DigestEvent,
  type PrInput,
  type PrRecord,
  type PrSignals,
} from "../core/pullRequests/events";
import type { StateStorage } from "./sidebarStore";

// The poll of 052 (FR-001, FR-002, FR-013): while connected, every `pollMinutes` it reads the
// covered PRs through `PullRequestStore.poll`, compares each with its record (the global state,
// `prEvents:<org>`, read just before comparing and written right after, so a failed write only
// delays events to the next poll) and keeps what the cards show. Routing to badges and
// notifications plugs into `onDidPoll`.

/** `prEvents:<org>`, lower case. */
export const prEventsKey = (org: string): string => `prEvents:${org}`.toLowerCase();

export type ClearWhen = "openOrDismiss" | "dismiss" | "nextRead";
export const DEFAULT_CLEAR_WHEN: ClearWhen = "openOrDismiss";
export const DEFAULT_POLL_MINUTES = 10;
export const MIN_POLL_MINUTES = 5;

export interface PrEventsSettings {
  clearWhen: ClearWhen;
  /** 0: off. */
  pollMinutes: number;
}

/** The poll minutes a setting value means: 0 off, else at least the minimum. */
export const pollMinutesOf = (value: unknown): number =>
  typeof value !== "number" || !Number.isFinite(value)
    ? DEFAULT_POLL_MINUTES
    : value <= 0
      ? 0
      : Math.max(MIN_POLL_MINUTES, Math.floor(value));

export const clearWhenOf = (value: unknown): ClearWhen =>
  value === "dismiss" || value === "nextRead" ? value : DEFAULT_CLEAR_WHEN;

/** One covered PR after a poll: what the routing (T019) reads. */
export interface PrPollResult {
  key: string;
  pr: PullRequestAnswer;
  input: PrInput;
  /** Events against the card baseline (what the card notes show). */
  card: PrSignals;
  /** Events against the notified mark (what to notify). */
  notified: PrSignals;
}

export interface PrEventsDeps {
  pullRequests: {
    poll(covered: ReadonlySet<string>, pollAgeMs: number): Promise<boolean>;
    setPollActive(on: boolean): void;
    readonly active: {
      status: string;
      value?: { prs: readonly PullRequestAnswer[] };
    };
    eventInputOf(key: string): Omit<PrInput, "meId"> | undefined;
    /** A PR as held, whatever its status (the completed read of 019b/FR-008 lands here). */
    answerOf?(key: string): PullRequestAnswer | undefined;
  };
  storage: StateStorage;
  settings: () => PrEventsSettings;
  /** The connected organization and me; undefined: not connected. */
  connection: () => { org: string; meId: string } | undefined;
  /** Epoch ms the organization is throttled until; undefined: not throttled. */
  throttledUntil: () => number | undefined;
  now: () => number;
  every: (fn: () => void, ms: number) => { dispose(): void };
}

const MS_PER_MINUTE = 60_000;
/** The age past which a poll reads a PR's threads again: a bit under the interval. */
const AGE_SLACK_MS = 15_000;

export class PrEventsStore {
  private readonly changed = new Emitter<void>();
  /** The card notes changed (a poll, an open, a dismiss): the sidebar draws again. */
  readonly onDidChange = this.changed.event;
  private readonly polled = new Emitter<readonly PrPollResult[]>();
  /** One batch per poll that read: the routing's source (badges, notifications). */
  readonly onDidPoll = this.polled.event;
  private readonly digested = new Emitter<{
    digest: DigestEvent;
    results: readonly PrPollResult[];
  }>();
  /** The poll fired the digest of the day (FR-008): the reviews shown replace its review notifications. */
  readonly onDidDigest = this.digested.event;
  private timer: { dispose(): void } | undefined;
  private running = false;
  private connected = false;
  /** What the cards show, by PR key: events against the card baseline and the states. */
  private cards = new Map<string, PrSignals>();

  constructor(private readonly deps: PrEventsDeps) {}

  /** The notes of one PR for its card; undefined: none. */
  cardSignalsOf(key: string): PrSignals | undefined {
    const s = this.cards.get(key.toLowerCase());
    // Only what a card draws: needsMe, toReview, readyToMerge… go to the badges and notifications.
    const waiting = (k: string) => k === "waitingForFeedback" || k === "waitingForReviewers";
    return s && (s.events.some(isCardEvent) || s.states.some(waiting)) ? s : undefined;
  }

  /** What the card holds now for a PR, whatever it draws (the badge's source: T020). */
  signalsOf(key: string): PrSignals | undefined {
    return this.cards.get(key.toLowerCase());
  }

  get settings(): PrEventsSettings {
    return this.deps.settings();
  }

  /** Connected: the timer starts (and a first poll runs now). */
  connect(): void {
    this.connected = true;
    this.restart();
  }

  disconnect(): void {
    this.connected = false;
    this.stopTimer();
    this.deps.pullRequests.setPollActive(false);
    if (this.cards.size > 0) {
      this.cards = new Map();
      this.changed.fire();
    }
  }

  /** `pollMinutes` or `clearWhen` changed. */
  settingsChanged(): void {
    if (this.connected) this.restart();
  }

  private restart(): void {
    this.stopTimer();
    const { pollMinutes } = this.deps.settings();
    this.deps.pullRequests.setPollActive(pollMinutes > 0);
    if (pollMinutes <= 0) return;
    this.timer = this.deps.every(() => void this.poll(), pollMinutes * MS_PER_MINUTE);
    void this.poll();
  }

  private stopTimer(): void {
    this.timer?.dispose();
    this.timer = undefined;
  }

  private read(org: string): Record<string, PrRecord> {
    return this.deps.storage.get<Record<string, PrRecord>>(prEventsKey(org)) ?? {};
  }

  private async write(org: string, records: Record<string, PrRecord>): Promise<void> {
    try {
      await this.deps.storage.update(prEventsKey(org), records);
    } catch {
      // A failed write only delays the events to the next poll.
    }
  }

  /** One poll; skipped while throttled, not connected, or one is running. */
  async poll(): Promise<boolean> {
    const c = this.deps.connection();
    const { pollMinutes, clearWhen } = this.deps.settings();
    if (!c || pollMinutes <= 0 || this.running || this.deps.throttledUntil() !== undefined)
      return false;
    this.running = true;
    try {
      const covered = this.covered(c.meId);
      const ageMs = Math.max(0, pollMinutes * MS_PER_MINUTE - AGE_SLACK_MS);
      if (!(await this.deps.pullRequests.poll(covered, ageMs))) return false;
      const after = this.covered(c.meId);
      const at = new Date(this.deps.now()).toISOString();
      let records = this.read(c.org);
      const results: PrPollResult[] = [];
      const cards = new Map<string, PrSignals>();
      const checked = new Set<string>();
      for (const key of after) {
        const held = this.deps.pullRequests.eventInputOf(key);
        if (!held) continue;
        checked.add(key);
        const input: PrInput = { ...held, meId: c.meId };
        const out = pollSignals(records[key], input, at);
        let record = out.record;
        // `nextRead`: the card baseline moves on at each poll, after the events were taken.
        if (clearWhen === "nextRead") record = moveMark(record, "card", record.notified);
        records = { ...records, [key]: record };
        cards.set(key, out.card);
        results.push({ key, pr: held.pr, input, card: out.card, notified: out.notified });
      }
      // A PR of mine that was active and is now completed: merged (FR-007), before its record goes.
      for (const [key, record] of Object.entries(records)) {
        if (checked.has(key)) continue;
        const done = this.deps.pullRequests.answerOf?.(key);
        const merged = mergedEvent(record, done, c.meId);
        if (!done || !merged) continue;
        const input: PrInput = { pr: done, meId: c.meId };
        results.push({
          key,
          pr: done,
          input,
          card: { events: [], states: [] },
          notified: { events: [merged], states: [] },
        });
      }
      // The first poll of a local day with a review shown: one digest replaces the review events.
      const day = localDay(this.deps.now());
      const lastDay = Object.values(records)
        .map((r) => r.lastDigestDay)
        .filter((d): d is string => d !== undefined)
        .sort()
        .at(-1);
      const shown = results.filter((r) => r.notified.states.includes("toReview")).map((r) => r.key);
      const { digest, polls } = reviewDigest(
        results.map((r) => ({ key: r.key, events: r.notified.events })),
        shown,
        day,
        lastDay,
      );
      const shownResults = digest
        ? results.map((r, i) => ({
            ...r,
            notified: { ...r.notified, events: polls[i]?.events ?? r.notified.events },
          }))
        : results;
      if (digest)
        for (const key of checked) {
          const r = records[key];
          if (r) records = { ...records, [key]: { ...r, lastDigestDay: day } };
        }
      // Only the PRs checked in this poll keep a record (FR-001).
      records = pruneRecords(records, checked);
      await this.write(c.org, records);
      this.cards = cards;
      this.changed.fire();
      this.polled.fire(shownResults);
      if (digest) this.digested.fire({ digest, results: shownResults });
      return true;
    } finally {
      this.running = false;
    }
  }

  /** Mine and the ones I review, from the held active list. */
  private covered(meId: string): ReadonlySet<string> {
    const list = this.deps.pullRequests.active;
    const prs = list.status === "known" ? (list.value?.prs ?? []) : [];
    return new Set(
      prs
        .filter((p) => p.createdBy.id === meId || (p.reviewers ?? []).some((r) => r.id === meId))
        .map((p) => `${p.repository.id.toLowerCase()}/${p.pullRequestId}`),
    );
  }

  /**
   * I opened the PR from Romeo, from Details or in the browser: under `openOrDismiss` its card
   * baseline moves to now and the notes go. The waiting states stay (FR-004).
   */
  opened(key: string): void {
    if (this.deps.settings().clearWhen !== "openOrDismiss") return;
    this.moveCard(key);
  }

  /** The note's dismiss control (and `romeo-azdo.pullRequests.dismissEvents`). */
  dismiss(key: string): void {
    this.moveCard(key);
  }

  private moveCard(key: string): void {
    const c = this.deps.connection();
    const k = key.toLowerCase();
    if (!c) return;
    const records = this.read(c.org);
    const record = records[k];
    if (!record) return;
    void this.write(c.org, { ...records, [k]: moveMark(record, "card", record.notified) });
    const held = this.cards.get(k);
    if (held && held.events.length > 0) {
      this.cards = new Map(this.cards).set(k, { events: [], states: held.states });
      this.changed.fire();
    }
  }

  dispose(): void {
    this.stopTimer();
    this.changed.dispose();
    this.polled.dispose();
    this.digested.dispose();
  }
}
