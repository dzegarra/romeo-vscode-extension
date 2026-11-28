// A memory cache with a time to live per entry, shared by the stores (006/FR-005: memory only
// in phase one). Concurrent asks for the same key share one request.

export class TtlCache<T> {
  private readonly entries = new Map<string, { value: Promise<T>; at: number }>();
  hits = 0;

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
    /** Called on every hit, for the usage report (006 story 3). */
    private readonly onHit?: () => void,
  ) {}

  get(key: string, load: () => Promise<T>): Promise<T> {
    const e = this.entries.get(key);
    if (e && this.now() - e.at < this.ttlMs) {
      this.hits++;
      this.onHit?.();
      return e.value;
    }
    const value = load();
    this.entries.set(key, { value, at: this.now() });
    value.catch(() => this.entries.delete(key)); // failures are not cached
    return value;
  }

  clearKey(key: string): void {
    this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
  }
}
