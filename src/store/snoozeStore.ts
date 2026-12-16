import { Emitter } from "../core/emitter";
import { prune, type Snooze } from "../core/rules/snooze";
import type { StateStorage } from "./sidebarStore";

// The snoozed team rule alerts (054, FR-007, FR-008): in the global state under
// `romeo-azdo.snoozes`, personal and per machine. Ended snoozes are deleted on every read and
// write; one timer waits for the soonest end, then prunes and fires, so the views render again.
// No request of its own.

export const SNOOZES_KEY = "romeo-azdo.snoozes";

const isSnooze = (v: unknown): v is Snooze => {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.project === "string" &&
    (s.kind === "wi" || s.kind === "pr") &&
    typeof s.id === "number" &&
    typeof s.rule === "string" &&
    (s.subject === undefined || typeof s.subject === "string") &&
    typeof s.end === "number"
  );
};

export interface SnoozeDeps {
  storage: StateStorage;
  now?: () => number;
  /** Test seams; default to the globals. */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export class SnoozeStore {
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;
  private timer: unknown;
  private armedFor: number | undefined;
  private disposed = false;

  constructor(private readonly deps: SnoozeDeps) {
    this.arm(this.read());
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  /** What is stored, ended ones included (damaged entries dropped). */
  private stored(): Snooze[] {
    const raw = this.deps.storage.get<unknown>(SNOOZES_KEY);
    return Array.isArray(raw) ? raw.filter(isSnooze) : [];
  }

  /** The live snoozes; ended ones are deleted. */
  list(): readonly Snooze[] {
    return this.read();
  }

  private read(): readonly Snooze[] {
    const all = this.stored();
    const live = prune(all, this.now());
    if (live.length !== all.length) void this.deps.storage.update(SNOOZES_KEY, live);
    return live;
  }

  private write(next: readonly Snooze[]): void {
    void this.deps.storage.update(SNOOZES_KEY, prune(next, this.now()));
    this.arm(prune(next, this.now()));
    this.changed.fire();
  }

  /** Snoozes these (replacing any with the same key and the same kind of target). */
  add(...snoozes: readonly Snooze[]): void {
    const same = (a: Snooze, b: Snooze) =>
      a.project === b.project &&
      a.kind === b.kind &&
      a.id === b.id &&
      a.rule === b.rule &&
      a.subject === b.subject;
    const kept = this.read().filter((s) => !snoozes.some((n) => same(s, n)));
    this.write([...kept, ...snoozes]);
  }

  /** Unsnoozes the snoozes for which `match` is true. */
  remove(match: (s: Snooze) => boolean): void {
    const live = this.read();
    const next = live.filter((s) => !match(s));
    if (next.length !== live.length) this.write(next);
  }

  /** One timer, to the soonest end; re-armed whenever the list changes. */
  private arm(live: readonly Snooze[]): void {
    if (this.disposed) return;
    const soonest = live.reduce<number | undefined>(
      (m, s) => (m === undefined || s.end < m ? s.end : m),
      undefined,
    );
    if (soonest === this.armedFor) return;
    this.disarm();
    if (soonest === undefined) return;
    this.armedFor = soonest;
    // setTimeout holds delays up to 2^31 - 1 ms; a longer wait re-arms on firing.
    const delay = Math.min(Math.max(soonest - this.now(), 0), 2 ** 31 - 1);
    this.timer = (this.deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms)))(
      () => this.fired(),
      delay,
    );
  }

  private fired(): void {
    this.timer = undefined;
    this.armedFor = undefined;
    const live = this.read();
    this.arm(live);
    this.changed.fire();
  }

  private disarm(): void {
    if (this.timer !== undefined)
      (this.deps.clearTimer ?? ((h) => clearTimeout(h as never)))(this.timer);
    this.timer = undefined;
    this.armedFor = undefined;
  }

  dispose(): void {
    this.disposed = true;
    this.disarm();
    this.changed.dispose();
  }
}
