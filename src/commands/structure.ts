import * as vscode from "vscode";

// The project-structure command (049): opens the one tab, or brings it forward.

export const OPEN_STRUCTURE = "romeo-azdo.structure.open";

export function registerStructureCommand(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: { panel: { open(): void } },
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_STRUCTURE, () => deps.panel.open()),
  );
}
