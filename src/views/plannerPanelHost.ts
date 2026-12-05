import * as vscode from "vscode";
import type { PlannerPanelLike } from "./plannerPanel";
import { shellHtml } from "./shell";

// The real panel of the Release planner (032): a `WebviewPanel` in the active column, nothing kept
// while hidden, the strict shell of `shell.ts` with the page bundle `planner.js` / `planner.css`.
// No serializer is registered.

export const PLANNER_VIEW_TYPE = "romeo-azdo.planner";

export function createPlannerPanel(extensionUri: vscode.Uri): () => PlannerPanelLike {
  const root = vscode.Uri.joinPath(extensionUri, "dist", "webview");
  return () => {
    const panel = vscode.window.createWebviewPanel(
      PLANNER_VIEW_TYPE,
      "Release planner",
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: false, localResourceRoots: [root] },
    );
    const icon = (theme: string) =>
      vscode.Uri.joinPath(extensionUri, "media", "icons", `release-planner-${theme}.svg`);
    panel.iconPath = { light: icon("light"), dark: icon("dark") };
    panel.webview.html = shellHtml(
      panel.webview.cspSource,
      (file) => panel.webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
      "planner",
    );
    return panel;
  };
}
