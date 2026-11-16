import * as path from "node:path";
import * as vscode from "vscode";
import { CacacheStore, cacheLimitBytes, type CacheInfo } from "../azdo/cacacheStore";
import type { DiskCache } from "../azdo/diskCache";
import { config } from "./settings";

// Turns the disk cache on (006/FR-005) in the extension's global storage, shared by the windows:
// pruned at most once a week, after the startup reads, and emptied by "Clear the cache", which also
// removes the records the windows share (006 FR-017, `alsoClear`).

const PRUNED_KEY = "ado.diskCachePrunedAt";
const PRUNE_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
const PRUNE_DELAY_MS = 60 * 1000;

export function registerDiskCache(
  context: vscode.ExtensionContext,
  cache: DiskCache,
  alsoClear: () => Promise<void> = async () => undefined,
): { info(): Promise<CacheInfo | undefined>; disposables: vscode.Disposable[] } {
  const store = new CacacheStore(path.join(context.globalStorageUri.fsPath, "azdo-cache"), () =>
    cacheLimitBytes(config().get<number>("cache.maxSizeMB")),
  );
  cache.setStore(store);
  const prunedAt = context.globalState.get<number>(PRUNED_KEY, 0);
  const timer =
    Date.now() - prunedAt > PRUNE_EVERY_MS
      ? setTimeout(() => {
          void store
            .prune()
            .then(() => context.globalState.update(PRUNED_KEY, Date.now()))
            .catch(() => undefined);
        }, PRUNE_DELAY_MS)
      : undefined;
  return {
    info: () => store.info().catch(() => undefined),
    disposables: [
      { dispose: () => clearTimeout(timer) },
      { dispose: () => cache.setStore(undefined) },
      vscode.commands.registerCommand("ado.clearCache", async () => {
        try {
          await Promise.all([store.clear(), alsoClear()]);
          void vscode.window.showInformationMessage(
            "The cache of Azure DevOps answers was cleared.",
          );
        } catch {
          void vscode.window.showWarningMessage(
            "The cache could not be cleared. Try again after reloading the window.",
          );
        }
      }),
    ],
  };
}
