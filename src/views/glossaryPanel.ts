import { Emitter } from "../core/emitter";
import type { GlossaryModel } from "../core/glossary/model";
import { PageChannel } from "./pageChannel";
import type { ViewMeasures } from "./viewMeasures";
import {
  parseGlossaryMessage,
  type GlossaryHostMessage,
  type GlossaryMessage,
} from "../webview/glossaryProtocol";

// The Glossary's panel (030): ONE reused editor tab, opened by `romeo-azdo.glossary.open`, built
// like the timeline's (014). It does not import `vscode` (unit-tested in Node); the host file supplies
// the real `WebviewPanel`. The page asks for its data with `ready` each time it is created (a
// hidden page is destroyed). Messages are validated here; `copy` goes to the clipboard, then the
// page is told with `copied`; the rest is routed to `onMessage`.

export interface Disposable {
  dispose(): void;
}

type Event<T> = (listener: (value: T) => void) => Disposable;

/** The part of `vscode.WebviewPanel` the panel uses. */
export interface GlossaryPanelLike {
  readonly visible: boolean;
  readonly webview: {
    postMessage(message: GlossaryHostMessage): PromiseLike<boolean> | boolean;
    onDidReceiveMessage: Event<unknown>;
  };
  onDidChangeViewState: Event<unknown>;
  onDidDispose: Event<void>;
  reveal(): void;
  dispose(): void;
}

export interface GlossaryPanelDeps {
  createPanel: () => GlossaryPanelLike;
  /** The model the page draws now; undefined: signed out or no project. */
  model?: () => GlossaryModel | undefined;
  /** Signed in or not, and the project when there is one. */
  connection?: () => { signedIn: boolean; project?: string };
  clipboard?: { writeText(text: string): PromiseLike<void> | void };
  /** A validated page message other than `ready` and `copy`. */
  onMessage?: (message: Exclude<GlossaryMessage, { type: "ready" | "copy" }>) => void;
  /** The collector of "Developer: measure views" (037); absent: nothing is measured. */
  measures?: ViewMeasures;
}

export class GlossaryPanel implements Disposable {
  private panel: GlossaryPanelLike | undefined;
  private ready = false;
  /** The model's numbered path to the page (037); one per open panel. */
  private channel: PageChannel | undefined;
  private subscriptions: Disposable[] = [];
  private readonly visibleEmitter = new Emitter<boolean>();
  readonly onDidChangeVisible = this.visibleEmitter.event;

  constructor(private readonly deps: GlossaryPanelDeps) {}

  get visible(): boolean {
    return this.panel?.visible ?? false;
  }

  get isOpen(): boolean {
    return this.panel !== undefined;
  }

  /** Shows the panel: the one tab is created once, then brought forward (FR-001). */
  open(): void {
    if (this.panel) {
      this.panel.reveal();
      return;
    }
    const panel = this.deps.createPanel();
    this.panel = panel;
    this.ready = false;
    this.channel = new PageChannel({
      post: (m) => void panel.webview.postMessage(m),
      isVisible: () => this.ready && panel.visible,
      ...(this.deps.measures
        ? { measure: { view: "glossary", measures: this.deps.measures } }
        : {}),
    });
    this.subscriptions = [
      panel.webview.onDidReceiveMessage((raw) => void this.receive(raw)),
      panel.onDidChangeViewState(() => {
        if (!panel.visible) this.ready = false;
        this.visibleEmitter.fire(panel.visible);
      }),
      panel.onDidDispose(() => this.closed()),
    ];
    this.visibleEmitter.fire(panel.visible);
  }

  /** Posts the connection and the model (a section arrived, the project changed, a refresh). */
  update(): void {
    const c = this.deps.connection?.() ?? { signedIn: false };
    this.post({
      type: "connection",
      signedIn: c.signedIn,
      ...(c.project ? { project: c.project } : {}),
    });
    const buildStart = performance.now();
    const model = this.deps.model?.();
    if (model) this.channel?.send(model, performance.now() - buildStart);
  }

  dispose(): void {
    const panel = this.panel;
    this.closed();
    panel?.dispose();
    this.visibleEmitter.dispose();
  }

  private post(message: GlossaryHostMessage): void {
    if (!this.panel || !this.ready || !this.panel.visible) return;
    void this.panel.webview.postMessage(message);
  }

  private async receive(raw: unknown): Promise<void> {
    // `resync` and `renders` belong to the page channel.
    if (
      typeof raw === "object" &&
      raw !== null &&
      this.channel?.intercept(raw as Record<string, unknown>)
    )
      return;
    const m = parseGlossaryMessage(raw);
    if (!m) return;
    if (m.type === "ready") {
      this.ready = true;
      this.channel?.syncMeasure();
      this.update();
      return;
    }
    if (m.type === "copy") {
      await this.deps.clipboard?.writeText(m.text);
      this.post({ type: "copied", text: m.text });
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
    for (const s of this.subscriptions) s.dispose();
    this.subscriptions = [];
    this.visibleEmitter.fire(false);
  }
}
