import type { LockFs } from "../dirLock";
import type { RecordFs } from "../sharedRecord";

// An in-memory file system for the shared record and lock tests (006 T019, T020). Two windows
// in a test are two objects on the same `MemoryFs`. `failNext` makes one call fail.

const err = (code: string) => Object.assign(new Error(code), { code });

export class MemoryFs implements RecordFs, LockFs {
  readonly files = new Map<string, string>();
  /** Directory path → mtime. */
  readonly dirs = new Map<string, number>();
  private readonly failing = new Map<string, unknown>();

  constructor(private readonly now: () => number = Date.now) {}

  /** The next call of `op` rejects with `error` (a code like "EACCES" by default). */
  failNext(op: keyof RecordFs | keyof LockFs, error: unknown = err("EACCES")): void {
    this.failing.set(op, error);
  }

  private check(op: string): void {
    if (!this.failing.has(op)) return;
    const e = this.failing.get(op);
    this.failing.delete(op);
    throw e;
  }

  async readFile(path: string): Promise<string> {
    this.check("readFile");
    const f = this.files.get(path);
    if (f === undefined) throw err("ENOENT");
    return f;
  }

  async writeFile(path: string, data: string): Promise<void> {
    this.check("writeFile");
    this.files.set(path, data);
  }

  async rename(from: string, to: string): Promise<void> {
    this.check("rename");
    const f = this.files.get(from);
    if (f === undefined) throw err("ENOENT");
    this.files.delete(from);
    this.files.set(to, f);
  }

  async mkdirp(path: string): Promise<void> {
    this.check("mkdirp");
    if (!this.dirs.has(path)) this.dirs.set(path, this.now());
  }

  async mkdir(path: string): Promise<void> {
    this.check("mkdir");
    if (this.dirs.has(path)) throw err("EEXIST");
    this.dirs.set(path, this.now());
  }

  async stat(path: string): Promise<{ mtimeMs: number }> {
    this.check("stat");
    const m = this.dirs.get(path);
    if (m === undefined) throw err("ENOENT");
    return { mtimeMs: m };
  }

  async touch(path: string, ms: number): Promise<void> {
    this.check("touch");
    if (!this.dirs.has(path)) throw err("ENOENT");
    this.dirs.set(path, ms);
  }

  async listFiles(path: string): Promise<string[]> {
    this.check("listFiles");
    return [...this.files.keys()].filter((p) => p.startsWith(`${path}/`));
  }

  async rm(path: string): Promise<void> {
    this.check("rm");
    const under = (p: string) => p === path || p.startsWith(`${path}/`);
    for (const p of this.files.keys()) if (under(p)) this.files.delete(p);
    for (const p of this.dirs.keys()) if (under(p)) this.dirs.delete(p);
  }
}
