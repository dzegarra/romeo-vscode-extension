// Which refresh cycle runs when (006 FR-006, FR-007). Pure: the clock and the throttling
// state are injected, so it is tested with fake timers. One schedule per window, never shared:
// what the windows of a project share is the fetch behind `run` (006 FR-014, T017, T026). The
// store's cycle reads another window's fresh record and sends nothing, so two schedules firing
// in the same interval cost one fetch.

export type CycleKind = "fast" | "slow" | "full";

export interface ScheduleOptions {
  fastMs: number;
  slowMs: number;
  run(kind: CycleKind): void | Promise<void>;
  /** Clears the process (24 h) and team (1 h) caches before a full refresh. */
  clearCaches(): void;
  now(): number;
  /** The time until which the organization is throttled, if it is. */
  throttledUntil?(): number | undefined;
}

export class RefreshSchedule {
  private visible = false;
  private started = false;
  private fastTimer: ReturnType<typeof setTimeout> | undefined;
  private slowTimer: ReturnType<typeof setTimeout> | undefined;
  private lastFastAt: number | undefined;

  constructor(private readonly o: ScheduleOptions) {}

  start(): void {
    this.started = true;
    this.armFast();
    this.armSlow();
  }

  stop(): void {
    this.started = false;
    clearTimeout(this.fastTimer);
    clearTimeout(this.slowTimer);
    this.fastTimer = this.slowTimer = undefined;
  }

  setVisible(visible: boolean): void {
    const was = this.visible;
    this.visible = visible;
    // A view that shows up after a while hidden gets fresh data at once.
    if (visible && !was && this.started && this.stale() && !this.throttled()) this.fire("fast");
  }

  /** The machine woke up: one refresh, not the cycles it missed. */
  wake(): void {
    if (this.started && this.visible && !this.throttled()) this.fire("fast");
  }

  /** The Refresh command: a full cycle that drops the process and team caches. */
  refresh(): void {
    this.o.clearCaches();
    this.fire("full");
  }

  private stale(): boolean {
    return this.lastFastAt === undefined || this.o.now() - this.lastFastAt >= this.o.fastMs;
  }

  private throttled(): boolean {
    const until = this.o.throttledUntil?.();
    return until !== undefined && until > this.o.now();
  }

  private fire(kind: CycleKind): void {
    if (kind !== "slow") this.lastFastAt = this.o.now();
    void Promise.resolve(this.o.run(kind)).catch(() => {
      // A failed cycle is the store's to report (006 T014); the timer keeps going.
    });
  }

  private armFast(): void {
    this.fastTimer = setTimeout(() => {
      if (this.visible && !this.throttled()) this.fire("fast");
      if (this.started) this.armFast();
    }, this.o.fastMs);
  }

  private armSlow(): void {
    this.slowTimer = setTimeout(() => {
      if (this.visible && !this.throttled()) this.fire("slow");
      if (this.started) this.armSlow();
    }, this.o.slowMs);
  }
}
