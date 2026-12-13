import * as vscode from "vscode";
import type { StructurePanelLike } from "./structurePanel";
import { shellHtml } from "./shell";

// The real panel of the project structure (049): a `WebviewPanel` in the active column, nothing kept
// while hidden, the strict shell of `shell.ts` with the page bundle `structure.js` / `structure.css`.

export const STRUCTURE_VIEW_TYPE = "romeo-azdo.structure";

export function createStructurePanel(extensionUri: vscode.Uri): () => StructurePanelLike {
  const root = vscode.Uri.joinPath(extensionUri, "dist", "webview");
  return () => {
    const panel = vscode.window.createWebviewPanel(
      STRUCTURE_VIEW_TYPE,
      "Teams, areas and iterations",
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: false, localResourceRoots: [root] },
    );
    panel.webview.html = shellHtml(
      panel.webview.cspSource,
      (file) => panel.webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
      "structure",
    );
    return panel;
  };
}

/** Opens a web address in the browser. */
export const openStructureLink = (url: string): void => {
  void vscode.env.openExternal(vscode.Uri.parse(url));
};
