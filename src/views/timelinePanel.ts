import type { BranchLaneView } from "../core/branches/branchLane";
import { Emitter } from "../core/emitter";
import type { MenuFlagsMap } from "../core/menu/viewFlags";
import { sanitizeLabelWidth } from "../core/timeline/labelWidth";
import { DEFAULT_VIEW, NO_TEAM, type TimelineModel } from "../core/timeline/types";
import { PageChannel } from "./pageChannel";
import type { ViewMeasures } from "./viewMeasures";
import {
  parseTimelineMessage,
  type TimelineHostMessage,
  type TimelineMessage,
} from "../webview/timelineProtocol";

// The Sprint timeline's panel (014): ONE reused editor tab, opened by `romeo-azdo.timeline.open`. It does
// not import `vscode` (it is unit-tested in Node); `timelinePanelHost.ts` supplies the real
// `WebviewPanel`. The page keeps its own scroll, zoom and folds with `vscode.setState`, and asks
// for the model with `ready` each time it is created (a hidden page is destroyed). The host keeps
// only the last model it was given. Messages are validated here, then routed to `onMessage`.

export interface Disposable {
  dispose(): void;
}

type Event<T> = (listener: (value: T) => void) => Disposable;

/** The part of `vscode.WebviewPanel` the panel uses. */
export interface TimelinePanelLike {
  readonly visible: boolean;
  readonly webview: {
    postMessage(message: TimelineHostMessage): PromiseLike<boolean> | boolean;
    onDidReceiveMessage: Event<unknown>;
  };
  onDidChangeViewState: Event<unknown>;
  onDidDispose: Event<void>;
  reveal(): void;
  dispose(): void;
}

export interface TimelinePanelDeps {
  /** Makes the tab; `labelWidth` is the stored width of the label column, for the page's first render. */
  createPanel: (labelWidth: number) => TimelinePanelLike;
  /** The one width per user of the label column (global state). */
  labelWidth?: { get(): unknown; set(width: number): void };
  /** What the page draws now; until the view model is wired, a loading model. */
  model?: () => TimelineModel;
  /** What the host knows of each target the page draws (017); posted after the model. */
  menuFlags?: (model: TimelineModel) => MenuFlagsMap;
  /** The lanes of the watched branches for the axis the page draws (024 US3). */
  branchLanes?: (model: TimelineModel) => BranchLaneView[];
  /** A validated page message other than `ready`. */
  onMessage?: (message: Exclude<TimelineMessage, { type: "ready" | "setLabelWidth" }>) => void;
  /** The collector of "Developer: measure views" (037); absent: nothing is measured. */
  measures?: ViewMeasures;
}

export const LOADING_MODEL: TimelineModel = {
  iterations: [],
  sections: [],
  footer: { loading: "", asleep: [] },
  state: "loading",
  view: DEFAULT_VIEW,
  ...NO_TEAM,
};

export class TimelinePanel implements Disposable {
  private panel: TimelinePanelLike | undefined;
  private ready = false;
  /** The model's numbered path to the page (037); one per open panel. */
  private channel: PageChannel | undefined;
  /** An item to bring into view as soon as the page is ready (017: Open in Sprint timeline). */
  private pendingReveal: number | undefined;
  private subscriptions: Disposable[] = [];
  private readonly visibleEmitter = new Emitter<boolean>();
  /** Fires when the panel shows or hides (or closes: false); the store reads only while shown. */
  readonly onDidChangeVisible = this.visibleEmitter.event;

  constructor(private readonly deps: TimelinePanelDeps) {}

  get visible(): boolean {
    return this.panel?.visible ?? false;
  }

  get isOpen(): boolean {
    return this.panel !== undefined;
  }

  /** Shows the panel: the one tab is created once, then brought forward. */
  open(): void {
    if (this.panel) {
      this.panel.reveal();
      return;
    }
    const panel = this.deps.createPanel(sanitizeLabelWidth(this.deps.labelWidth?.get()));
    this.panel = panel;
    this.ready = false;
    this.channel = new PageChannel({
      post: (m) => void panel.webview.postMessage(m),
      isVisible: () => this.ready && panel.visible,
      ...(this.deps.measures
        ? { measure: { view: "timeline", measures: this.deps.measures } }
        : {}),
    });
    this.subscriptions = [
      panel.webview.onDidReceiveMessage((raw) => this.receive(raw)),
      panel.onDidChangeViewState(() => {
        // A hidden page is destroyed (no retained context): its `ready` comes again when shown.
        if (!panel.visible) this.ready = false;
        this.visibleEmitter.fire(panel.visible);
      }),
      panel.onDidDispose(() => this.closed()),
    ];
    this.visibleEmitter.fire(panel.visible);
  }

  /** Opens the tab (or brings it forward) and has the page scroll to the item's row and flash it. */
  reveal(id: number): void {
    this.open();
    if (this.ready && this.panel?.visible) this.post({ type: "reveal", id });
    else this.pendingReveal = id;
  }

  /** Posts the current model (e.g. after an iteration change or a refresh). */
  update(): void {
    const buildStart = performance.now();
    const model = this.deps.model?.() ?? LOADING_MODEL;
    this.channel?.send(model, performance.now() - buildStart);
    const flags = this.deps.menuFlags?.(model);
    if (flags) this.post({ type: "menuFlags", flags });
    this.updateLanes(model);
  }

  /** Posts the lanes of the watched branches (a read arrived, or the model changed). */
  updateLanes(model: TimelineModel = this.deps.model?.() ?? LOADING_MODEL): void {
    const lanes = this.deps.branchLanes?.(model);
    if (lanes) this.post({ type: "branchLanes", lanes });
  }

  /** Posts what More filters… offers (062). */
  fields(message: Extract<TimelineHostMessage, { type: "filterFields" }>): void {
    this.post(message);
  }

  /** Posts changed rows (a history arrived). */
  patch(rows: Extract<TimelineHostMessage, { type: "rowsPatch" }>["rows"]): void {
    this.post({ type: "rowsPatch", rows });
  }

  dispose(): void {
    const panel = this.panel;
    this.closed();
    panel?.dispose();
    this.visibleEmitter.dispose();
  }

  private post(message: TimelineHostMessage): void {
    if (!this.panel || !this.ready || !this.panel.visible) return;
    void this.panel.webview.postMessage(message);
  }

  private receive(raw: unknown): void {
    // `resync` and `renders` belong to the page channel.
    if (
      typeof raw === "object" &&
      raw !== null &&
      this.channel?.intercept(raw as Record<string, unknown>)
    )
      return;
    const m = parseTimelineMessage(raw);
    if (!m) return;
    if (m.type === "ready") {
      this.ready = true;
      this.channel?.syncMeasure();
      this.update();
      if (this.pendingReveal !== undefined) {
        this.post({ type: "reveal", id: this.pendingReveal });
        this.pendingReveal = undefined;
      }
      return;
    }
    if (m.type === "setLabelWidth") {
      this.deps.labelWidth?.set(m.width);
      return;
    }
    this.deps.onMessage?.(m);
  }

  private closed(): void {
    if (!this.panel) return;
    this.panel = undefined;
    this.ready = false;
    this.channel?.dispose();
    this.channel = undefined;
    this.pendingReveal = undefined;
    for (const s of this.subscriptions) s.dispose();
    this.subscriptions = [];
    this.visibleEmitter.fire(false);
  }
}
