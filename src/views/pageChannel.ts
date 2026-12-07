// The host side of one page's data (037 T002, FR-003, plan "Data"/"Messages"): it keeps the last model
// sent to the page and numbers every post, so the page can see a gap and ask for the whole model again.
// Whole models only for now; T007 adds `patch { seq, base, delta }` next to `send` (see the seam below).
// Shared by every view host, one channel per page. No vscode import.
// While `measures.on` it counts what it posts (T004, FR-001) and tells the page to count renders.

import type { ViewMeasures } from "./viewMeasures";

/** Host to page: the whole model, numbered. */
export interface PageModelMessage {
  type: "model";
  seq: number;
  model: unknown;
}

/** Page to host: "send me the whole model" (a gap in `seq`, or a page that just started). */
export interface PageResyncMessage {
  type: "resync";
  /** The last `seq` the page applied, if any. */
  have?: number;
}

/** Host to page: count renders (and report them) or stop. */
export interface PageMeasureMessage {
  type: "measure";
  on: boolean;
}

export interface PageChannelDeps {
  post: (message: PageModelMessage | PageMeasureMessage) => void;
  isVisible: () => boolean;
  /** The collector this page reports into, under the view's name; absent: nothing is measured. */
  measure?: { view: string; measures: ViewMeasures };
}

export class PageChannel {
  private seq = 0;
  private last: { model: unknown } | undefined;
  /** A model arrived while the view was hidden: the page is sent the latest when it is shown. */
  private stale = false;
  private lastBuildMs: number | undefined;

  private readonly stopListening: (() => void) | undefined;

  constructor(private readonly deps: PageChannelDeps) {
    this.stopListening = deps.measure?.measures.onChange(() => this.syncMeasure());
  }

  /** Stops listening to the setting (the view is disposed). */
  dispose(): void {
    this.stopListening?.();
  }

  /** A new model for the page: remembered, numbered and posted (kept for later when the view is hidden).
   * `buildMs`: how long the model took to build, for the measures. */
  send(model: unknown, buildMs?: number): void {
    this.last = { model };
    this.lastBuildMs = buildMs;
    if (!this.deps.isVisible()) {
      this.stale = true;
      return;
    }
    this.full();
  }

  /** A `resync` from the page; true when the message was one (answered or ignored). */
  intercept(raw: Record<string, unknown>): boolean {
    if (raw["type"] === "renders") {
      const counts = raw["counts"];
      if (this.deps.measure && typeof counts === "object" && counts !== null) {
        const clean: Record<string, number> = {};
        for (const [k, v] of Object.entries(counts))
          if (typeof v === "number" && Number.isFinite(v) && v > 0) clean[k] = v;
        this.deps.measure.measures.renders(this.deps.measure.view, clean);
      }
      return true;
    }
    if (raw["type"] !== "resync") return false;
    if (this.deps.isVisible()) this.full();
    return true;
  }

  /** The page was discarded and comes back, or the view became visible: it gets the whole model again. */
  shown(): void {
    this.stale = false;
    this.syncMeasure();
    this.full();
  }

  /** Tells the page whether to count renders; call when the page starts (it also happens on `shown`). */
  syncMeasure(): void {
    const m = this.deps.measure;
    if (m) this.deps.post({ type: "measure", on: m.measures.on });
  }

  /** The page is gone for good (a new page will start): forget what was sent. */
  reset(): void {
    this.last = undefined;
    this.stale = false;
    this.seq = 0;
  }

  // --- internals ---

  /** The whole last model with a new number. Seam for T007: `patch` posts go through the same counter. */
  private full(): void {
    if (!this.last || !this.deps.isVisible()) return;
    this.stale = false;
    const message: PageModelMessage = { type: "model", seq: ++this.seq, model: this.last.model };
    const m = this.deps.measure;
    if (m?.measures.on) {
      m.measures.message(m.view, JSON.stringify(message).length, this.lastBuildMs);
      this.lastBuildMs = undefined; // a re-post of the same model is not a new build
    }
    this.deps.post(message);
  }
}
