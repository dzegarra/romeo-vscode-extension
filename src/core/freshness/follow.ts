import type { SharedRecord, SharedRecords } from "./sharedRecord";

// What other windows write reaches this one at once (006 FR-016, FR-017). The file watcher of
// `vscode/sharedRecordStore.ts` calls `changed`; these decide whether the file is news:
// written by another window, and newer than what this window has already taken. A write can
// raise several file events (create, change, rename): it is passed on once.

export class RecordFollower<T> {
  private lastSeen = 0;

  constructor(
    private readonly records: Pick<SharedRecords, "read" | "writer">,
    private readonly where: { org: string; project: string; kind: string },
    private readonly onNews: (record: SharedRecord<T>) => void,
    private readonly valid?: (answer: unknown) => answer is T,
  ) {}

  /** This window used or wrote a record of that time: anything not newer is not news. */
  seen(writtenAt: number): void {
    if (writtenAt > this.lastSeen) this.lastSeen = writtenAt;
  }

  async changed(): Promise<void> {
    const { org, project, kind } = this.where;
    const r = await this.records.read<T>(org, project, kind, this.valid).catch(() => undefined);
    // Checked and set with no await between: two events of one write cannot both pass.
    if (!r || r.writer === this.records.writer || r.writtenAt <= this.lastSeen) return;
    this.lastSeen = r.writtenAt;
    this.onNews(r);
  }
}

/** The part of the gateway that holds the pause of an organization (`azdo/gateway.ts`). */
export interface PauseHolder {
  throttledUntil(org: string): number | undefined;
  /** Pauses the organization until then (no-op when already paused longer). */
  pauseUntil(org: string, until: number): void;
  onThrottleChange(listener: (s: { org: string; until: number | undefined }) => void): () => void;
}

/**
 * A 429 or `Retry-After` in one window pauses the others for the same time (FR-016, SC-004).
 * The pause is written when the gateway sets one, and taken from the file when another window
 * wrote a longer one. A pause taken from the file is not written back.
 */
export class ThrottleShare {
  private readonly shared = new Map<string, number>();

  constructor(
    private readonly records: Pick<SharedRecords, "readThrottle" | "writeThrottle" | "writer">,
    private readonly gateway: PauseHolder,
    private readonly now: () => number,
  ) {}

  /** Starts writing this window's pauses; returns the stop. */
  start(): () => void {
    return this.gateway.onThrottleChange(({ org, until }) => {
      const key = org.toLowerCase();
      if (until === undefined || until <= (this.shared.get(key) ?? 0)) return;
      this.shared.set(key, until);
      void this.records.writeThrottle(org, until).catch(() => undefined);
    });
  }

  /** The throttle file of `org` changed, or this window just connected to it. */
  async changed(org: string): Promise<void> {
    const r = await this.records.readThrottle(org, this.now()).catch(() => undefined);
    if (!r || r.writer === this.records.writer) return;
    if (r.until <= (this.gateway.throttledUntil(org) ?? 0)) return;
    const key = org.toLowerCase();
    if (r.until > (this.shared.get(key) ?? 0)) this.shared.set(key, r.until);
    this.gateway.pauseUntil(org, r.until);
  }
}
