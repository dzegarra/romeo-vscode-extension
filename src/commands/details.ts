import * as vscode from "vscode";

// The details panel's commands (012, T020). Any item may be opened, whoever it is assigned to.
// `romeo-azdo.details.pin` is hidden from the palette (package.json). The menu's "Open in Details panel"
// (`romeo-azdo.details.openCard`) is registered with the other menu commands (commands/menu.ts).

export const OPEN_DETAILS = "romeo-azdo.details.open";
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
    vscode.commands.registerCommand(PIN_DETAILS, () => deps.panels.pin()),
  );
}
