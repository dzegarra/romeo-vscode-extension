import { Emitter } from "../core/emitter";
import type { StructureModel } from "../core/structure/model";
import { PageChannel } from "./pageChannel";
import type { ViewMeasures } from "./viewMeasures";
import {
  parseStructureMessage,
  type StructureHostMessage,
  type StructureLinkTarget,
  type StructureMessage,
} from "../webview/structureProtocol";

// The project-structure panel (049): ONE reused editor tab, opened by `romeo-azdo.structure.open`,
// a copy of the Glossary's (030). It does not import `vscode` (unit-tested in Node); the host file supplies
// the real `WebviewPanel`. The page asks for its data with `ready` each time it is created (a
// hidden page is destroyed). Messages are validated here; `refresh` goes to `onMessage`, `openLink` to `openExternal` through `linkUrl`.

export interface Disposable {
  dispose(): void;
}

type Event<T> = (listener: (value: T) => void) => Disposable;

/** The part of `vscode.WebviewPanel` the panel uses. */
export interface StructurePanelLike {
  readonly visible: boolean;
  readonly webview: {
    postMessage(message: StructureHostMessage): PromiseLike<boolean> | boolean;
    onDidReceiveMessage: Event<unknown>;
  };
  onDidChangeViewState: Event<unknown>;
  onDidDispose: Event<void>;
  reveal(): void;
  dispose(): void;
}

export interface StructurePanelDeps {
  createPanel: () => StructurePanelLike;
  /** The model the page draws now; undefined: signed out or no project. */
  model?: () => StructureModel | undefined;
  /** Signed in or not, and the project when there is one. */
  connection?: () => { signedIn: boolean; project?: string };
  /** The setting `romeo-azdo.structure.teamColours`; absent: on. */
  teamColours?: () => boolean;
  /** A validated page message other than `ready`. */
  onMessage?: (message: Exclude<StructureMessage, { type: "ready" }>) => void;
  /** Opens a web address in the browser (the host: `vscode.env.openExternal`). */
  openExternal?: (url: string) => void;
  /** The web address of an `openLink` target, or undefined (signed out, no team id). */
  linkUrl?: (target: StructureLinkTarget, teamId?: string) => string | undefined;
  /** The collector of "Developer: measure views" (037); absent: nothing is measured. */
  measures?: ViewMeasures;
}

export class StructurePanel implements Disposable {
  private panel: StructurePanelLike | undefined;
  private ready = false;
  /** The model's numbered path to the page (037); one per open panel. */
  private channel: PageChannel | undefined;
  private subscriptions: Disposable[] = [];
  private readonly visibleEmitter = new Emitter<boolean>();
  readonly onDidChangeVisible = this.visibleEmitter.event;

  constructor(private readonly deps: StructurePanelDeps) {}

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
        ? { measure: { view: "structure", measures: this.deps.measures } }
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

  /** Posts the connection and the model (data arrived, the project changed, a refresh). */
  update(): void {
    const c = this.deps.connection?.() ?? { signedIn: false };
    this.post({
      type: "connection",
      signedIn: c.signedIn,
      ...(c.project ? { project: c.project } : {}),
    });
    this.post({ type: "settings", teamColours: this.deps.teamColours?.() ?? true });
    const buildStart = performance.now();
    const model = this.deps.model?.();
    if (model) this.channel?.send(model, performance.now() - buildStart);
  }

  /** Tells the page a refresh is running (or done). */
  setRefreshing(on: boolean): void {
    this.post({ type: "refreshing", on });
  }

  dispose(): void {
    const panel = this.panel;
    this.closed();
    panel?.dispose();
    this.visibleEmitter.dispose();
  }

  private post(message: StructureHostMessage): void {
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
    const m = parseStructureMessage(raw);
    if (!m) return;
    if (m.type === "ready") {
      this.ready = true;
      this.channel?.syncMeasure();
      this.update();
      return;
    }
    if (m.type === "openLink") {
      const url = this.deps.linkUrl?.(m.target, m.teamId);
      if (url) this.deps.openExternal?.(url);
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
