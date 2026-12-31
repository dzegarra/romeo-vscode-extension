import { calendarDaysOff } from "../core/calendar/daysOff";
import { parseCalendarLink } from "../core/calendar/link";
import { Emitter } from "../core/emitter";

// The connected calendar (061/FR-003 to FR-005, FR-009, FR-011): one secret with the link, the
// dates worked out from it and the ignored dates. The link never leaves this module but to be
// downloaded: it is in no state, no error and no log.

export const CALENDAR_SECRET = "romeo-azdo.calendar";

const READ_EVERY_MS = 24 * 3_600_000;
const READ_LIMIT_MS = 30_000;

/** The secret, as JSON. Dates are YYYY-MM-DD. */
interface CalendarConnection {
  link: string;
  days: string[];
  ignored: string[];
  /** Epoch ms of the last read that worked, and of the last try. */
  readAt: number;
  triedAt: number;
}

/** What the rest of the extension sees of the connection. */
export type CalendarState =
  | { connected: false }
  | {
      connected: true;
      days: string[];
      ignored: string[];
      readAt: number;
      /** The last try did not work. */
      failed: boolean;
    };

/** The part of VS Code's secret storage the store uses. */
export interface CalendarSecrets {
  get(key: string): PromiseLike<string | undefined>;
  store(key: string, value: string): PromiseLike<void>;
  delete(key: string): PromiseLike<void>;
  onDidChange(listener: (e: { key: string }) => void): { dispose(): void };
}

export interface CalendarStoreDeps {
  secrets: CalendarSecrets;
  /** The text behind an `https` calendar link; throws `CalendarError`. */
  download: (link: string) => Promise<string>;
  /** The project's daily target in hours (061/FR-006). */
  dailyTargetHours: () => number;
  now?: () => number;
}

export class CalendarStore {
  private readonly changed = new Emitter<void>();
  /** Fires on every change of the secret, this window's and the others'. */
  readonly onDidChange = this.changed.event;
  private readonly subscription: { dispose(): void };
  private reading: Promise<boolean> | undefined;
  private writes: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: CalendarStoreDeps) {
    this.subscription = deps.secrets.onDidChange((e) => {
      if (e.key === CALENDAR_SECRET) this.changed.fire();
    });
  }

  async state(): Promise<CalendarState> {
    const current = await this.stored();
    if (!current) return { connected: false };
    return {
      connected: true,
      days: current.days,
      ignored: this.upcoming(current.ignored),
      readAt: current.readAt,
      failed: current.triedAt > current.readAt,
    };
  }

  /**
   * Reads the pasted link and saves it only when that works, in place of any other.
   * The ignored days stay: they are the user's dates. Throws `CalendarError`.
   */
  async connect(pasted: string): Promise<{ days: string[]; ignored: string[] }> {
    const link = parseCalendarLink(pasted);
    const at = this.now();
    const days = await this.daysOf(link);
    return this.queued(async () => {
      const ignored = this.upcoming((await this.stored())?.ignored ?? []);
      await this.save({ link, days, ignored, readAt: at, triedAt: at });
      return { days, ignored };
    });
  }

  /**
   * Reads the calendar again when the last try is over 24 hours old, or at once when `force`
   * (Retry, Refresh). One read at a time; it never throws for a calendar that cannot be read.
   */
  async read(force = false): Promise<void> {
    if (this.reading) {
      // A forced read is answered by a running one only if that one downloads.
      const downloaded = await this.reading;
      if (force && !downloaded) await this.read(true);
      return;
    }
    this.reading = this.readOnce(force).finally(() => {
      this.reading = undefined;
    });
    await this.reading;
  }

  ignore(days: readonly string[]): Promise<void> {
    return this.editIgnored((ignored) => [...new Set([...ignored, ...days])].sort());
  }

  restore(days: readonly string[]): Promise<void> {
    const gone = new Set(days);
    return this.editIgnored((ignored) => ignored.filter((day) => !gone.has(day)));
  }

  /** Deletes the link, the days and the ignored days (061/FR-005). */
  disconnect(): Promise<void> {
    return this.queued(async () => {
      await this.deps.secrets.delete(CALENDAR_SECRET);
    });
  }

  dispose(): void {
    this.subscription.dispose();
    this.changed.dispose();
  }

  /** True when it downloaded. */
  private async readOnce(force: boolean): Promise<boolean> {
    // Read just before downloading: another window may have done it.
    const before = await this.stored();
    if (!before) return false;
    const at = this.now();
    const age = at - before.triedAt;
    if (!force && age >= 0 && age <= READ_EVERY_MS) return false;

    let days: string[] | undefined;
    try {
      days = await this.daysOf(before.link);
    } catch {
      // Whatever it was, only the fact that it failed is kept: the state says so.
    }

    await this.queued(async () => {
      // Read again: a disconnect, another link or an ignore may have come meanwhile.
      const current = await this.stored();
      if (!current || current.link !== before.link || current.readAt > at) return;
      await this.save({
        ...current,
        ignored: this.upcoming(current.ignored),
        ...(days ? { days, readAt: at } : {}),
        triedAt: at,
      });
    });
    return true;
  }

  /** Download and reading of the text share one limit of 30 seconds. */
  private async daysOf(link: string): Promise<string[]> {
    // The real clock: the reading of the text checks its deadline against it.
    const deadline = Date.now() + READ_LIMIT_MS;
    const text = await this.deps.download(link);
    return calendarDaysOff(text, {
      today: this.today(),
      dailyTargetHours: this.deps.dailyTargetHours(),
      deadline,
    });
  }

  private editIgnored(edit: (ignored: string[]) => string[]): Promise<void> {
    return this.queued(async () => {
      const current = await this.stored();
      if (current) await this.save({ ...current, ignored: this.upcoming(edit(current.ignored)) });
    });
  }

  /** One change of the secret at a time, so none writes over another. */
  private queued<T>(change: () => Promise<T>): Promise<T> {
    const result = this.writes.then(change);
    this.writes = result.catch(() => {});
    return result;
  }

  /** None when nothing is stored or what is stored is damaged. */
  private async stored(): Promise<CalendarConnection | undefined> {
    const raw = await this.deps.secrets.get(CALENDAR_SECRET);
    if (raw === undefined) return undefined;
    try {
      const value: unknown = JSON.parse(raw);
      return isConnection(value) ? value : undefined;
    } catch {
      // The parser's message quotes the text, which holds the link.
      return undefined;
    }
  }

  private async save(connection: CalendarConnection): Promise<void> {
    await this.deps.secrets.store(CALENDAR_SECRET, JSON.stringify(connection));
  }

  private upcoming(days: readonly string[]): string[] {
    const today = this.today();
    return days.filter((day) => day >= today);
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  /** YYYY-MM-DD in the computer's time zone. */
  private today(): string {
    const date = new Date(this.now());
    const two = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  }
}

const isDays = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((day) => typeof day === "string");

function isConnection(v: unknown): v is CalendarConnection {
  if (typeof v !== "object" || v === null) return false;
  const c = v as Record<string, unknown>;
  return (
    typeof c.link === "string" &&
    isDays(c.days) &&
    isDays(c.ignored) &&
    typeof c.readAt === "number" &&
    typeof c.triedAt === "number"
  );
}
