import * as vscode from "vscode";
import { isPageMessage, type MyWorkViewModel, type PageMessage } from "../webview/protocol";

// The sidebar webview host (004 T013): the HTML shell with the strict CSP of docs/architecture.md,
// the latest view model posted on every change, and the page's messages validated before use.
// It draws nothing itself.

export const MY_WORK_VIEW = "ado.myWork";

export class MyWorkView implements vscode.WebviewViewProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  private model: MyWorkViewModel | undefined;
  private readonly subscriptions: vscode.Disposable[] = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly onMessage: (message: PageMessage) => void,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    const root = vscode.Uri.joinPath(this.extensionUri, "dist", "webview");
    view.webview.options = { enableScripts: true, localResourceRoots: [root] };
    view.webview.html = shell(view.webview, root);
    this.subscriptions.push(
      view.webview.onDidReceiveMessage((m: unknown) => {
        if (!isPageMessage(m)) return;
        if (m.type === "ready") this.flush();
        else this.onMessage(m);
      }),
      view.onDidChangeVisibility(() => {
        if (view.visible) this.flush();
      }),
      view.onDidDispose(() => {
        this.view = undefined;
      }),
    );
  }

  /** Posts the view model now, or when the page is ready. */
  update(model: MyWorkViewModel): void {
    this.model = model;
    this.flush();
  }

  get visible(): boolean {
    return this.view?.visible ?? false;
  }

  private flush(): void {
    if (this.view && this.model)
      void this.view.webview.postMessage({ type: "state", model: this.model });
  }

  dispose(): void {
    for (const s of this.subscriptions) s.dispose();
  }
}

function shell(webview: vscode.Webview, root: vscode.Uri): string {
  const src = (file: string) => webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString();
  const csp = [
    "default-src 'none'",
    `script-src ${webview.cspSource}`,
    `style-src ${webview.cspSource}`,
    `font-src ${webview.cspSource}`,
    `img-src ${webview.cspSource} data:`,
  ].join("; ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${src("myWork.css")}">
</head>
<body>
<div id="root"></div>
<script src="${src("myWork.js")}"></script>
</body>
</html>`;
}
