import * as vscode from "vscode";
import { parseMenuTarget } from "../core/menu/target";
import type { Alert } from "../core/rules/alerts";
import {
  endOf,
  parseCustom,
  untilText,
  validateCustom,
  type Duration,
  type Snooze,
} from "../core/rules/snooze";

// 054 US1: "Snooze a team rule alert…" of a work item's right-click menu. A quick pick of the
// item's active alerts (and "All N alerts" with more than one), then the duration; the snoozes go
// to the store, which draws the views again. Nothing is written to Azure DevOps.

export const SNOOZE_ALERT = "romeo-azdo.snoozeAlert";

export interface SnoozeCommandDeps {
  /** The active alerts of the item as the last render found them (`alertOwner` already applied). */
  alertsOf: (id: number) => readonly Alert[];
  /** The connected project; none: nothing to snooze. */
  project: () => string | undefined;
  /** The team's working days, for "Until tomorrow" and "Until next week". */
  workingDays: () => readonly string[];
  add: (...snoozes: Snooze[]) => void;
  now?: () => number;
  locale?: string;
}

type Choice = vscode.QuickPickItem & { alerts: readonly Alert[] };
type DurationChoice = vscode.QuickPickItem & { duration?: Duration };

const DURATIONS: { label: string; duration: Duration }[] = [
  { label: "1 hour", duration: "1h" },
  { label: "4 hours", duration: "4h" },
  { label: "Until tomorrow", duration: "tomorrow" },
  { label: "Until next week", duration: "nextWeek" },
];

/** The snoozes of these alerts of an item, all ending at `end`. */
export const snoozesOf = (
  project: string,
  id: number,
  alerts: readonly Alert[],
  end: number,
): Snooze[] =>
  alerts.map((a) => ({
    project,
    kind: "wi" as const,
    id,
    rule: a.rule,
    ...(a.subject !== undefined ? { subject: a.subject } : {}),
    end,
  }));

export async function snoozeAlert(deps: SnoozeCommandDeps, id: number): Promise<void> {
  const project = deps.project();
  const alerts = deps.alertsOf(id);
  if (project === undefined || alerts.length === 0) {
    await vscode.window.showInformationMessage(`#${id} has no team rule alert to snooze.`);
    return;
  }
  const choices: Choice[] = alerts.map((a) => ({ label: a.message, alerts: [a] }));
  if (alerts.length > 1) choices.push({ label: `All ${alerts.length} alerts`, alerts });
  const which = await vscode.window.showQuickPick(choices, {
    title: `Snooze a team rule alert of #${id}`,
    ignoreFocusOut: true,
  });
  if (!which) return;
  const now = (deps.now ?? Date.now)();
  const days = deps.workingDays();
  const options: DurationChoice[] = [
    ...DURATIONS.map((d) => ({
      label: d.label,
      description: untilText(endOf(d.duration, now, days), now, deps.locale),
      duration: d.duration,
    })),
    { label: "Custom…" },
  ];
  const when = await vscode.window.showQuickPick(options, {
    title: "Snooze for how long?",
    ignoreFocusOut: true,
  });
  if (!when) return;
  let duration = when.duration;
  if (duration === undefined) {
    const text = await vscode.window.showInputBox({
      title: "Snooze for how long?",
      prompt: "A number of hours or days, like 3h or 2d (1h to 30d)",
      validateInput: validateCustom,
      ignoreFocusOut: true,
    });
    const parsed = text === undefined ? undefined : parseCustom(text);
    if (!parsed) return;
    duration = parsed;
  }
  deps.add(...snoozesOf(project, id, which.alerts, endOf(duration, now, days)));
}

export function registerSnoozeCommands(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: SnoozeCommandDeps,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(SNOOZE_ALERT, async (argument?: unknown) => {
      const target = parseMenuTarget(argument);
      if (target?.kind === "workItem") await snoozeAlert(deps, target.id);
    }),
  );
}
