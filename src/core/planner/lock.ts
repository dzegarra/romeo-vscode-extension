// The edit lock of the planner: locked by default, unlocked by the person, locked again after some idle
// minutes (`lockAfterMinutes`, FR-011). Pure: the clock is injected; the host enforces `locked` on every message.

export const DEFAULT_LOCK_MINUTES = 10;
const MINUTE_MS = 60_000;

/** Minutes the setting allows: a number from 1 to 240, else the default. */
export function cleanLockMinutes(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1
    ? Math.min(240, Math.round(value))
    : DEFAULT_LOCK_MINUTES;
}

export interface LockView {
  locked: boolean;
  /** Whole minutes until it locks (rounded up); undefined when locked. */
  remainingMinutes?: number;
}

export class EditLock {
  private deadline: number | undefined;

  constructor(
    private minutes: number = DEFAULT_LOCK_MINUTES,
    private readonly clock: () => number = Date.now,
  ) {}

  setMinutes(minutes: number): void {
    this.minutes = cleanLockMinutes(minutes);
  }

  get locked(): boolean {
    return this.deadline === undefined;
  }

  unlock(): void {
    this.deadline = this.clock() + this.minutes * MINUTE_MS;
  }

  lock(): void {
    this.deadline = undefined;
  }

  /** Activity (a write, a drag): moves the deadline; nothing happens while locked. */
  touch(): void {
    if (this.deadline !== undefined) this.deadline = this.clock() + this.minutes * MINUTE_MS;
  }

  /** Locks when the idle time is up; true when it did. */
  expire(): boolean {
    if (this.deadline !== undefined && this.clock() >= this.deadline) {
      this.deadline = undefined;
      return true;
    }
    return false;
  }

  view(): LockView {
    return this.deadline === undefined
      ? { locked: true }
      : {
          locked: false,
          remainingMinutes: Math.max(1, Math.ceil((this.deadline - this.clock()) / MINUTE_MS)),
        };
  }
}
