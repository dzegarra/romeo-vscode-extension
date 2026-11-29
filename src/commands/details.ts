import * as vscode from "vscode";
import { menuTargetId } from "../webview/contextMenu";

// The details panel's commands (012, T020). Any item may be opened, whoever it is assigned to.
// `romeo-azdo.details.openCard` and `romeo-azdo.details.pin` are hidden from the palette (package.json).

export const OPEN_DETAILS = "romeo-azdo.details.open";
export const OPEN_DETAILS_CARD = "romeo-azdo.details.openCard";
export const PIN_DETAILS = "romeo-azdo.details.pin";

/** An id from a command argument: a positive integer, or a string of digits only. */
export function idFromArg(arg: unknown): number | undefined {
  const id =
    typeof arg === "number"
      ? arg
      : typeof arg === "string" && /^\d+$/.test(arg.trim())
        ? Number(arg)
        : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export function registerDetailsCommands(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: { panels: { open(id: number): void; pin(): void } },
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_DETAILS, async (arg?: unknown) => {
      let id = idFromArg(arg);
      if (id === undefined) {
        const typed = await vscode.window.showInputBox({
          title: "Work item details",
          prompt: "The work item's id",
          placeHolder: "1234",
          validateInput: (v) =>
            /^\s*\d+\s*$/.test(v) && idFromArg(v) ? undefined : "Digits only.",
        });
        id = idFromArg(typed);
      }
      if (id !== undefined) deps.panels.open(id);
    }),
    vscode.commands.registerCommand(OPEN_DETAILS_CARD, (arg: unknown) => {
      const id = menuTargetId(arg);
      if (id !== undefined) deps.panels.open(id);
    }),
    vscode.commands.registerCommand(PIN_DETAILS, () => deps.panels.pin()),
  );
}
