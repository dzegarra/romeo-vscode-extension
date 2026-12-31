import * as vscode from "vscode";
import {
  MOVE_TO_RELEASE_COMMAND,
  parseReleaseTarget,
  SPLIT_TO_RELEASE_COMMAND,
} from "../core/planner/releaseMenu";
import type { ReleaseMode } from "../store/releaseMover";

// Move to another release (Feature or Epic card) and Split into another release (Feature card) in the Release
// planner (041/FR-001): opens the dialog of that card alone. Only while the plan is unlocked; the store checks the item against the plan again.

export interface PlannerReleaseDeps {
  /** The Release planner is unlocked: the call counts as a use of its lock. False: locked or closed. */
  use(): boolean;
  open(id: number, mode: ReleaseMode): Promise<void>;
}

export function plannerReleaseCommand(
  deps: PlannerReleaseDeps,
  mode: ReleaseMode,
): (argument?: unknown) => Promise<void> {
  return async (argument) => {
    const card = parseReleaseTarget(argument);
    if (!card || (mode === "split" && card.level !== "card") || !deps.use()) return;
    await deps.open(card.id, mode);
  };
}

export function registerPlannerReleaseCommands(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: PlannerReleaseDeps,
): void {
  for (const [id, mode] of [
    [MOVE_TO_RELEASE_COMMAND, "move"],
    [SPLIT_TO_RELEASE_COMMAND, "split"],
  ] as const) {
    const run = plannerReleaseCommand(deps, mode);
    context.subscriptions.push(
      vscode.commands.registerCommand(id, (arg?: unknown) =>
        run(arg).catch(
          (e: unknown) =>
            void vscode.window.showErrorMessage(e instanceof Error ? e.message : String(e)),
        ),
      ),
    );
  }
}
