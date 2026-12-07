// Counters for "Developer: measure views" (037 FR-001, FR-016): per view, how many messages the host
// posted, their size, how long the model took to build, and how often each component rendered.
// Names and numbers only, never content. Pure: no vscode import.

export interface ViewMeasureRow {
  view: string;
  messages: number;
  bytes: number;
  largest: number;
  /** Model builds timed (those that reported a duration). */
  builds: number;
  buildAvgMs: number;
  buildMaxMs: number;
  /** Renders per component name, all of them. */
  renders: Record<string, number>;
}

export class ViewMeasures {
  private enabled = false;
  private readonly views = new Map<
    string,
    {
      messages: number;
      bytes: number;
      largest: number;
      builds: number;
      buildTotal: number;
      buildMax: number;
      renders: Map<string, number>;
    }
  >();
  private readonly listeners = new Set<(on: boolean) => void>();

  get on(): boolean {
    return this.enabled;
  }

  /** Turns counting on or off; turning it off drops what was counted. */
  setOn(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) this.views.clear();
    for (const l of this.listeners) l(on);
  }

  /** Called when counting turns on or off; returns the way to stop listening. */
  onChange(listener: (on: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private entry(view: string) {
    let e = this.views.get(view);
    if (!e) {
      e = {
        messages: 0,
        bytes: 0,
        largest: 0,
        builds: 0,
        buildTotal: 0,
        buildMax: 0,
        renders: new Map(),
      };
      this.views.set(view, e);
    }
    return e;
  }

  /** One posted message of `bytes`; `buildMs` when the model behind it was timed. */
  message(view: string, bytes: number, buildMs?: number): void {
    if (!this.enabled) return;
    const e = this.entry(view);
    e.messages++;
    e.bytes += bytes;
    e.largest = Math.max(e.largest, bytes);
    if (buildMs !== undefined) {
      e.builds++;
      e.buildTotal += buildMs;
      e.buildMax = Math.max(e.buildMax, buildMs);
    }
  }

  /** Render counts the page reported (since its last report). */
  renders(view: string, counts: Readonly<Record<string, number>>): void {
    if (!this.enabled) return;
    const e = this.entry(view);
    for (const [name, n] of Object.entries(counts))
      e.renders.set(name, (e.renders.get(name) ?? 0) + n);
  }

  snapshot(): ViewMeasureRow[] {
    return [...this.views]
      .map(([view, e]) => ({
        view,
        messages: e.messages,
        bytes: e.bytes,
        largest: e.largest,
        builds: e.builds,
        buildAvgMs: e.builds ? e.buildTotal / e.builds : 0,
        buildMaxMs: e.buildMax,
        renders: Object.fromEntries(e.renders),
      }))
      .sort((a, b) => a.view.localeCompare(b.view));
  }
}
