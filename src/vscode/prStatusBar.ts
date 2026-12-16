import * as vscode from "vscode";
import {
  myPullRequestsItem,
  reviewsItem,
  type StatusBarItemModel,
} from "../core/pullRequests/statusBarModels";
import { STATUS_BAR_PRIORITY } from "../core/statusBar/order";
import type { PrPollResult } from "../store/prEventsStore";
import { SHOW_PULL_REQUESTS } from "../commands/sidebar";

// The two status bar items of 052 (FR-012): my PRs that need me or are ready, and the reviews
// waiting for me. Native items fed by the poll's results (`update`): no request of its own, hidden
// at 0 and when their setting is off. A click runs `romeo-azdo.showPullRequests` (the PRs tab).

export const SHOW_MY_PRS_SETTING = "romeo-azdo.pullRequests.showInStatusBar";
export const SHOW_REVIEWS_SETTING = "romeo-azdo.reviews.showInStatusBar";

const BACKGROUNDS = {
  error: "statusBarItem.errorBackground",
  warning: "statusBarItem.warningBackground",
} as const;

const escape = (line: string): string => line.replace(/([\\`*_{}[\]<>#|~])/g, "\\$1");

export class PrStatusBar implements vscode.Disposable {
  private readonly mine = this.create(
    "romeo-azdo.pullRequests.mine",
    STATUS_BAR_PRIORITY.myPullRequests,
    "Azure DevOps: my pull requests that need me",
  );
  private readonly reviews = this.create(
    "romeo-azdo.reviews.pending",
    STATUS_BAR_PRIORITY.reviews,
    "Azure DevOps: pull requests waiting for my review",
  );
  private results: readonly PrPollResult[] = [];
  private readonly subscription: { dispose(): void };

  constructor() {
    this.subscription = vscode.workspace.onDidChangeConfiguration((e) => {
      if (
        e.affectsConfiguration(SHOW_MY_PRS_SETTING) ||
        e.affectsConfiguration(SHOW_REVIEWS_SETTING)
      )
        this.render();
    });
  }

  /** Draws the poll's results; an empty list hides both items. */
  update(results: readonly PrPollResult[]): void {
    this.results = results;
    this.render();
  }

  dispose(): void {
    this.subscription.dispose();
    this.mine.dispose();
    this.reviews.dispose();
  }

  private create(id: string, priority: number, name: string): vscode.StatusBarItem {
    const item = vscode.window.createStatusBarItem(id, vscode.StatusBarAlignment.Left, priority);
    item.name = name;
    item.command = { command: SHOW_PULL_REQUESTS, title: "Show the pull requests" };
    return item;
  }

  private render(): void {
    const config = vscode.workspace.getConfiguration();
    const on = (setting: string) => config.get<unknown>(setting) !== false;
    draw(this.mine, on(SHOW_MY_PRS_SETTING) ? myPullRequestsItem(this.results) : undefined);
    draw(this.reviews, on(SHOW_REVIEWS_SETTING) ? reviewsItem(this.results) : undefined);
  }
}

function draw(item: vscode.StatusBarItem, model: StatusBarItemModel | undefined): void {
  if (!model) {
    item.hide();
    return;
  }
  item.text = model.text;
  item.backgroundColor = model.background
    ? new vscode.ThemeColor(BACKGROUNDS[model.background])
    : undefined;
  item.tooltip = new vscode.MarkdownString(
    [`**${escape(model.title)}**`, ...model.lines.map((l) => `- ${escape(l)}`)].join("\n"),
  );
  item.show();
}
