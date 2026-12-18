import * as fs from "node:fs";
import * as fsp from "node:fs/promises";
import * as path from "node:path";
import * as cacache from "cacache";
import * as vscode from "vscode";
import { CacacheStore, cacheLimitBytes, type CacheInfo } from "../azdo/cacacheStore";
import type { DiskCache } from "../azdo/diskCache";
import type { AvatarDisk, GenerationSource } from "../store/avatarStore";
import { clearAll } from "../store/data/dataLayer";
import { config } from "./settings";

// Turns the disk cache on (006/FR-005) in the extension's global storage, shared by the windows:
// pruned at most once a week, after the startup reads, and emptied by "Clear the cache", which also
// removes the records the windows share (006 FR-017, `alsoClear`).

// "V2": installs that saved the copy with a plain put hold gigabytes of its old versions; a new
// key makes them prune once, a minute after the next start.
const PRUNED_KEY = "romeo-azdo.diskCachePrunedAtV2";
const PRUNE_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
const PRUNE_DELAY_MS = 60 * 1000;

const AVATARS_FOLDER = "avatars";
const AVATARS_GENERATION_FILE = "avatars-generation";
const AVATARS_MAX_BYTES = 10 * 1024 * 1024;

/** The photos' folder and the generation number the windows share (016 T008, plan "Clearing"). */
export interface AvatarsDisk {
  disk: AvatarDisk;
  generation: GenerationSource & { dispose(): void };
  /** Raises the generation, then empties the folder: what "Clear the cache" and `reset` do. */
  clear(): Promise<void>;
}

/** The generation lives next to the folder (not in it, which is deleted whole). */
function generationSource(dir: string): GenerationSource & { dispose(): void } {
  const file = path.join(dir, AVATARS_GENERATION_FILE);
  const listeners = new Set<() => void>();
  let watcher: fs.FSWatcher | undefined;
  const read = async (): Promise<number> => {
    const n = Number(await fsp.readFile(file, "utf8").catch(() => "0"));
    return Number.isFinite(n) ? n : 0;
  };
  const watch = (): void => {
    if (watcher) return;
    void fsp
      .mkdir(dir, { recursive: true })
      .then(() => {
        if (watcher) return;
        watcher = fs.watch(dir, { persistent: false }, (_e, name) => {
          if (name === null || name === AVATARS_GENERATION_FILE) listeners.forEach((l) => l());
        });
        watcher.on("error", () => watcher?.close());
      })
      .catch(() => undefined);
  };
  return {
    current: read,
    async bump() {
      const next = Math.max((await read()) + 1, Date.now());
      await fsp.mkdir(dir, { recursive: true });
      const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}`;
      await fsp.writeFile(tmp, String(next), "utf8");
      await fsp.rename(tmp, file);
      return next;
    },
    onDidChange(listener) {
      listeners.add(listener);
      watch();
      return { dispose: () => listeners.delete(listener) };
    },
    dispose() {
      watcher?.close();
      listeners.clear();
    },
  };
}

export function avatarsDisk(globalStorage: string): AvatarsDisk & { store: CacacheStore } {
  const folder = path.join(globalStorage, AVATARS_FOLDER);
  const store = new CacacheStore(folder, () => AVATARS_MAX_BYTES);
  const generation = generationSource(globalStorage);
  const disk: AvatarDisk = {
    get: (key) => store.get(key),
    put: (key, data, metadata) => store.put(key, data, metadata),
    remove: async (key) => {
      await (
        cacache.rm.entry as unknown as (
          c: string,
          k: string,
          o: { removeFully: boolean },
        ) => Promise<unknown>
      )(folder, key, { removeFully: true });
    },
    clear: () => store.clear(),
  };
  return {
    store,
    disk,
    generation,
    // Raised BEFORE the folder is cleared, so a read in flight sees it before it writes.
    clear: async () => {
      let failure: { error: unknown } | undefined;
      try {
        await generation.bump();
      } catch (error) {
        failure = { error };
      }
      try {
        await store.clear();
      } catch (error) {
        failure = { error };
      }
      if (failure) throw failure.error;
    },
  };
}

export function registerDiskCache(
  context: vscode.ExtensionContext,
  cache: DiskCache,
  alsoClear: () => Promise<void> = async () => undefined,
  /** The memory of `AvatarStore` (T016 passes `() => avatars.forget()`). */
  onAvatarsCleared: () => void = () => undefined,
): {
  info(): Promise<CacheInfo | undefined>;
  avatars: AvatarsDisk;
  /** The answers' store: the saved copy (036/FR-014) keeps its entries in it. */
  store: CacacheStore;
  disposables: vscode.Disposable[];
} {
  const avatars = avatarsDisk(context.globalStorageUri.fsPath);
  const store = new CacacheStore(path.join(context.globalStorageUri.fsPath, "azdo-cache"), () =>
    cacheLimitBytes(config().get<number>("cache.maxSizeMB")),
  );
  cache.setStore(store);
  const prunedAt = context.globalState.get<number>(PRUNED_KEY, 0);
  const timer =
    Date.now() - prunedAt > PRUNE_EVERY_MS
      ? setTimeout(() => {
          void avatars.store.prune().catch(() => undefined);
          void store
            .prune()
            .then(() => context.globalState.update(PRUNED_KEY, Date.now()))
            .catch(() => undefined);
        }, PRUNE_DELAY_MS)
      : undefined;
  return {
    info: () => store.info().catch(() => undefined),
    avatars,
    store,
    disposables: [
      { dispose: () => avatars.generation.dispose() },
      { dispose: () => clearTimeout(timer) },
      { dispose: () => cache.setStore(undefined) },
      vscode.commands.registerCommand("romeo-azdo.clearCache", async () => {
        const results = await Promise.allSettled([store.clear(), alsoClear(), avatars.clear()]);
        // The memory is dropped whatever failed: a half-cleared cache must not keep showing photos.
        onAvatarsCleared();
        clearAll(); // 036/FR-017
        if (results.every((r) => r.status === "fulfilled")) {
          void vscode.window.showInformationMessage(
            "The cache of Azure DevOps answers was cleared.",
          );
        } else {
          void vscode.window.showWarningMessage(
            "The cache could not be cleared. Try again after reloading the window.",
          );
        }
      }),
    ],
  };
}
