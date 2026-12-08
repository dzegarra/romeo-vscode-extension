import type { HeldRow } from "../../core/data/types";
import type { HeldKind } from "./collections";
import { DataLayer } from "./dataLayer";

// Held reads of the stores (pull requests, policies, threads, builds, runs) as rows of the
// organization's data layer (036/FR-012): a Map-shaped view over one prefix of one collection, so
// a store keeps its code and the rows are shared by every view of the organization. 019b's key
// (`fp`) and age (`readAt`) are copied to the row by `meta`.

export type HeldMeta<V> = (value: V) => { fp?: string; readAt?: number };

export class HeldMap<V> {
  private readonly touched = new Set<DataLayer>();

  constructor(
    private readonly layer: () => DataLayer | undefined,
    private readonly kind: HeldKind,
    private readonly prefix: string,
    private readonly meta?: HeldMeta<V>,
  ) {}

  private rowKey(layer: DataLayer, k: string): string {
    return `${layer.org}:${this.prefix}:${k}`;
  }

  get(k: string): V | undefined {
    const layer = this.layer();
    return layer
      ? (layer.collections[this.kind].get(this.rowKey(layer, k)) as HeldRow<V> | undefined)?.value
      : undefined;
  }

  has(k: string): boolean {
    const layer = this.layer();
    return !!layer && layer.collections[this.kind].has(this.rowKey(layer, k));
  }

  set(k: string, value: V): void {
    const layer = this.layer();
    if (!layer) return;
    this.touched.add(layer);
    const row: HeldRow<V> = { key: this.rowKey(layer, k), value, ...this.meta?.(value) };
    this.apply(layer, [row], []);
  }

  delete(k: string): void {
    const layer = this.layer();
    if (layer) this.apply(layer, [], [this.rowKey(layer, k)]);
  }

  /** The keys (without the prefix) held for the current organization. */
  keys(): string[] {
    const layer = this.layer();
    if (!layer) return [];
    const head = `${layer.org}:${this.prefix}:`;
    return [...layer.collections[this.kind].keys()]
      .filter((key) => key.startsWith(head))
      .map((key) => key.slice(head.length));
  }

  values(): V[] {
    return this.keys().flatMap((k) => {
      const v = this.get(k);
      return v === undefined ? [] : [v];
    });
  }

  get size(): number {
    return this.keys().length;
  }

  /** Deletes this prefix in every layer it wrote to. */
  clear(): void {
    const layers = new Set(this.touched);
    const now = this.layer();
    if (now) layers.add(now);
    for (const layer of layers) {
      const head = `${layer.org}:${this.prefix}:`;
      const gone = [...layer.collections[this.kind].keys()].filter((key) => key.startsWith(head));
      this.apply(layer, [], gone);
    }
  }

  private apply(layer: DataLayer, add: HeldRow[], remove: string[]): void {
    const c = layer.collections;
    switch (this.kind) {
      case "pullRequests":
        return c.applyPullRequests(add, remove);
      case "policies":
        return c.applyPolicies(add, remove);
      case "threads":
        return c.applyThreads(add, remove);
      case "builds":
        return c.applyBuilds(add, remove);
      case "runs":
        return c.applyRuns(add, remove);
      case "repos":
        return c.applyRepos(add, remove);
    }
  }
}

/** One held value (a list, a snapshot): a map with one key. */
export class HeldCell<V> {
  private readonly map: HeldMap<V>;

  constructor(
    layer: () => DataLayer | undefined,
    kind: HeldKind,
    name: string,
    meta?: HeldMeta<V>,
  ) {
    this.map = new HeldMap<V>(layer, kind, name, meta);
  }

  get(): V | undefined {
    return this.map.get("");
  }

  set(value: V | undefined): void {
    if (value === undefined) this.map.delete("");
    else this.map.set("", value);
  }
}

/**
 * The data layer a store writes to: the shared one of its organization (`make`, from the host), or
 * (stores built without one: tests) a layer of its own. `use` names the organization once a
 * connection is known; until then there is no layer and nothing is held.
 */
export class StoreLayer {
  private org: string | undefined;
  private readonly own = new Map<string, DataLayer>();

  constructor(private readonly make?: (org: string) => DataLayer) {}

  use(org: string): void {
    this.org = org;
  }

  /** Bound: the maps take it as their layer source. */
  readonly current = (): DataLayer | undefined => {
    if (this.org === undefined) return undefined;
    if (this.make) return this.make(this.org);
    let layer = this.own.get(this.org);
    if (!layer) this.own.set(this.org, (layer = new DataLayer(this.org)));
    return layer;
  };
}
