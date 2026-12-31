import * as vscode from "vscode";
import { CalendarError, calendarFailureMessage } from "../core/calendar/link";
import type { CalendarStore } from "../store/calendarStore";

// 061: Connect and Disconnect my calendar, with VS Code's own inputs (FR-001 to FR-003).
// The pasted link is shown nowhere: not in a message, and the input hides it.

export const CONNECT_CALENDAR = "romeo-azdo.connectCalendar";
export const DISCONNECT_CALENDAR = "romeo-azdo.disconnectCalendar";
/** True while a calendar is connected: shows Disconnect. */
export const CALENDAR_CONNECTED = "romeo-azdo.calendarConnected";

const TITLE = "Connect my calendar with an ICS link";
const PASTE = "Paste the ICS link";

const KEPT =
  "The link gives access to your whole calendar. The extension downloads the calendar, keeps only dates, sends nothing of it anywhere and never changes it.";

/** Where the link is: help only, it is read the same way whoever publishes it. */
const WHERE = [
  "Where to find your calendar's private ICS link:",
  "• Google Calendar: Settings, your calendar, “Integrate calendar”, “Secret address in iCal format”.",
  "• Outlook on the web: Settings, Calendar, “Shared calendars”, publish your calendar, ICS link.",
  "• Other calendars: look for a private or secret address in iCalendar (ICS) format.",
].join("\n");

export interface CalendarCommandDeps {
  store: Pick<CalendarStore, "connect" | "disconnect">;
  now?: () => number;
}

export async function connectCalendar(deps: CalendarCommandDeps): Promise<void> {
  const answer = await vscode.window.showInformationMessage(
    TITLE,
    { modal: true, detail: `${KEPT}\n\n${WHERE}` },
    PASTE,
  );
  if (answer !== PASTE) return;

  // Stays open while the user goes to the browser for the link.
  const link = await vscode.window.showInputBox({
    title: TITLE,
    prompt: "Your calendar's private ICS link (https or webcal)",
    password: true,
    ignoreFocusOut: true,
  });
  if (!link?.trim()) return;

  try {
    const { days, ignored } = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "Reading your calendar…" },
      () => deps.store.connect(link),
    );
    const count = daysAhead(days, ignored, new Date((deps.now ?? Date.now)()));
    void vscode.window.showInformationMessage(
      `Calendar connected: ${count} possible ${count === 1 ? "day" : "days"} off in the next 3 months`,
    );
  } catch (error) {
    // No other error's text is shown: it could hold the link.
    void vscode.window.showErrorMessage(
      error instanceof CalendarError
        ? calendarFailureMessage(error.failure)
        : "The calendar could not be connected.",
    );
  }
}

export async function disconnectCalendar(deps: CalendarCommandDeps): Promise<void> {
  await deps.store.disconnect();
  void vscode.window.showInformationMessage(
    "Calendar disconnected. Days off already in Azure DevOps stay.",
  );
}

/** The days from today to 3 months ahead that are neither a weekend nor ignored. */
function daysAhead(days: readonly string[], ignored: readonly string[], today: Date): number {
  const iso = (d: Date) => {
    const two = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  };
  const first = iso(today);
  const last = iso(new Date(today.getFullYear(), today.getMonth() + 3, today.getDate()));
  const skip = new Set(ignored);
  return days.filter((day) => {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    return day >= first && day <= last && weekday !== 0 && weekday !== 6 && !skip.has(day);
  }).length;
}

export function registerCalendarCommands(
  context: vscode.ExtensionContext,
  deps: CalendarCommandDeps,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(CONNECT_CALENDAR, () => connectCalendar(deps)),
    vscode.commands.registerCommand(DISCONNECT_CALENDAR, () => disconnectCalendar(deps)),
  );
}
