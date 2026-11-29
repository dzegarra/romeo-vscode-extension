import * as vscode from "vscode";

// The Sprint timeline's command (014): opens the one tab, or brings it forward. The sidebar's
// title bar has a button for it (package.json, `view/title`).

export const OPEN_TIMELINE = "romeo-azdo.timeline.open";

export function registerTimelineCommand(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: { panel: { open(): void } },
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_TIMELINE, () => deps.panel.open()),
  );
}
