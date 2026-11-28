import * as vscode from "vscode";
import {
  isPageMessage,
  type PageMessage,
  type SidebarViewModel,
} from "../webview/protocol";
import { shellHtml } from "./shell";

// The sidebar webview host (004 T013; 010 T012: it posts the sidebar's view model): the HTML shell with the strict CSP of docs/architecture.md,
// the latest view model posted on every change, and the page's messages validated before use.
// It draws nothing itself.

export const MY_WORK_VIEW = "ado.myWork";

export class MyWorkView
  implements vscode.WebviewViewProvider, vscode.Disposable
{
  private view: vscode.WebviewView | undefined;
  private model: SidebarViewModel | undefined;
  /** A reveal asked for before the page was ready: posted after the next state. */
  private pendingReveal: number | undefined;
  /** The project name shown as the view's title; undefined while the connection is not ready. */
  private project: string | undefined;
  /** The page posted `ready`: messages posted before that may be lost. */
  private pageReady = false;
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly visibility = new vscode.EventEmitter<boolean>();
  /** Fires when the view is shown or hidden (010 FR-011: facts are read only while shown). */
  readonly onDidChangeVisible = this.visibility.event;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly onMessage: (message: PageMessage) => void,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.pageReady = false;
    this.applyTitle();
    const root = vscode.Uri.joinPath(this.extensionUri, "dist", "webview");
    view.webview.options = { enableScripts: true, localResourceRoots: [root] };
    view.webview.html = shell(view.webview, root);
    this.subscriptions.push(
      view.webview.onDidReceiveMessage((m: unknown) => {
        if (!isPageMessage(m)) return;
        if (m.type === "ready") {
          this.pageReady = true;
          this.flush();
        } else if (m.type === "openDetails") {
          // 012 FR-001: the details panel (the command opens or reveals it).
          void vscode.commands.executeCommand("ado.details.open", m.id);
        } else this.onMessage(m);
      }),
      view.onDidChangeVisibility(() => {
        if (view.visible) this.flush();
        this.visibility.fire(view.visible);
      }),
      view.onDidDispose(() => {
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
    if (
      this.pendingReveal !== undefined &&
      this.pageReady &&
      this.view.visible
    ) {
      void this.view.webview.postMessage({
        type: "reveal",
        id: this.pendingReveal,
      });
      this.pendingReveal = undefined;
    }
  }

  dispose(): void {
    this.visibility.dispose();
    for (const s of this.subscriptions) s.dispose();
  }
}

function shell(webview: vscode.Webview, root: vscode.Uri): string {
  return shellHtml(webview.cspSource, (file) =>
    webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
  );
}
