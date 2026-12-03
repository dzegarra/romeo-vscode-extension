import * as vscode from "vscode";
import { SECTION } from "../vscode/settings";

// 024's commands of the break alert: Show What Broke the Base Branch and Hide Branch Status.

export const CI_COMMANDS = {
  showWhatBroke: "romeo-azdo.showWhatBrokeBaseBranch",
  hideBranchStatus: "romeo-azdo.hideBranchStatus",
} as const;

export const SHOW_BRANCH_STATUS_SETTING = `${SECTION}.ci.showBranchStatus`;

export interface CiCommandDeps {
  /** The first failed run (its tests when some failed); undefined when no watched branch is broken. */
  whatBroke: () => string | undefined;
  open: (url: string) => Thenable<unknown> | void;
  /** Called after the setting was written, so the host redraws at once. */
  hidden?: () => void;
}

/** FR-016: written at the Global target; the message names the setting so it can be turned back on. */
export async function hideBranchStatus(deps: Pick<CiCommandDeps, "hidden"> = {}): Promise<void> {
  await vscode.workspace
    .getConfiguration(SECTION)
    .update("ci.showBranchStatus", false, vscode.ConfigurationTarget.Global);
  deps.hidden?.();
  void vscode.window.showInformationMessage(
    `The branch status is hidden. Turn "${SHOW_BRANCH_STATUS_SETTING}" on in the settings to show it again.`,
  );
}

export async function showWhatBroke(
  deps: Pick<CiCommandDeps, "whatBroke" | "open">,
): Promise<void> {
  const url = deps.whatBroke();
  if (!url) {
    void vscode.window.showInformationMessage("No watched branch is broken.");
    return;
  }
  await deps.open(url);
}

export function registerCiCommands(context: vscode.ExtensionContext, deps: CiCommandDeps): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(CI_COMMANDS.showWhatBroke, () => showWhatBroke(deps)),
    vscode.commands.registerCommand(CI_COMMANDS.hideBranchStatus, () => hideBranchStatus(deps)),
  );
}
