import { homedir } from "node:os";
import * as vscode from "vscode";
import { windowWorktree, worktreeStatusBarView } from "../core/worktrees/worktrees";
import { affectsWorktrees, worktreeSettings } from "./settings";
import { SHOW_WORKTREES_COMMAND, type WorktreeTracker } from "./worktreeTracker";

// 026 US4: tells in the status bar whether this window is the main folder of the repository or one of its
// worktrees. It reads the list the tracker already holds: no git or Azure DevOps call of its own.

export class WorktreeStatusBar implements vscode.Disposable {
  // Just left of the work item item of 011 (priority 90)
  private readonly item = vscode.window.createStatusBarItem(
    "romeo-azdo.worktrees.kind",
    vscode.StatusBarAlignment.Left,
    91,
  );
  private readonly subscriptions: { dispose(): void }[];

  constructor(
    private readonly tracker: WorktreeTracker,
    gitChanged: vscode.Event<unknown>,
  ) {
    this.item.name = "Azure DevOps: main folder or worktree";
    const render = () => this.render();
    this.subscriptions = [
      tracker.onDidChange(render),
      gitChanged(render),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (affectsWorktrees(e)) render();
      }),
      vscode.workspace.onDidChangeWorkspaceFolders(render),
    ];
    render();
  }

  dispose(): void {
    this.item.dispose();
    for (const s of this.subscriptions) s.dispose();
  }

  private render(): void {
    const openFolders = (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);
    const info = worktreeSettings().showInStatusBar
      ? windowWorktree([...this.tracker.allWorktrees()], openFolders)
      : undefined;
    if (!info) {
      this.item.hide();
      return;
    }
    const view = worktreeStatusBarView(info, homedir());
    this.item.text = view.text;
    this.item.backgroundColor = view.highlight
      ? new vscode.ThemeColor("statusBarItem.warningBackground")
      : undefined;
    this.item.color = view.highlight
      ? new vscode.ThemeColor("statusBarItem.warningForeground")
      : undefined;
    this.item.command =
      info.kind === "main"
        ? { command: SHOW_WORKTREES_COMMAND, title: "Show the Worktrees view" }
        : {
            command: "vscode.openFolder",
            title: "Show the main folder in a new window",
            arguments: [vscode.Uri.file(info.main.path), { forceNewWindow: true }],
          };
    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown("**");
    tooltip.appendText(view.title);
    tooltip.appendMarkdown("**");
    tooltip.appendCodeblock(view.tree.join("\n"), "text");
    view.lines.forEach((line, i) => {
      if (i) tooltip.appendMarkdown("  \n");
      tooltip.appendText(line);
    });
    this.item.tooltip = tooltip;
    this.item.show();
  }
}
