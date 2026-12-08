import { randomBytes } from "node:crypto";
import { watch, type FSWatcher } from "node:fs";
import * as fsp from "node:fs/promises";
import * as path from "node:path";
import type * as vscode from "vscode";
import {
  RecordFollower,
  SharedFetch,
  SharedRecords,
  ThrottleShare,
  tryLock,
  type LockFs,
  type PauseHolder,
  type RecordFs,
  type SharedRecord,
} from "../core/freshness";

// The real side of the fetch shared by the windows of a project (006 FR-014..FR-017, T023–T025):
// the folder in the extension's global storage (one per user and machine, the same for every
// window), Node's file system, the `mkdir` lock and the file watchers. The decisions are in
// `core/freshness`. Nothing here shows an error: a folder that cannot be used means working alone.

const nodeFs: RecordFs & LockFs = {
  readFile: (p) => fsp.readFile(p, "utf8"),
  writeFile: (p, data) => fsp.writeFile(p, data, "utf8"),
  rename: (from, to) => fsp.rename(from, to),
  mkdirp: async (p) => {
    await fsp.mkdir(p, { recursive: true });
  },
  mkdir: (p) => fsp.mkdir(p),
  stat: (p) => fsp.stat(p),
  rm: (p) => fsp.rm(p, { recursive: true, force: true }),
  listFiles: async (p) => {
    const entries = await fsp.readdir(p, { recursive: true, withFileTypes: true }).catch(() => []);
    return entries.filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
  },
  touch: (p, ms) => fsp.utimes(p, new Date(ms), new Date(ms)),
};

/** Watches one folder for one file name; quiet when the platform cannot watch. */
function watchFile(dir: string, file: string, onChange: () => void): () => void {
  let watcher: FSWatcher | undefined;
  let closed = false;
  void fsp
    .mkdir(dir, { recursive: true })
    .then(() => {
      if (closed) return;
      watcher = watch(dir, { persistent: false }, (_event, name) => {
        // Some platforms give no name: look anyway, the follower drops what is not news.
        if (name === null || name === file) onChange();
      });
      watcher.on("error", () => watcher?.close());
    })
    .catch(() => undefined);
  return () => {
    closed = true;
    watcher?.close();
  };
}

export interface Followed extends vscode.Disposable {
  /** This window used or wrote the record of that time (no news to pass on). */
  seen(writtenAt: number): void;
}

interface Watch {
  stop: () => void;
}

export class SharedRecordStore implements vscode.Disposable {
  readonly records: SharedRecords;
  readonly fetch: SharedFetch;
  private readonly throttle: ThrottleShare;
  private readonly stopThrottle: () => void;
  private readonly watches = new Set<Watch>();
  private orgWatch: Watch | undefined;
  private watchedOrg: string | undefined;

  /** The folder of the usage totals (037 FR-009), beside the shared records. */
  readonly usageDir: string;

  constructor(globalStorage: string, gateway: PauseHolder) {
    this.usageDir = path.join(globalStorage, "usage").replace(/\\/g, "/");
    const root = path.join(globalStorage, "shared-fetch");
    this.records = new SharedRecords(nodeFs, root, randomBytes(6).toString("hex"));
    this.fetch = new SharedFetch({
      records: this.records,
      lock: (org, project, kind) =>
        tryLock(this.records.path.lock(org, project, kind), { fs: nodeFs, now: Date.now }),
      now: Date.now,
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
    this.throttle = new ThrottleShare(this.records, gateway, Date.now);
    this.stopThrottle = this.throttle.start();
  }

  /** The organization of this window's connection: take and follow its shared pause (FR-016). */
  watchOrg(org: string | undefined): void {
    if (org?.toLowerCase() === this.watchedOrg?.toLowerCase()) return;
    if (this.orgWatch) this.unwatch(this.orgWatch);
    this.orgWatch = undefined;
    this.watchedOrg = org;
    if (org === undefined) return;
    this.orgWatch = this.watch(this.records.path.throttle(org), () => {
      void this.throttle.changed(org);
    });
    void this.throttle.changed(org);
  }

  /** Passes on, once, each newer record another window writes for this cycle (FR-017). */
  follow<T>(
    where: { org: string; project: string; kind: string },
    onNews: (record: SharedRecord<T>) => void,
    valid?: (answer: unknown) => answer is T,
  ): Followed {
    const follower = new RecordFollower<T>(this.records, where, onNews, valid);
    const w = this.watch(this.records.path.record(where.org, where.project, where.kind), () => {
      void follower.changed();
    });
    return { seen: (at) => follower.seen(at), dispose: () => this.unwatch(w) };
  }

  /** The files the usage totals use: the atomic write of the shared record and Node's file system. */
  usageFiles(): {
    writeJson(path: string, value: unknown): Promise<void>;
    readFile(path: string): Promise<string>;
    listFiles(path: string): Promise<string[]>;
    rm(path: string): Promise<void>;
  } {
    return {
      writeJson: (p, v) => this.records.writeJson(p, v),
      readFile: (p) => nodeFs.readFile(p),
      listFiles: (p) => nodeFs.listFiles(p),
      rm: (p) => nodeFs.rm(p),
    };
  }

  /** Clear cache (`romeo-azdo.clearCache`, FR-017): the record files; the watched folders stay. */
  clear(): Promise<void> {
    return this.records.clear();
  }

  dispose(): void {
    this.stopThrottle();
    for (const w of this.watches) this.unwatch(w);
  }

  private watch(file: string, onChange: () => void): Watch {
    const w: Watch = { stop: watchFile(path.dirname(file), path.basename(file), onChange) };
    this.watches.add(w);
    return w;
  }

  private unwatch(w: Watch): void {
    w.stop();
    this.watches.delete(w);
  }
}
