import { AsyncLocalStorage } from "node:async_hooks";

// Every entry point (view refresh, command, poller) names its feature, so each request
// record says who asked (006/FR-002).

const storage = new AsyncLocalStorage<string>();

export function withFeature<T>(feature: string, fn: () => T): T {
  return storage.run(feature, fn);
}

export function currentFeature(): string {
  return storage.getStore() ?? "unnamed";
}
