// The host side of one page's data (037 T002, FR-003, plan "Data"/"Messages"): it keeps the last model
// sent to the page and numbers every post, so the page can see a gap and ask for the whole model again.
// Whole models only for now; T007 adds `patch { seq, base, delta }` next to `send` (see the seam below).
// Shared by every view host, one channel per page. No vscode import.
// While `measures.on` it counts what it posts (T004, FR-001) and tells the page to count renders.

import { create, type Delta } from "jsondiffpatch";
import type { ViewMeasures } from "./viewMeasures";

/** The views that get patches instead of whole models (037 T007, FR-004), from the baseline in
 * tasks.md: the sidebar's model is 68 KB; Details, Planner and Timeline are under 20 KB. */
export const PATCH_VIEWS: readonly string[] = ["sidebar"];

/** A model over this many bytes is worth patching. */
export const PATCH_MIN_BYTES = 20_000;

/** Whether a view gets patches: its model is over 20 KB, or it updates more often than once per poll. */
export function wantsPatches(stats: { modelBytes: number; updatesPerPoll: number }): boolean {
  return stats.modelBytes > PATCH_MIN_BYTES || stats.updatesPerPoll > 1;
}

type Keyed = { id?: unknown; key?: unknown };
/** Rows match by `id` or `key`; anything else falls back to its index. */
const differ = create({
  objectHash: (item: object, index?: number) => {
    const o = item as Keyed;
    if (typeof o.id === "string" || typeof o.id === "number") return `id:${o.id}`;
    if (typeof o.key === "string" || typeof o.key === "number") return `key:${o.key}`;
    return `index:${index}`;
  },
});

/** Host to page: the changes since `base`, the `seq` of the model the page holds. */
export interface PagePatchMessage {
  type: "patch";
  seq: number;
  base: number;
  delta: unknown;
}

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
  post: (message: PageModelMessage | PagePatchMessage | PageMeasureMessage) => void;
  /** Post patches (see `PATCH_VIEWS`); absent: whole models only. */
  patches?: boolean;
  isVisible: () => boolean;
  /** The collector this page reports into, under the view's name; absent: nothing is measured. */
  measure?: { view: string; measures: ViewMeasures };
}

export class PageChannel {
  private seq = 0;
  private last: { model: unknown } | undefined;
  /** A model arrived while the view was hidden: the page is sent the latest when it is shown. */
  private stale = false;
  /** What the page holds, if it was sent by this channel: the base of the next patch. */
  private sent: { model: unknown; seq: number } | undefined;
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
    // A patch view keeps the JSON form (what the page receives), so diffs ignore `undefined`.
    this.last = { model: this.deps.patches ? JSON.parse(JSON.stringify(model)) : model };
    this.lastBuildMs = buildMs;
    if (!this.deps.isVisible()) {
      this.stale = true;
      return;
    }
    if (this.deps.patches && this.sent && !this.stale) this.patch();
    else this.full();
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
    this.sent = undefined;
    this.stale = false;
    this.seq = 0;
  }

  // --- internals ---

  /** The changes since what the page holds, when smaller than the model; else the whole model. */
  private patch(): void {
    if (!this.last || !this.sent) return this.full();
    const delta = differ.diff(this.sent.model, this.last.model) as Delta | undefined;
    if (delta === undefined) {
      this.lastBuildMs = undefined; // nothing changed: nothing to post
      return;
    }
    const message: PagePatchMessage = {
      type: "patch",
      seq: this.seq + 1,
      base: this.sent.seq,
      delta,
    };
    const size = JSON.stringify(message).length;
    if (size >= JSON.stringify(this.last.model).length) return this.full();
    this.seq++;
    this.sent = { model: this.last.model, seq: this.seq };
    this.measure(size);
    this.deps.post(message);
  }

  private measure(bytes: number): void {
    const m = this.deps.measure;
    if (!m?.measures.on) return;
    m.measures.message(m.view, bytes, this.lastBuildMs);
    this.lastBuildMs = undefined; // a re-post of the same model is not a new build
  }

  /** The whole last model with a new number. */
  private full(): void {
    if (!this.last || !this.deps.isVisible()) return;
    this.stale = false;
    const message: PageModelMessage = { type: "model", seq: ++this.seq, model: this.last.model };
    this.sent = { model: this.last.model, seq: this.seq };
    if (this.deps.measure?.measures.on) this.measure(JSON.stringify(message).length);
    this.deps.post(message);
  }
}
