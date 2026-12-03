import * as vscode from "vscode";
import {
  worktreeContextValue,
  worktreeGroupLabel,
  worktreeGroups,
  worktreesViewDescription,
  type WorktreeGroup,
  type WorktreeRow,
} from "../core/worktrees/rows";
import type { WorktreeTracker } from "./worktreeTracker";

// 026 US3: the Worktrees view (a port of the old WorktreesView): the worktrees of the repository except the main one
// and this window's, grouped by whether they can be removed. Native tree view; the tracker reads git only while it
// is shown (FR-008).

export const WORKTREES_VIEW_ID = "romeo-azdo.worktrees";

type Node = { group: WorktreeGroup } | { row: WorktreeRow };

function toItem(node: Node): vscode.TreeItem {
  if ("group" in node) {
    const { group } = node;
    const item = new vscode.TreeItem(
      worktreeGroupLabel(group),
      group.cls === "inUse"
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.Expanded,
    );
    item.id = `group:${group.cls}`;
    item.contextValue = `worktreeGroup.${group.cls}`;
    return item;
  }
  const { row } = node;
  const item = new vscode.TreeItem(row.label, vscode.TreeItemCollapsibleState.None);
  item.id = `worktree:${row.path}`;
  item.description = row.description;
  item.tooltip = new vscode.MarkdownString(row.tooltip, true);
  item.iconPath = new vscode.ThemeIcon(
    row.icon,
    row.color ? new vscode.ThemeColor(row.color) : undefined,
  );
  item.contextValue = worktreeContextValue(row);
  return item;
}

/** The row a command of the view was run on: the tree passes its node. */
export function rowOf(node: unknown): WorktreeRow | undefined {
  return typeof node === "object" && node !== null && "row" in node
    ? (node as { row: WorktreeRow }).row
    : undefined;
}

export class WorktreesView implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private readonly treeView: vscode.TreeView<Node>;
  private readonly subscriptions: vscode.Disposable[];

  constructor(private readonly tracker: WorktreeTracker) {
    this.treeView = vscode.window.createTreeView(WORKTREES_VIEW_ID, { treeDataProvider: this });
    this.subscriptions = [
      this.treeView,
      this.changed,
      tracker.onDidChange(() => this.update()),
      this.treeView.onDidChangeVisibility((e) => tracker.setViewVisible(e.visible)),
    ];
    tracker.setViewVisible(this.treeView.visible);
    this.update();
  }

  dispose(): void {
    for (const s of this.subscriptions) s.dispose();
    this.tracker.setViewVisible(false);
  }

  /** The activity bar badge carrier of 024 (FR-013): the view's own badge. */
  setBadge(badge: vscode.ViewBadge | undefined): void {
    this.treeView.badge = badge;
  }

  private update(): void {
    this.treeView.description = worktreesViewDescription(this.tracker.list());
    this.changed.fire();
  }

  getTreeItem(node: Node): vscode.TreeItem {
    return toItem(node);
  }

  getChildren(node?: Node): Node[] {
    if (!node) return worktreeGroups(this.tracker.list(), Date.now()).map((group) => ({ group }));
    return "group" in node ? node.group.rows.map((row) => ({ row })) : [];
  }
}
