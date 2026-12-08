import { AsyncLocalStorage } from "node:async_hooks";

// Every entry point (view refresh, command, poller) names its feature, so each request
// record says who asked (006/FR-002).

const storage = new AsyncLocalStorage<string>();

export function withFeature<T>(feature: string, fn: () => T): T {
  return storage.run(feature, fn);
}

/** Runs `fn` under `feature` unless a caller already named one (a store's own reads). */
export function withDefaultFeature<T>(feature: string, fn: () => T): T {
  return storage.getStore() === undefined ? storage.run(feature, fn) : fn();
}

/** The functions of a store's deps, each run under `feature` unless its caller named one. */
export function named<T extends object>(feature: string, deps: T): T {
  const out = { ...deps } as Record<string, unknown>;
  for (const [key, value] of Object.entries(out)) {
    if (typeof value === "function") {
      const fn = value as (...args: unknown[]) => unknown;
      out[key] = (...args: unknown[]) => withDefaultFeature(feature, () => fn(...args));
    }
  }
  return out as T;
}

export function currentFeature(): string {
  return storage.getStore() ?? "unnamed";
}
