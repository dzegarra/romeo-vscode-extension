import * as vscode from "vscode";
import {
  badgeLines,
  snoozedText,
  toFixText,
  toFixTooltipLines,
  type AlertedItem,
} from "../core/rules/alertCount";
import { STATUS_BAR_PRIORITY } from "../core/statusBar/order";
import { SHOW_WORK_TO_FIX } from "../commands/sidebar";
import type { ActivityBadge } from "./activityBadge";

// The "N to fix" status bar item and the badge count of the team rules (025 FR-005, FR-012, old
// STATUSBAR-FIX-1): one per item with alerts, visible with the sidebar closed, hidden at 0. A click
// runs `romeo-azdo.showWorkToFix` (the Work tab with Show only these on). Native items, no webview.
// It reads the sidebar's view model: no request of its own.

export const BADGE_SOURCE = "rules";

const escape = (line: string): string => line.replace(/([\\`*_{}[\]<>#])/g, "\\$1");

export class RulesStatusBar implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(
    "romeo-azdo.rules.toFix",
    vscode.StatusBarAlignment.Left,
    STATUS_BAR_PRIORITY.rulesToFix,
  );

  constructor(private readonly badge: Pick<ActivityBadge, "set">) {
    this.item.name = "Azure DevOps: work items to fix";
    this.item.command = { command: SHOW_WORK_TO_FIX, title: "Show the work items to fix" };
    this.item.backgroundColor = new vscode.ThemeColor("statusBarItem.warningBackground");
  }

  /**
   * Draws the items to fix; none (or an empty list) hides the item and clears the badge line, even
   * with snoozed alerts (054, US3 scenario 1). `snoozed`: the items with snoozed alerts.
   */
  update(items: readonly AlertedItem[], snoozed = 0): void {
    const withAlerts = items.filter((i) => i.alerts.length > 0);
    this.badge.set(BADGE_SOURCE, withAlerts.length, badgeLines(withAlerts.length));
    const text = toFixText(withAlerts.length);
    if (!text) {
      this.item.hide();
      return;
    }
    this.item.text = text;
    const [title, ...lines] = toFixTooltipLines(withAlerts);
    const snoozedLine = snoozedText(snoozed);
    this.item.tooltip = new vscode.MarkdownString(
      [
        `**${title}**`,
        ...lines.map((l) => `- ${escape(l)}`),
        ...(snoozedLine ? ["", `_${snoozedLine}_`] : []),
      ].join("\n"),
    );
    this.item.show();
  }

  dispose(): void {
    this.badge.set(BADGE_SOURCE, 0);
    this.item.dispose();
  }
}
