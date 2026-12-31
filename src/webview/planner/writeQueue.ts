// The write queue of the Members capacity view (051/FR-010, plan "Write queue (page)"). Pure: the timers are the
// only effect. Pending edits are keyed `person|teamId|sprintId` (hours), `person|daysOff`, or by their own key
// (join, leave: sent at once). Days off wait for a pause (their timer restarts on every step); an hours edit is held
// until `flush` (the pointer or focus leaves its bar); a key with a write in flight keeps its next edit until the result.
import type { JoinEdit, LeaveEdit } from "../../core/planner/people/participation.ts";
import type { Hours } from "../../core/planner/people/memberEdits.ts";
import type { DayRange } from "../../core/team/daysOff.ts";

/** The pause after the last step on a key before it is written (FR-010). */
export const WRITE_DELAY_MS = 1500;

/** Keys due within this many ms of each other are one message. */
const SAME_MOMENT_MS = 20;

export type QueueItem =
  | { kind: "hours"; personId: string; teamId: string; sprintId: string; hours: Hours }
  | { kind: "daysOff"; personId: string; ranges: DayRange[] }
  /** Copy to the other teams (045/FR-011): the range, written at once, past days included. */
  /** `adds`: days from the user's calendar (061/FR-008), shown on the row while they are written. */
  | { kind: "copyOff"; personId: string; ranges: DayRange[]; adds?: true }
  | { kind: "join"; edit: JoinEdit }
  | { kind: "leave"; edit: LeaveEdit };

/** "person|teamId|sprintId": the host's key of a written capacity, and the page's key of a bar. */
export const writeKey = (personId: string, teamId: string, sprintId: string): string =>
  `${personId}|${teamId}|${sprintId}`;

/** The queue key of a person's days off. */
export const daysOffKey = (personId: string): string => `${personId}|daysOff`;

/** A host key "person|teamId|sprintId" taken apart (the person may hold a `|` itself). */
export function parseWriteKey(
  key: string,
): { personId: string; teamId: string; sprintId: string } | undefined {
  const parts = key.split("|");
  if (parts.length < 3) return undefined;
  const sprintId = parts[parts.length - 1] as string;
  const teamId = parts[parts.length - 2] as string;
  return { personId: parts.slice(0, -2).join("|"), teamId, sprintId };
}

/** What one message carries: the items of the keys that were due together. */
export interface Batch {
  seq: number;
  keys: string[];
  items: QueueItem[];
}

export class WriteQueue {
  private readonly pending = new Map<string, QueueItem>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly due = new Set<string>();
  private readonly flying = new Map<number, Batch>();
  private readonly dueAt = new Map<string, number>();
  private seq = 0;

  constructor(
    private readonly send: (batch: Batch) => void,
    private readonly delay: number = WRITE_DELAY_MS,
  ) {}

  /** Holds the key's edit and restarts its timer; `now` sends it at once (join, leave, Retry, Done). */
  put(key: string, item: QueueItem, now = false): void {
    this.pending.set(key, item);
    this.stop(key);
    if (now) {
      this.due.add(key);
      this.drain();
      return;
    }
    this.due.delete(key);
    this.dueAt.set(key, Date.now() + this.delay);
    this.timers.set(
      key,
      setTimeout(() => {
        this.stop(key);
        this.due.add(key);
        // The keys that fall due in the same moment (a repeated step) go in one message.
        for (const [k, at] of this.dueAt)
          if (at <= Date.now() + SAME_MOMENT_MS && this.pending.has(k)) {
            this.stop(k);
            this.due.add(k);
          }
        this.drain();
      }, this.delay),
    );
  }

  /** Holds the key's edit with no timer: it is written by `flush` (a bar's edit when the pointer or focus leaves it). */
  hold(key: string, item: QueueItem): void {
    this.pending.set(key, item);
    this.stop(key);
    this.due.delete(key);
  }

  /** The key's edit is not an edit any more (back to what was read): nothing waits. In-flight writes stay. */
  cancel(key: string): void {
    this.stop(key);
    this.due.delete(key);
    this.pending.delete(key);
  }

  /** Writes what waits now: some keys, or everything (view switch, pagehide, lock click). */
  flush(key?: string | readonly string[]): void {
    const keys =
      key === undefined
        ? [...this.pending.keys()]
        : (typeof key === "string" ? [key] : key).filter((k) => this.pending.has(k));
    for (const k of keys) {
      this.stop(k);
      this.due.add(k);
    }
    this.drain();
  }

  /** The result of a message: its batch (undefined for one the queue does not know). Next edits of its keys go. */
  settle(seq: number): Batch | undefined {
    const batch = this.flying.get(seq);
    if (!batch) return undefined;
    this.flying.delete(seq);
    this.drain();
    return batch;
  }

  /** Every message in flight is settled (the host answered with an error). */
  settleAll(): Batch[] {
    const all = [...this.flying.values()];
    this.flying.clear();
    return all;
  }

  /** Takes the waiting edits out without writing them (the lock closed): their keys and items. */
  takePending(): [string, QueueItem][] {
    const all = [...this.pending.entries()];
    for (const [k] of all) this.stop(k);
    this.pending.clear();
    this.due.clear();
    return all;
  }

  /** The keys that wait (not the ones in flight). */
  waiting(): string[] {
    return [...this.pending.keys()];
  }

  /** Waiting or in flight. */
  keys(): Set<string> {
    const out = new Set(this.pending.keys());
    for (const b of this.flying.values()) for (const k of b.keys) out.add(k);
    return out;
  }

  /** Only the keys being written now (a message sent, no result yet): what shows as writing (FR-012). */
  sending(): Set<string> {
    const out = new Set<string>();
    for (const b of this.flying.values()) for (const k of b.keys) out.add(k);
    return out;
  }

  /** The edit waits for its pause or for a result. */
  hasWaiting(): boolean {
    return this.pending.size > 0;
  }

  inFlight(key: string): boolean {
    return this.inFlightKey(key);
  }

  dispose(): void {
    for (const k of this.timers.keys()) this.stop(k);
  }

  private inFlightKey(key: string): boolean {
    for (const b of this.flying.values()) if (b.keys.includes(key)) return true;
    return false;
  }

  private stop(key: string): void {
    const t = this.timers.get(key);
    if (t !== undefined) clearTimeout(t);
    this.timers.delete(key);
    this.dueAt.delete(key);
  }

  /** Sends the due keys that have no write in flight, as one message. */
  private drain(): void {
    const keys = [...this.due].filter((k) => this.pending.has(k) && !this.inFlightKey(k));
    if (keys.length === 0) return;
    const items = keys.map((k) => this.pending.get(k) as QueueItem);
    for (const k of keys) {
      this.pending.delete(k);
      this.due.delete(k);
    }
    const batch: Batch = { seq: ++this.seq, keys, items };
    this.flying.set(batch.seq, batch);
    this.send(batch);
  }
}
