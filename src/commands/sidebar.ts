import * as vscode from "vscode";
import type { SidebarStore } from "../store/sidebarStore";
import type { MyWorkView } from "../views/myWorkView";

// The sidebar's commands (010). `romeo-azdo.sidebar.revealWorkItem` (research R8): shows the view and
// asks the page to switch to Work, let the item through the filters, scroll to it and flash it.
// Called by other features (the status bar, links) with an id; hidden from the palette.

export const REVEAL_WORK_ITEM = "romeo-azdo.sidebar.revealWorkItem";

export function registerSidebarCommands(
  context: vscode.ExtensionContext,
  deps: { view: Pick<MyWorkView, "reveal">; sidebar: Pick<SidebarStore, "reveal"> },
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(REVEAL_WORK_ITEM, async (arg: unknown) => {
      const id = typeof arg === "number" ? arg : typeof arg === "string" ? Number(arg) : NaN;
      if (!Number.isInteger(id) || id <= 0) return;
      // The item passes the filters first, so the model the page gets draws it.
      deps.sidebar.reveal(id);
      await deps.view.reveal(id);
    }),
  );
}
