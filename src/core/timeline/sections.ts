import type { Section, TimelineRow } from "./types";

// The sections of the Sprint timeline (014 US1, US4; TIMELINE-56): IN PROGRESS and DONE for now,
// WAITING FOR REVIEW comes with US3. Folding: IN PROGRESS open at first, DONE folded; the user's
// choice wins. Summaries count by state (the item's own state name), never by a name written here.

export type SectionId = Section["id"];

/** A row with what the sections need to know about it. */
export interface SectionEntry {
  row: TimelineRow;
  /** Completed or Removed (by category). */
  closed: boolean;
  /** The next step is the user's move (FR-012). */
  needsYou: boolean;
  /** The state name now. */
  state: string;
}

export const DEFAULT_FOLDED: Readonly<Record<SectionId, boolean>> = {
  inProgress: false,
  done: true,
  waiting: true,
};

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "4 items · 2 need you"; "none" for an empty section. */
export function openSummary(entries: readonly SectionEntry[]): string {
  if (!entries.length) return "none";
  const need = entries.filter((e) => e.needsYou).length;
  const items = plural(entries.length, "item", "items");
  return need ? `${items} · ${need} need${need === 1 ? "s" : ""} you` : items;
}

/** "3 finished · 1 dropped": a count per state, the most numerous first. */
export function closedSummary(entries: readonly SectionEntry[]): string {
  if (!entries.length) return "none";
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.state, (counts.get(e.state) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([state, n]) => `${n} ${state}`)
    .join(" · ");
}

export function buildSections(
  entries: readonly SectionEntry[],
  folded: Partial<Record<SectionId, boolean>> = {},
): Section[] {
  const open = entries.filter((e) => !e.closed);
  const closed = entries.filter((e) => e.closed);
  const fold = (id: SectionId): boolean => folded[id] ?? DEFAULT_FOLDED[id];
  return [
    {
      id: "inProgress",
      title: "IN PROGRESS",
      folded: fold("inProgress"),
      summary: openSummary(open),
      rows: open.map((e) => e.row),
    },
    {
      id: "done",
      title: "DONE",
      folded: fold("done"),
      summary: closedSummary(closed),
      rows: closed.map((e) => e.row),
    },
  ];
}
