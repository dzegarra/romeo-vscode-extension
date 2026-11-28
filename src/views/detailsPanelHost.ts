import * as vscode from "vscode";
import type { DetailsPanelsDeps, PanelLike } from "./detailsPanels";
import { shellHtml } from "./shell";

// The real panels of the details set (012): `WebviewPanel` in the active column, nothing kept
// while hidden (the page saves its scroll and folds with `vscode.setState`), the strict shell of
// `shell.ts` with the page bundle `details.js` / `details.css`. No serializer is registered.

export const DETAILS_VIEW_TYPE = "ado.details";

export function createDetailsPanel(
  extensionUri: vscode.Uri,
): (title: string) => PanelLike {
  const root = vscode.Uri.joinPath(extensionUri, "dist", "webview");
  return (title) => {
    const panel = vscode.window.createWebviewPanel(
      DETAILS_VIEW_TYPE,
      title,
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: false,
        localResourceRoots: [root],
      },
    );
    panel.webview.html = shellHtml(
      panel.webview.cspSource,
      (file) =>
        panel.webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
      "details",
    );
    return panel;
  };
}

export const openExternal: DetailsPanelsDeps["openExternal"] = (url) => {
  void vscode.env.openExternal(vscode.Uri.parse(url));
};
