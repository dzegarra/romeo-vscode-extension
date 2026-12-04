import * as vscode from "vscode";
import {
  alertFixes,
  fixWrites,
  type AlertFix,
  type AlertFixChoice,
} from "../core/rules/alertFixes";
import type { Alert } from "../core/rules/alerts";
import { menuContext, parseMenuTarget } from "../core/menu/target";

// 025 US3: "Fix a broken team rule…" of a work item's right-click menu. A quick pick of the fixes
// of the item's alerts (nothing for a rule without a fix); each reuses 017's flow. A link says
// what it writes and asks first (constitution III); change state and add task are the menu's own
// flows, which ask by themselves (the state pick, the title).

export const FIX_TEAM_RULE = "romeo-azdo.fixTeamRule";

export interface RulesCommandDeps {
  /** The alerts of the item as the last render found them, with their fix. */
  alertsOf: (id: number) => readonly Alert[];
  /** The name of the item's type, for the menu's own flows. */
  typeOf: (id: number) => string;
  /** The menu's Link branch flow, on the item, for a branch of one of its tasks. */
  linkBranch: (itemId: number, taskId: number | undefined, branch: string) => Promise<void>;
  linkPullRequest: (itemId: number, prId: number) => Promise<void>;
  openItem: (id: number) => void;
  /** 029: a fill entry applies to that field of the item (the alert's "Fill <field>" fix). */
  canFill?: (id: number, field: string) => boolean;
  /** 029: opens the fill box for that field (`openFillBox`). */
  fill?: (id: number, field: string) => Promise<void>;
  /** 029 US3: confirms, then clears that field (`clearFix`). */
  clear?: (id: number, field: string) => Promise<void>;
}

const DESCRIPTION: Record<AlertFix["kind"], string> = {
  linkBranch: "Writes a link",
  linkPullRequest: "Writes a link",
  openItem: "Shows it, writes nothing",
  changeState: "Asks for the state, then writes it",
  createTask: "Asks for the title, then creates it",
  fill: "Asks for the value, then writes it",
  clear: "Asks first, then removes the value",
};

async function runFix(deps: RulesCommandDeps, id: number, fix: AlertFix): Promise<void> {
  const flow = (action: "changeState" | "addTask", target: number) =>
    vscode.commands.executeCommand(
      `romeo-azdo.menu.${action}`,
      menuContext(
        { kind: "workItem", id: target, level: "other", typeName: deps.typeOf(target) },
        {},
      ),
    );
  const writes = fixWrites(id, fix);
  if (writes !== undefined) {
    const answer = await vscode.window.showWarningMessage(
      `Fix a broken team rule of #${id}?`,
      { modal: true, detail: writes },
      "Link",
    );
    if (answer !== "Link") return;
  }
  switch (fix.kind) {
    case "linkBranch":
      return deps.linkBranch(id, fix.taskId, fix.branch);
    case "linkPullRequest":
      return deps.linkPullRequest(id, fix.pullRequestId);
    case "openItem":
      return deps.openItem(fix.id);
    case "changeState":
      await flow("changeState", fix.id);
      return;
    case "createTask":
      await flow("addTask", id);
      return;
    case "fill":
      await deps.fill?.(id, fix.field);
      return;
    case "clear":
      await deps.clear?.(id, fix.field);
      return;
  }
}

/** The quick pick of the fixes of an item; one fix is still shown, so the user sees what it does. */
export async function fixRule(deps: RulesCommandDeps, id: number): Promise<void> {
  const choices = alertFixes(id, deps.alertsOf(id), (f) => deps.canFill?.(id, f) ?? false);
  if (choices.length === 0) {
    await vscode.window.showInformationMessage(`#${id} has no broken team rule with a fix.`);
    return;
  }
  const picked = await vscode.window.showQuickPick<AlertFixChoice & vscode.QuickPickItem>(
    choices.map((c) => ({ ...c, description: DESCRIPTION[c.fix.kind] })),
    { title: `Fix a broken team rule of #${id}`, matchOnDetail: true, ignoreFocusOut: true },
  );
  if (picked) await runFix(deps, id, picked.fix);
}

export interface SkipLabelDeps {
  /** Adds the label to the PR (API-PR-19); rejects when it failed. */
  addLabel: (repoId: string, prId: number, label: string) => Promise<void>;
  /** The PRs are read again, so the warning goes at once. */
  refresh: () => void;
}

/**
 * 025 US4: "Add label <skipLabel>" of a PR card. Says what it writes and asks first (constitution
 * III), then adds the label and reads the PRs again; a failure is told, nothing else changes.
 */
export async function addSkipLabel(
  deps: SkipLabelDeps,
  prKey: string,
  label: string,
): Promise<void> {
  const [repoId, id] = prKey.split("/");
  const prId = Number(id);
  if (!repoId || !Number.isInteger(prId) || label.trim() === "") return;
  const answer = await vscode.window.showWarningMessage(
    `Add the label "${label}" to PR #${prId}?`,
    { modal: true, detail: "It writes the label on the pull request in Azure DevOps." },
    "Add label",
  );
  if (answer !== "Add label") return;
  try {
    await deps.addLabel(repoId, prId, label);
  } catch (e) {
    await vscode.window.showErrorMessage(
      `The label "${label}" was not added to PR #${prId}: ${e instanceof Error ? e.message : String(e)}`,
    );
    return;
  }
  deps.refresh();
}

export function registerRulesCommands(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: RulesCommandDeps,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(FIX_TEAM_RULE, async (argument?: unknown) => {
      const target = parseMenuTarget(argument);
      if (target?.kind === "workItem") await fixRule(deps, target.id);
    }),
  );
}
