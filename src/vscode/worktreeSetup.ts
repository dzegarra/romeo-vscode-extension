import * as vscode from "vscode";
import { detailsToOpen } from "../core/worktrees/worktrees";
import { worktreeSettings } from "./settings";
import { takeSetupMarker } from "./worktreeGit";

/**
 * A worktree created by the extension carries a marker (in its private git directory): the window that opens it
 * deletes the marker, so it runs once, and runs `worktrees.setupCommand` in a visible terminal when the marker asks
 * for it and the setting is set. The marker may also name work items whose Details panel to open (a review):
 * returned, since the panels can only open once the extension is ready. Does nothing in any other folder; never throws.
 */
export async function runPendingWorktreeSetup(): Promise<number[]> {
  try {
    const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
    if (!folder || folder.scheme !== "file" || !vscode.workspace.isTrusted) return [];
    const marker = await takeSetupMarker(folder.fsPath);
    const command = worktreeSettings().setupCommand;
    if (marker?.runSetup && command) {
      const terminal = vscode.window.createTerminal({ name: "Worktree setup", cwd: folder.fsPath });
      terminal.show();
      terminal.sendText(command);
    }
    return detailsToOpen(marker, new Date());
  } catch {
    // The setup is a convenience: the worktree is usable without it
    return [];
  }
}
