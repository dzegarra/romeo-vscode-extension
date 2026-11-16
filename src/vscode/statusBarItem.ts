import * as vscode from "vscode";
import { REVEAL_WORK_ITEM } from "../commands/sidebar";
import { distanceText } from "../core/statusBar/distance";
import type { BranchItem, StatusBarEntry } from "../core/statusBar/inputs";

// The native status bar item of the current branch's work items (011 T016). It draws only what
// `StatusBarEntry` says: text, colour, tooltip. The click is `ado.statusBar.open`.

export const OPEN_STATUS_BAR = "ado.statusBar.open";

const ESCAPE = /[\\`*_{}[\]()#+\-.!|<>~$&]/g;
export const escapeMarkdown = (text: string): string => text.replace(ESCAPE, "\\$&");

export function tooltipOf(entry: StatusBarEntry): vscode.MarkdownString {
  const md = new vscode.MarkdownString(undefined, true);
  md.supportHtml = false;
  entry.tooltip.lines.forEach((l, i) => {
    if (i > 0) md.appendMarkdown("\n\n---\n\n");
    md.appendMarkdown(`**#${l.id}** ${escapeMarkdown(l.title)}\n\n`);
    md.appendMarkdown(
      [
        escapeMarkdown(l.typeName),
        escapeMarkdown(l.state),
        l.assignee ? escapeMarkdown(l.assignee) : "unassigned",
        l.distance,
      ].join(" · "),
    );
  });
  if (entry.tooltip.branch)
    md.appendMarkdown(`\n\nBranch \`${entry.tooltip.branch.replace(/`/g, "'")}\``);
  return md;
}

export class WorkItemStatusBarItem implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(
    "ado.statusBar.workItems",
    vscode.StatusBarAlignment.Left,
    90,
  );

  constructor() {
    this.item.name = "Azure DevOps: work items of the branch";
    this.item.command = OPEN_STATUS_BAR;
  }

  update(entry: StatusBarEntry | undefined): void {
    if (!entry) {
      this.item.hide();
      return;
    }
    this.item.text = entry.text;
    this.item.color = entry.color;
    this.item.tooltip = tooltipOf(entry);
    this.item.accessibilityInformation = { label: entry.accessibilityLabel };
    this.item.show();
  }

  dispose(): void {
    this.item.dispose();
  }
}

/** The pick list's rows, in the entry's order (R7). */
export function pickItems(entry: StatusBarEntry): (vscode.QuickPickItem & { item: BranchItem })[] {
  return entry.items.map((item) => ({
    label: `$(${item.icon}) #${item.id} ${item.title}`,
    description: item.state,
    detail: [item.assignee?.displayName ?? "unassigned", distanceText(item.distance)].join(" · "),
    item,
  }));
}

/** Registers `ado.statusBar.open` (hidden from the palette): reveal the card, else the web page. */
export function registerStatusBarCommand(
  context: vscode.ExtensionContext,
  deps: {
    entry: () => StatusBarEntry | undefined;
    web: (id: number) => string | undefined;
  },
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_STATUS_BAR, async () => {
      const entry = deps.entry();
      if (!entry?.items[0]) return;
      let target: BranchItem | undefined = entry.items[0];
      if (entry.items.length > 1) {
        const picked = await vscode.window.showQuickPick(pickItems(entry), {
          title: `Items of branch ${entry.branch}`,
          placeHolder: "Pick an item",
          matchOnDescription: true,
        });
        target = picked?.item;
      }
      if (!target) return;
      if (target.listed) {
        await vscode.commands.executeCommand(REVEAL_WORK_ITEM, target.id);
        return;
      }
      const url = deps.web(target.id);
      if (url) await vscode.env.openExternal(vscode.Uri.parse(url));
    }),
  );
}
