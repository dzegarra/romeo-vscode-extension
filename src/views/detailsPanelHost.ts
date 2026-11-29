import * as vscode from "vscode";
import type { DetailsPanelsDeps, PanelLike } from "./detailsPanels";
import type { AvatarLinks } from "./avatarLinks";
import { shellHtml } from "./shell";

// The real panels of the details set (012): `WebviewPanel` in the active column, nothing kept
// while hidden (the page saves its scroll and folds with `vscode.setState`), the strict shell of
// `shell.ts` with the page bundle `details.js` / `details.css`. No serializer is registered.

export const DETAILS_VIEW_TYPE = "romeo-azdo.details";

export function createDetailsPanel(
  extensionUri: vscode.Uri,
  avatars?: AvatarLinks,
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
      (file) => panel.webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString(),
      "details",
    );
    if (!avatars) return panel;
    // Every panel has its own channel (016): the set never sees `avatarsWanted`.
    const link = avatars.create(
      (m) => void panel.webview.postMessage(m),
      () => panel.visible,
    );
    panel.onDidDispose(() => link.dispose());
    panel.onDidChangeViewState(() => {
      if (panel.visible) link.shown();
    });
    return {
      get title() {
        return panel.title;
      },
      set title(value: string) {
        panel.title = value;
      },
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

export const openExternal: DetailsPanelsDeps["openExternal"] = (url) => {
  void vscode.env.openExternal(vscode.Uri.parse(url));
};
