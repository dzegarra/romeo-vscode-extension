import * as vscode from "vscode";
import { ciPickEntries } from "../core/ci/ciPicker";
import type { CiRunGroup } from "../core/ci/ciTooltip";
import { SECTION } from "../vscode/settings";

// 024's commands of the break alert: Show What Broke the Base Branch and Hide Branch Status.

export const CI_COMMANDS = {
  showWhatBroke: "romeo-azdo.showWhatBrokeBaseBranch",
  hideBranchStatus: "romeo-azdo.hideBranchStatus",
  pickCiRun: "romeo-azdo.pickCiRun",
} as const;

export const SHOW_BRANCH_STATUS_SETTING = `${SECTION}.ci.showBranchStatus`;

export interface CiCommandDeps {
  /** The first failed run (its tests when some failed); undefined when no watched branch is broken. */
  whatBroke: () => string | undefined;
  open: (url: string) => Thenable<unknown> | void;
  /** The CI runs the status bar item lists (PRs, merges, runs by hand). */
  ciGroups?: () => CiRunGroup[];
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

/** The CI status bar item's click: the runs by PR, merge and branch; the picked one opens. */
export async function pickCiRun(
  deps: Pick<CiCommandDeps, "open"> & { groups: () => CiRunGroup[]; now?: () => Date },
): Promise<void> {
  const entries = ciPickEntries(deps.groups(), (deps.now ?? (() => new Date()))());
  if (!entries.some((e) => e.url)) {
    void vscode.window.showInformationMessage("No CI runs to show.");
    return;
  }
  const picked = await vscode.window.showQuickPick(
    entries.map(({ separator, url: _url, ...e }) => ({
      ...e,
      ...(separator ? { kind: vscode.QuickPickItemKind.Separator } : {}),
    })),
    {
      title: "CI runs",
      placeHolder: "Select a run to open it in Azure DevOps",
      matchOnDetail: true,
    },
  );
  const url = picked
    ? entries.find((e) => !e.separator && e.label === picked.label)?.url
    : undefined;
  if (url) await deps.open(url);
}

export function registerCiCommands(context: vscode.ExtensionContext, deps: CiCommandDeps): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(CI_COMMANDS.showWhatBroke, () => showWhatBroke(deps)),
    vscode.commands.registerCommand(CI_COMMANDS.hideBranchStatus, () => hideBranchStatus(deps)),
    vscode.commands.registerCommand(CI_COMMANDS.pickCiRun, () =>
      pickCiRun({ groups: deps.ciGroups ?? (() => []), open: deps.open }),
    ),
  );
}
