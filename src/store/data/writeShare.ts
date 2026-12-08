import { watch, type FSWatcher } from "node:fs";
import * as fsp from "node:fs/promises";
import * as path from "node:path";
import type { WorkItemRow } from "../../core/data/types";
import type { DataLayer } from "./dataLayer";

// Save-sharing between windows (036/FR-013 last sentence): after an answered write the row goes to
// `writes/<org>/<window id>-<n>.json` in the shared folder (write to a temp name, then rename: the
// same atomic write as the shared record). The other windows' watcher applies it through the layer's
// merge (a lower rev is ignored) and skips this window's own files. Files older than 10 minutes go.

export const WRITE_FILE_TTL_MS = 10 * 60_000;

interface WriteFile {
  v: 1;
  at: number;
  row: WorkItemRow;
}

const isWriteFile = (v: unknown): v is WriteFile => {
  const r = (v as WriteFile | null)?.row;
  return (
    (v as WriteFile | null)?.v === 1 &&
    typeof (v as WriteFile).at === "number" &&
    typeof r?.id === "number" &&
    typeof r.rev === "number" &&
    typeof r.project === "string" &&
    typeof r.fields === "object" &&
    r.fields !== null
  );
};

export interface WriteShare {
  /** Pass to the writer's `onAnswered`. */
  onAnswered: (row: WorkItemRow) => void;
  dispose: () => void;
}

/** `sharedDir` is the shared folder (the shared records' root); files go under `writes/<org>/`. */
export function startWriteShare(
  layer: DataLayer,
  sharedDir: string,
  windowId: string,
  now: () => number = Date.now,
): WriteShare {
  const dir = path.join(sharedDir, "writes", encodeURIComponent(layer.org.toLowerCase()));
  let n = 0;
  let closed = false;
  let watcher: FSWatcher | undefined;
  const seen = new Map<string, number>(); // file name → mtime applied
  let running: Promise<void> = Promise.resolve();

  async function sweepAndApply(): Promise<void> {
    const names = await fsp.readdir(dir).catch(() => [] as string[]);
    for (const name of names) {
      if (closed) return;
      if (!name.endsWith(".json")) continue; // temp files are not news yet
      const file = path.join(dir, name);
      const st = await fsp.stat(file).catch(() => undefined);
      if (!st) continue;
      if (now() - st.mtimeMs > WRITE_FILE_TTL_MS) {
        await fsp.rm(file, { force: true }).catch(() => undefined);
        seen.delete(name);
        continue;
      }
      if (name.startsWith(`${windowId}-`) || seen.get(name) === st.mtimeMs) continue;
      seen.set(name, st.mtimeMs);
      try {
        const data: unknown = JSON.parse(await fsp.readFile(file, "utf8"));
        if (!isWriteFile(data)) continue;
        const { row } = data;
        layer.collections.applyAnswers([
          {
            answer: {
              id: row.id,
              rev: row.rev,
              fields: row.fields,
              relations: row.relations,
              readAt: data.at,
              fieldsAsked: Object.keys(row.fields),
            },
            project: row.project,
          },
        ]);
      } catch {
        // A file that cannot be read or parsed is not news.
      }
    }
  }

  const scan = (): void => {
    running = running.then(sweepAndApply).catch(() => undefined);
  };

  void fsp
    .mkdir(dir, { recursive: true })
    .then(() => {
      if (closed) return;
      watcher = watch(dir, { persistent: false }, () => scan());
      watcher.on("error", () => watcher?.close());
      scan();
    })
    .catch(() => undefined); // a folder that cannot be used means working alone

  async function share(row: WorkItemRow): Promise<void> {
    const name = `${windowId}-${n++}`;
    const body: WriteFile = { v: 1, at: now(), row };
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(path.join(dir, `${name}.tmp`), JSON.stringify(body), "utf8");
    await fsp.rename(path.join(dir, `${name}.tmp`), path.join(dir, `${name}.json`));
    scan(); // any window may sweep
  }

  return {
    onAnswered: (row) => void share(row).catch(() => undefined),
    dispose() {
      closed = true;
      watcher?.close();
    },
  };
}
