import * as vscode from "vscode";
import type { TimelinePanelLike } from "./timelinePanel";
import type { AvatarLinks } from "./avatarLinks";
import { shellHtml } from "./shell";

// The real panel of the Sprint timeline (014): a `WebviewPanel` in the active column, nothing kept
// while hidden (the page saves its scroll, zoom and folds with `vscode.setState`), the strict
// shell of `shell.ts` with the page bundle `timeline.js` / `timeline.css`. No serializer is registered.

export const TIMELINE_VIEW_TYPE = "romeo-azdo.timeline";

export function createTimelinePanel(
  extensionUri: vscode.Uri,
  avatars?: AvatarLinks,
): (labelWidth: number) => TimelinePanelLike {
  const root = vscode.Uri.joinPath(extensionUri, "dist", "webview");
  return (labelWidth) => {
    const panel = vscode.window.createWebviewPanel(
      TIMELINE_VIEW_TYPE,
      "Sprint timeline",
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: false,
        localResourceRoots: [root],
      },
    );
    const icon = (theme: string) =>
      vscode.Uri.joinPath(extensionUri, "media", "icons", `sprint-timeline-${theme}.svg`);
    panel.iconPath = { light: icon("light"), dark: icon("dark") };
    panel.webview.html = shellHtml(
      panel.webview.cspSource,
      (file) => panel.webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
      "timeline",
      { "label-width": String(labelWidth) },
    );
    if (!avatars) return panel;
    const link = avatars.create(
      (m) => void panel.webview.postMessage(m),
      () => panel.visible,
    );
    panel.onDidDispose(() => link.dispose());
    panel.onDidChangeViewState(() => {
      if (panel.visible) link.shown();
    });
    return {
      get visible() {
        return panel.visible;
      },
      webview: {
        postMessage: (m) => panel.webview.postMessage(m),
        onDidReceiveMessage: (listener) =>
          panel.webview.onDidReceiveMessage((raw: unknown) => {
            if (!link.intercept(raw)) listener(raw);
          }),
      },
      onDidChangeViewState: (l) => panel.onDidChangeViewState(l),
      onDidDispose: (l) => panel.onDidDispose(() => l()),
      reveal: () => panel.reveal(),
      dispose: () => panel.dispose(),
    };
  };
}
