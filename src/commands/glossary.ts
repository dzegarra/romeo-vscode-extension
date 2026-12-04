import * as vscode from "vscode";

// The Glossary's command (030): opens the one tab, or brings it forward.

export const OPEN_GLOSSARY = "romeo-azdo.glossary.open";

export function registerGlossaryCommand(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: { panel: { open(): void } },
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_GLOSSARY, () => deps.panel.open()),
  );
}
