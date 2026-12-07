import * as vscode from "vscode";

// The Release planner's command (032): opens the one tab, or brings it forward. The optional
// argument is a work item id to look for on the board (PLANNER-157 says why when it is not there).

export const OPEN_PLANNER = "romeo-azdo.planner.open";

/** The id the command was given: a positive whole number, else none. */
export function plannerCommandId(arg: unknown): number | undefined {
  return typeof arg === "number" && Number.isSafeInteger(arg) && arg > 0 ? arg : undefined;
}

export function registerPlannerCommand(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: { panel: { open(id?: number): void } },
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_PLANNER, (arg?: unknown) =>
      deps.panel.open(plannerCommandId(arg)),
    ),
  );
}

export const OPEN_CAPACITY_PLANNER = "romeo-azdo.capacityPlanner.open";

/** The Capacity planner's command (035): opens its own tab beside the Release planner, or brings it forward. */
export function registerCapacityPlannerCommand(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: { panel: { open(): void } },
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_CAPACITY_PLANNER, () => deps.panel.open()),
  );
}
