import * as vscode from "vscode";
import type { GlossaryPanelLike } from "./glossaryPanel";
import { shellHtml } from "./shell";

// The real panel of the Glossary (030): a `WebviewPanel` in the active column, nothing kept while
// hidden, the strict shell of `shell.ts` with the page bundle `glossary.js` / `glossary.css`.

export const GLOSSARY_VIEW_TYPE = "romeo-azdo.glossary";

export function createGlossaryPanel(extensionUri: vscode.Uri): () => GlossaryPanelLike {
  const root = vscode.Uri.joinPath(extensionUri, "dist", "webview");
  return () => {
    const panel = vscode.window.createWebviewPanel(
      GLOSSARY_VIEW_TYPE,
      "Glossary",
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: false, localResourceRoots: [root] },
    );
    panel.webview.html = shellHtml(
      panel.webview.cspSource,
      (file) => panel.webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
      "glossary",
    );
    return panel;
  };
}
