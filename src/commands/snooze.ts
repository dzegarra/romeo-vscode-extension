import * as vscode from "vscode";
import { parseMenuTarget, type MenuTarget } from "../core/menu/target";
import type { Alert } from "../core/rules/alerts";
import type { ReviewerNoteLine } from "../core/rules/prWarnings";
import {
  endOf,
  parseCustom,
  untilText,
  validateCustom,
  type Duration,
  type Snooze,
} from "../core/rules/snooze";

// 054: the snooze commands. "Snooze a team rule alert…" of a work item's right-click menu and
// "Snooze a team rule warning…" of a PR card's: a quick pick of the active lines (and "All N" with
// more than one), then the duration; "Unsnooze team rule alerts" of either; "Romeo: Show snoozed
// alerts" from the palette. The snoozes go to the store, which draws the views again. Nothing is
// written to Azure DevOps.

export const SNOOZE_ALERT = "romeo-azdo.snoozeAlert";
export const SNOOZE_WARNING = "romeo-azdo.snoozeWarning";
export const UNSNOOZE_ALERTS = "romeo-azdo.unsnoozeAlerts";
export const SHOW_SNOOZED = "romeo-azdo.showSnoozed";

export interface SnoozeCommandDeps {
  /** The active alerts of the item as the last render found them (`alertOwner` already applied). */
  alertsOf: (id: number) => readonly Alert[];
  /** The active warnings (mine) or reviewer note lines (others) of a PR, by its key; none: empty. */
  prLinesOf?: (key: string) => readonly ReviewerNoteLine[];
  /** The connected project; none: nothing to snooze. */
  project: () => string | undefined;
  /** The team's working days, for "Until tomorrow" and "Until next week". */
  workingDays: () => readonly string[];
  add: (...snoozes: Snooze[]) => void;
  /** The live snoozes (US3). */
  list?: () => readonly Snooze[];
  /** Ends the snoozes `match` holds (US3). */
  remove?: (match: (s: Snooze) => boolean) => void;
  /** The message of the snoozed alert or warning when it is held; undefined: not held. */
  messageOf?: (s: Snooze) => string | undefined;
  now?: () => number;
  locale?: string;
}

/** A line to snooze: a work item alert or a PR warning, with the text the pick shows. */
interface Line {
  rule: string;
  subject?: string;
  message: string;
}

type Choice = vscode.QuickPickItem & { lines: readonly Line[] };
type DurationChoice = vscode.QuickPickItem & { duration?: Duration };

const DURATIONS: { label: string; duration: Duration }[] = [
  { label: "1 hour", duration: "1h" },
  { label: "4 hours", duration: "4h" },
  { label: "Until tomorrow", duration: "tomorrow" },
  { label: "Until next week", duration: "nextWeek" },
];

/** The snoozes of these lines of an item or PR, all ending at `end`. */
export const snoozesOf = (
  project: string,
  id: number,
  lines: readonly Pick<Line, "rule" | "subject">[],
  end: number,
  kind: Snooze["kind"] = "wi",
): Snooze[] =>
  lines.map((a) => ({
    project,
    kind,
    id,
    rule: a.rule,
    ...(a.subject !== undefined ? { subject: a.subject } : {}),
    end,
  }));

/** The duration pick (with each end as description) and, for Custom…, the input box. */
async function pickEnd(deps: SnoozeCommandDeps): Promise<number | undefined> {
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
  if (!when) return undefined;
  let duration = when.duration;
  if (duration === undefined) {
    const text = await vscode.window.showInputBox({
      title: "Snooze for how long?",
      prompt: "A number of hours or days, like 3h or 2d (1h to 30d)",
      validateInput: validateCustom,
      ignoreFocusOut: true,
    });
    const parsed = text === undefined ? undefined : parseCustom(text);
    if (!parsed) return undefined;
    duration = parsed;
  }
  return endOf(duration, now, days);
}

/** The pick of the lines, then the duration; the snoozes go to the store. */
async function snoozeLines(
  deps: SnoozeCommandDeps,
  target: { kind: Snooze["kind"]; id: number; name: string; noun: "alert" | "warning" },
  lines: readonly Line[],
): Promise<void> {
  const project = deps.project();
  if (project === undefined || lines.length === 0) {
    await vscode.window.showInformationMessage(
      `${target.name} has no team rule ${target.noun} to snooze.`,
    );
    return;
  }
  const choices: Choice[] = lines.map((l) => ({ label: l.message, lines: [l] }));
  if (lines.length > 1) choices.push({ label: `All ${lines.length} ${target.noun}s`, lines });
  const which = await vscode.window.showQuickPick(choices, {
    title: `Snooze a team rule ${target.noun} of ${target.name}`,
    ignoreFocusOut: true,
  });
  if (!which) return;
  const end = await pickEnd(deps);
  if (end === undefined) return;
  deps.add(...snoozesOf(project, target.id, which.lines, end, target.kind));
}

/** US1: an item's alerts. */
export const snoozeAlert = (deps: SnoozeCommandDeps, id: number): Promise<void> =>
  snoozeLines(deps, { kind: "wi", id, name: `#${id}`, noun: "alert" }, deps.alertsOf(id));

/** US2: a PR's warnings (mine) or reviewer note lines (others); cautions are never among them. */
export const snoozeWarning = (deps: SnoozeCommandDeps, key: string, id: number): Promise<void> =>
  snoozeLines(
    deps,
    { kind: "pr", id, name: `PR ${id}`, noun: "warning" },
    (deps.prLinesOf?.(key) ?? []).map((l) => ({
      rule: l.rule,
      ...(l.subject !== undefined ? { subject: l.subject } : {}),
      message: l.text,
    })),
  );

/** What a snooze is about: the held message, else its rule (and subject). */
const labelOf = (deps: SnoozeCommandDeps, s: Snooze): string =>
  deps.messageOf?.(s) ?? (s.subject !== undefined ? `${s.rule} (${s.subject})` : s.rule);

const nameOf = (s: Snooze): string => (s.kind === "wi" ? `#${s.id}` : `PR ${s.id}`);

/** The project's live snoozes, soonest end first. */
function projectSnoozes(deps: SnoozeCommandDeps): Snooze[] {
  const project = deps.project();
  if (project === undefined) return [];
  return [...(deps.list?.() ?? [])]
    .filter((s) => s.project === project)
    .sort((a, b) => a.end - b.end);
}

const same = (a: Snooze) => (b: Snooze) =>
  a.project === b.project &&
  a.kind === b.kind &&
  a.id === b.id &&
  a.rule === b.rule &&
  a.subject === b.subject;

type SnoozedChoice = vscode.QuickPickItem & { snoozes: readonly Snooze[] };

/** US3: ends the snoozes of an item or PR, with a pick ("All N" first) when there are several. */
export async function unsnoozeAlerts(
  deps: SnoozeCommandDeps,
  kind: Snooze["kind"],
  id: number,
): Promise<void> {
  const mine = projectSnoozes(deps).filter((s) => s.kind === kind && s.id === id);
  if (mine.length === 0) {
    await vscode.window.showInformationMessage(
      `${kind === "wi" ? `#${id}` : `PR ${id}`} has no snoozed team rule alert.`,
    );
    return;
  }
  let chosen: readonly Snooze[] = mine;
  if (mine.length > 1) {
    const now = (deps.now ?? Date.now)();
    const choices: SnoozedChoice[] = [
      { label: `All ${mine.length} snoozed alerts`, snoozes: mine },
      ...mine.map((s) => ({
        label: labelOf(deps, s),
        description: untilText(s.end, now, deps.locale),
        snoozes: [s],
      })),
    ];
    const which = await vscode.window.showQuickPick(choices, {
      title: `Unsnooze team rule alerts of ${kind === "wi" ? `#${id}` : `PR ${id}`}`,
      ignoreFocusOut: true,
    });
    if (!which) return;
    chosen = which.snoozes;
  }
  deps.remove?.((s) => chosen.some(same(s)));
}

/** US3: "Romeo: Show snoozed alerts", soonest end first; picking one ends it. */
export async function showSnoozed(deps: SnoozeCommandDeps): Promise<void> {
  const all = projectSnoozes(deps);
  if (all.length === 0) {
    await vscode.window.showInformationMessage("No snoozed alerts");
    return;
  }
  const now = (deps.now ?? Date.now)();
  const choices: SnoozedChoice[] = all.map((s) => ({
    label: `${nameOf(s)} ${labelOf(deps, s)}`,
    description: untilText(s.end, now, deps.locale),
    snoozes: [s],
  }));
  const which = await vscode.window.showQuickPick(choices, {
    title: "Snoozed team rule alerts",
    placeHolder: "Pick one to end its snooze",
    ignoreFocusOut: true,
  });
  if (!which) return;
  deps.remove?.((s) => which.snoozes.some(same(s)));
}

const snoozeKindOf = (
  t: MenuTarget | undefined,
): { kind: Snooze["kind"]; id: number } | undefined =>
  t?.kind === "workItem"
    ? { kind: "wi", id: t.id }
    : t?.kind === "pullRequest"
      ? { kind: "pr", id: t.id }
      : undefined;

export function registerSnoozeCommands(
  context: Pick<vscode.ExtensionContext, "subscriptions">,
  deps: SnoozeCommandDeps,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(SNOOZE_ALERT, async (argument?: unknown) => {
      const target = parseMenuTarget(argument);
      if (target?.kind === "workItem") await snoozeAlert(deps, target.id);
    }),
    vscode.commands.registerCommand(SNOOZE_WARNING, async (argument?: unknown) => {
      const target = parseMenuTarget(argument);
      if (target?.kind === "pullRequest") await snoozeWarning(deps, target.key, target.id);
    }),
    vscode.commands.registerCommand(UNSNOOZE_ALERTS, async (argument?: unknown) => {
      const t = snoozeKindOf(parseMenuTarget(argument));
      if (t) await unsnoozeAlerts(deps, t.kind, t.id);
    }),
    vscode.commands.registerCommand(SHOW_SNOOZED, () => showSnoozed(deps)),
  );
}
