import * as vscode from "vscode";
import type { MenuFlagsMap } from "../core/menu/viewFlags";
import {
  isPageMessage,
  type HostMessage,
  type MissingSource,
  type PageMessage,
  type SidebarViewModel,
} from "../webview/protocol";
import type { AvatarLink, AvatarLinks } from "./avatarLinks";
import { shellHtml } from "./shell";

// The sidebar webview host (004 T013; 010 T012: it posts the sidebar's view model): the HTML shell with the strict CSP of docs/architecture.md,
// the latest view model posted on every change, and the page's messages validated before use.
// It draws nothing itself.

export const MY_WORK_VIEW = "romeo-azdo.myWork";

export class MyWorkView implements vscode.WebviewViewProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  private model: SidebarViewModel | undefined;
  /** What the host knows of each target (017 `menuFlags`), posted after the model. */
  private menuFlags: MenuFlagsMap | undefined;
  /** A reveal asked for before the page was ready: posted after the next state. */
  private pendingReveal: number | undefined;
  /** The project name shown as the view's title; undefined while the connection is not ready. */
  private project: string | undefined;
  /** The page posted `ready`: messages posted before that may be lost. */
  private pageReady = false;
  private readonly subscriptions: vscode.Disposable[] = [];
  private link: AvatarLink | undefined;
  private readonly visibility = new vscode.EventEmitter<boolean>();
  /** Fires when the view is shown or hidden (010 FR-011: facts are read only while shown). */
  readonly onDidChangeVisible = this.visibility.event;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly onMessage: (message: PageMessage) => void,
    /** The page's avatar channel (016): without it, initials only. */
    private readonly avatars?: AvatarLinks,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.pageReady = false;
    this.applyTitle();
    this.link?.dispose();
    const link = this.avatars?.create(
      (m) => void view.webview.postMessage(m),
      () => view.visible,
    );
    this.link = link;
    const root = vscode.Uri.joinPath(this.extensionUri, "dist", "webview");
    view.webview.options = { enableScripts: true, localResourceRoots: [root] };
    view.webview.html = shell(view.webview, root);
    this.subscriptions.push(
      view.webview.onDidReceiveMessage((m: unknown) => {
        // The photos first: `avatarsWanted` never reaches the handling below.
        if (link?.intercept(m)) return;
        if (!isPageMessage(m)) return;
        if (m.type === "ready") {
          this.pageReady = true;
          this.flush();
        } else if (m.type === "openDetails") {
          // 012 FR-001: the details panel (the command opens or reveals it).
          void vscode.commands.executeCommand("romeo-azdo.details.open", m.id);
        } else this.onMessage(m);
      }),
      view.onDidChangeVisibility(() => {
        if (view.visible) {
          this.flush();
          link?.shown();
        }
        this.visibility.fire(view.visible);
      }),
      view.onDidDispose(() => {
        link?.dispose();
        if (this.link === link) this.link = undefined;
        this.view = undefined;
        this.pageReady = false;
        this.visibility.fire(false);
      }),
    );
    this.visibility.fire(view.visible);
  }

  /** The view's title: the project name when the connection is ready, else the view's name. */
  setProject(project: string | undefined): void {
    this.project = project;
    this.applyTitle();
  }

  private applyTitle(): void {
    if (this.view) this.view.title = this.project ?? "My sprint work";
  }

  /** Posts the view model now, or when the page is ready. */
  update(model: SidebarViewModel): void {
    this.model = model;
    this.flush();
  }

  /** The flags of the targets the sidebar draws (017): posted now, or when the page is ready. */
  setMenuFlags(flags: MenuFlagsMap): void {
    // The same flags again post nothing: the page would draw for no reason.
    if (this.menuFlags && JSON.stringify(this.menuFlags) === JSON.stringify(flags)) return;
    this.menuFlags = flags;
    this.postMenuFlags();
  }

  private postMenuFlags(): void {
    if (this.view && this.pageReady && this.menuFlags)
      void this.view.webview.postMessage({ type: "menuFlags", flags: this.menuFlags });
  }

  /**
   * The read of a Retry ended (019 FR-009): the page stops showing "Retrying…". Posted after the
   * state of that read (the sidebar store fires synchronously), so the line has changed first. A hidden
   * view is not retained (no `retainContextWhenHidden`): its page starts again when shown, with no
   * busy state, so a message it cannot receive is not needed.
   */
  retryEnded(source: MissingSource): void {
    if (this.view && this.pageReady && this.view.visible)
      void this.view.webview.postMessage({ type: "retryEnded", source });
  }

  /** The busy, done, refused or failed of a Restart merge or Retarget (020 US2): the card shows it. */
  prWrite(event: Omit<Extract<HostMessage, { type: "prWrite" }>, "type">): void {
    if (this.view && this.pageReady && this.view.visible)
      void this.view.webview.postMessage({ type: "prWrite", ...event });
  }

  /** Shows the view and asks the page to reveal a work item (010 research R8). */
  async reveal(id: number): Promise<void> {
    this.pendingReveal = id;
    if (this.view) this.view.show(true);
    else await vscode.commands.executeCommand(`${MY_WORK_VIEW}.focus`);
    this.flush();
  }

  get visible(): boolean {
    return this.view?.visible ?? false;
  }

  private flush(): void {
    if (!this.view || !this.model) return;
    void this.view.webview.postMessage({ type: "state", model: this.model });
    this.postMenuFlags();
    if (this.pendingReveal !== undefined && this.pageReady && this.view.visible) {
      void this.view.webview.postMessage({
        type: "reveal",
        id: this.pendingReveal,
      });
      this.pendingReveal = undefined;
    }
  }

  dispose(): void {
    this.link?.dispose();
    this.visibility.dispose();
    for (const s of this.subscriptions) s.dispose();
  }
}

function shell(webview: vscode.Webview, root: vscode.Uri): string {
  return shellHtml(webview.cspSource, (file) =>
    webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
  );
}
