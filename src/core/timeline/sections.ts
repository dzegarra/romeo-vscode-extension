import { reviewedSummary } from "./reviewRows";
import type { Section, TimelineRow } from "./types";

// The sections of the Sprint timeline (014 US1, US3, US4; TIMELINE-56): IN PROGRESS, WAITING FOR
// REVIEW (009's queue) and DONE. Folding: IN PROGRESS open at first, DONE folded, WAITING open
// when some PR waits (TIMELINE-11); the user's choice wins. Summaries count by state (the item's own state name), never by a name written here.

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
  reviewed: true,
};

/** What a section is when the user has not chosen: WAITING FOR REVIEW is open when PRs wait. */
export function defaultFolded(id: SectionId, waitingCount: number): boolean {
  return id === "waiting" ? waitingCount === 0 : DEFAULT_FOLDED[id];
}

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

/** "2 waiting", "none waiting". */
export function waitingSummary(count: number): string {
  return count === 0 ? "none waiting" : `${count} waiting`;
}

export function buildSections(
  entries: readonly SectionEntry[],
  folded: Partial<Record<SectionId, boolean>> = {},
  /** The rows of the PRs waiting for the user's review, in 009's order. */
  waiting: readonly TimelineRow[] = [],
  /** false: finished items stay in IN PROGRESS, in 004's order, and DONE is left out. */
  groupCompleted = true,
  /** 022: the rows of "Reviewed by you"; undefined or empty: no such group. A PR waiting is not repeated here. */
  reviewed?: readonly TimelineRow[],
): Section[] {
  const waitingIds = new Set(waiting.map((r) => r.id.slice(1)));
  const reviewedRows = (reviewed ?? []).filter((r) => !waitingIds.has(r.id.slice(1)));
  const open = groupCompleted ? entries.filter((e) => !e.closed) : [...entries];
  const closed = groupCompleted ? entries.filter((e) => e.closed) : [];
  const fold = (id: SectionId): boolean => folded[id] ?? defaultFolded(id, waiting.length);
  const sections: Section[] = [
    {
      id: "inProgress",
      title: groupCompleted ? "PLANNED" : "WORK ITEMS",
      folded: fold("inProgress"),
      summary: openSummary(open),
      rows: open.map((e) => e.row),
    },
    ...(waiting.length
      ? [
          {
            id: "waiting" as const,
            title: "WAITING FOR REVIEW",
            folded: fold("waiting"),
            summary: waitingSummary(waiting.length),
            rows: [...waiting],
          },
        ]
      : []),
    ...(reviewedRows.length
      ? [
          {
            id: "reviewed" as const,
            title: "REVIEWED BY YOU",
            folded: fold("reviewed"),
            summary: reviewedSummary(reviewedRows.length),
            rows: reviewedRows,
          },
        ]
      : []),
    {
      id: "done",
      title: "DONE",
      folded: fold("done"),
      summary: closedSummary(closed),
      rows: closed.map((e) => e.row),
    },
  ];
  return groupCompleted ? sections : sections.filter((s) => s.id !== "done");
}
