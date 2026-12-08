import { dataLayerFor } from "./dataLayer";

let nextId = 0;

/** Where a cache without its own `onHit` reports its hits (the request log, set by the host). */
let defaultHit: ((name: string) => void) | undefined;

export function setDefaultCacheHit(fn: ((name: string) => void) | undefined): void {
  defaultHit = fn;
}

/**
 * A time-to-live read cache on the data layer's query client (036/FR-007): one per store and
 * organization. Concurrent asks share one request, failures are not cached, and each fresh hit
 * calls `onHit` (FR-008). Freshness is judged against the injected `now`, so tests can move time.
 */
export class QueryCache<T> {
  private readonly id = nextId++;
  private readonly at = new Map<string, number>();
  hits = 0;

  constructor(
    private readonly name: string,
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
    /** Called on every hit with the cache's name, for the usage report and the log (006 story 3, 037/FR-013). */
    private readonly onHit?: (name: string) => void,
  ) {}

  private keyOf(org: string, key: string): readonly unknown[] {
    return ["cache", this.name, this.id, org.toLowerCase(), key];
  }

  get(org: string, key: string, load: () => Promise<T>): Promise<T> {
    const qc = dataLayerFor(org).queryClient;
    const queryKey = this.keyOf(org, key);
    const stamp = `${org.toLowerCase()}\n${key}`;
    const state = qc.getQueryState<{ v: T }>(queryKey);
    const at = this.at.get(stamp);
    const fresh =
      state?.data !== undefined &&
      state.fetchStatus === "idle" &&
      at !== undefined &&
      this.now() - at < this.ttlMs;
    if (fresh) {
      this.hits++;
      (this.onHit ?? defaultHit)?.(this.name);
    }
    const fetching = state?.fetchStatus === "fetching";
    // The value is boxed: a query may not resolve to undefined, and some reads do.
    const boxed = qc.fetchQuery<{ v: T }>({
      queryKey,
      queryFn: async () => {
        const value = await load();
        this.at.set(stamp, this.now());
        return { v: value };
      },
      staleTime: fresh || fetching ? Infinity : 0,
      gcTime: Infinity,
      retry: false,
    });
    return boxed.then((b) => b.v);
  }

  /** Forgets one entry; `clear` forgets all of this cache's entries (every organization). */
  clearKey(org: string, key: string): void {
    this.at.delete(`${org.toLowerCase()}\n${key}`);
    dataLayerFor(org).queryClient.removeQueries({ queryKey: this.keyOf(org, key), exact: true });
  }

  clear(): void {
    const orgs = new Set([...this.at.keys()].map((s) => s.split("\n")[0]!));
    this.at.clear();
    for (const org of orgs)
      dataLayerFor(org).queryClient.removeQueries({ queryKey: ["cache", this.name, this.id] });
  }
}
