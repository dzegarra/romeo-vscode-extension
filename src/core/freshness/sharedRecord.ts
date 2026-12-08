// The shared record (006 FR-014, FR-016): the answer of the last cycle of one organization and
// project, written by whichever window fetched it, read by the others. One file per cycle kind,
// written atomically (a temp file renamed over the old one), so a reader never sees half a record.
// Anything it cannot use (missing, corrupt, another format, another project) is a miss.
//
// It holds what the view already shows (ids, the fields read, the server's asOf): no token, no
// header. The file system is injected; `vscode/sharedRecordStore.ts` gives the real one.

/** Bumped when the shape of `answer` changes: older records are then misses. */
export const SHARED_RECORD_VERSION = 1;

export interface RecordFs {
  /** Rejects when the file is not there. */
  readFile(path: string): Promise<string>;
  writeFile(path: string, data: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  mkdirp(path: string): Promise<void>;
  /** Removes a file or a folder with what it holds; resolves when it is not there. */
  rm(path: string): Promise<void>;
  /** The files under the folder, at any depth (empty when it is not there). */
  listFiles(path: string): Promise<string[]>;
}

export interface SharedRecord<T> {
  version: number;
  org: string;
  project: string;
  /** The cycle: "fast", "slow"… (the caller's names). */
  kind: string;
  /** Local clock of the writer, epoch ms. */
  writtenAt: number;
  /** The window that wrote it, so a window does not take its own write as news (FR-017). */
  writer: string;
  /** The server's time of the answer: the next "changed since" watermark (FR-007). */
  asOf?: string;
  answer: T;
}

export interface ThrottleRecord {
  version: number;
  org: string;
  until: number;
  writer: string;
}

const lower = (s: string) => s.toLowerCase();
/** A name that is safe as one path segment on every system ("." and ".." included). */
const segment = (s: string) => encodeURIComponent(lower(s)).replace(/\./g, "%2E");

/** Where the records live inside the shared folder; paths use "/" (fine for Node on Windows too). */
export const recordPaths = (root: string) => ({
  org: (org: string) => `${root}/${segment(org)}`,
  project: (org: string, project: string) => `${root}/${segment(org)}/p/${segment(project)}`,
  record: (org: string, project: string, kind: string) =>
    `${root}/${segment(org)}/p/${segment(project)}/${segment(kind)}.json`,
  lock: (org: string, project: string, kind: string) =>
    `${root}/${segment(org)}/p/${segment(project)}/${segment(kind)}.lock`,
  /** Throttling is per organization (API-LIM-1), so it is shared by all its projects. */
  throttle: (org: string) => `${root}/${segment(org)}/throttle.json`,
});

/** Written less than one interval ago on the local clock (a record from the future is not). */
export const isFresh = (r: { writtenAt: number }, intervalMs: number, now: number): boolean =>
  r.writtenAt <= now && now - r.writtenAt < intervalMs;

export class SharedRecords {
  private readonly paths: ReturnType<typeof recordPaths>;
  private tmpCount = 0;

  constructor(
    private readonly fs: RecordFs,
    private readonly root: string,
    /** This window's id (random per activation, safe in a file name). */
    readonly writer: string,
  ) {
    this.paths = recordPaths(root);
  }

  get path(): ReturnType<typeof recordPaths> {
    return this.paths;
  }

  async read<T>(
    org: string,
    project: string,
    kind: string,
    /** Checks the answer's shape; a record that fails it is a miss. */
    valid: (answer: unknown) => answer is T = (a): a is T => a !== undefined,
  ): Promise<SharedRecord<T> | undefined> {
    const r = await this.readJson(this.paths.record(org, project, kind));
    if (
      !r ||
      r.version !== SHARED_RECORD_VERSION ||
      typeof r.org !== "string" ||
      lower(r.org) !== lower(org) ||
      typeof r.project !== "string" ||
      lower(r.project) !== lower(project) ||
      r.kind !== kind ||
      typeof r.writtenAt !== "number" ||
      typeof r.writer !== "string" ||
      (r.asOf !== undefined && typeof r.asOf !== "string") ||
      !valid(r.answer)
    )
      return undefined;
    return r as unknown as SharedRecord<T>;
  }

  /** Atomic: a failed write leaves the previous record as it was. Rejects on failure. */
  async write<T>(record: Omit<SharedRecord<T>, "version" | "writer">): Promise<SharedRecord<T>> {
    const full: SharedRecord<T> = {
      version: SHARED_RECORD_VERSION,
      writer: this.writer,
      ...record,
    };
    await this.fs.mkdirp(this.paths.project(record.org, record.project));
    await this.writeAtomic(this.paths.record(record.org, record.project, record.kind), full);
    return full;
  }

  /** Atomic write of any JSON value at `path` (its folder is made first); rejects on failure. */
  async writeJson(path: string, value: unknown): Promise<void> {
    await this.fs.mkdirp(path.slice(0, Math.max(0, path.lastIndexOf("/"))) || ".");
    await this.writeAtomic(path, value);
  }

  /** The time until which the organization is throttled, if another window (or this one) said so. */
  async readThrottle(org: string, now: number): Promise<ThrottleRecord | undefined> {
    const r = await this.readJson(this.paths.throttle(org));
    if (
      !r ||
      r.version !== SHARED_RECORD_VERSION ||
      typeof r.org !== "string" ||
      lower(r.org) !== lower(org) ||
      typeof r.until !== "number" ||
      typeof r.writer !== "string" ||
      r.until <= now
    )
      return undefined;
    return r as unknown as ThrottleRecord;
  }

  async writeThrottle(org: string, until: number): Promise<void> {
    const r: ThrottleRecord = { version: SHARED_RECORD_VERSION, org, until, writer: this.writer };
    await this.fs.mkdirp(this.paths.org(org));
    await this.writeAtomic(this.paths.throttle(org), r);
  }

  /**
   * Clear cache (FR-017): every record of every organization. The files only: the folders stay,
   * so the watchers of the other windows keep working, and so do the locks of their fetches.
   */
  async clear(): Promise<void> {
    const files = await this.fs.listFiles(this.root);
    await Promise.all(files.map((f) => this.fs.rm(f)));
  }

  private async readJson(path: string): Promise<Record<string, unknown> | undefined> {
    try {
      const parsed: unknown = JSON.parse(await this.fs.readFile(path));
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : undefined;
    } catch {
      return undefined; // missing or corrupt: a miss
    }
  }

  private async writeAtomic(path: string, value: unknown): Promise<void> {
    const tmp = `${path}.${this.writer}.${++this.tmpCount}.tmp`;
    try {
      await this.fs.writeFile(tmp, JSON.stringify(value));
      await this.fs.rename(tmp, path);
    } catch (e) {
      await this.fs.rm(tmp).catch(() => undefined);
      throw e;
    }
  }
}
