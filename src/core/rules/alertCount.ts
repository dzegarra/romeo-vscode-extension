// The count of items to fix (025 FR-005, old STATUSBAR-FIX-1): one per item with alerts, for the
// activity bar badge (+1 per item, its tooltip line) and the "N to fix" status bar item. Pure.
// Only active alerts reach it: the view model leaves the snoozed ones out (054/FR-004).

export interface AlertedItem {
  id: number;
  title: string;
  alerts: readonly { message: string }[];
}

const plural = (n: number): string => `${n} work item${n === 1 ? "" : "s"}`;

/** The items that have at least one alert. */
export const withAlerts = <T extends { alerts: readonly unknown[] }>(items: readonly T[]): T[] =>
  items.filter((i) => i.alerts.length > 0);

/** One per item with alerts, however many alerts it has. */
export const alertCount = (items: readonly { alerts: readonly unknown[] }[]): number =>
  withAlerts(items).length;

/** The text of the status bar item; undefined (hidden) when nothing breaks a rule. */
export const toFixText = (count: number): string | undefined =>
  count > 0 ? `$(warning) ${count} to fix` : undefined;

/** The lines of the status bar tooltip: a title, then one line per item with what is wrong. */
export function toFixTooltipLines(items: readonly AlertedItem[]): string[] {
  const entries = withAlerts(items);
  return [
    `${plural(entries.length)} to fix`,
    ...entries.map((e) => `${e.id} ${e.title}: ${e.alerts.map((a) => a.message).join("; ")}`),
  ];
}

/** 054/FR-005: the tooltip's "M snoozed" (M items with snoozed alerts); none at 0. */
export const snoozedText = (items: number): string | undefined =>
  items > 0 ? `${items} snoozed` : undefined;

/** The line the activity bar badge's tooltip carries; none at 0. */
export const badgeLines = (count: number): string[] =>
  count > 0 ? [`${plural(count)} to fix`] : [];
