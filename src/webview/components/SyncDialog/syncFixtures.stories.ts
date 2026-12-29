import type { SyncRow } from "../../plannerProtocol.ts";

/** Rows for the stories and tests of SyncDates and SyncDialog. */
export const SYNC_ROWS: SyncRow[] = [
  {
    id: 3,
    type: "Feature",
    title: "Gadgets",
    text: "Start date – → Oct 28 · Target date – → Nov 10",
  },
  {
    id: 4,
    type: "Feature",
    title: "Widgets and their long names",
    text: "Target date Dec 8 → Dec 22",
  },
  { id: 1, type: "Epic", title: "Dashboard", text: "Target date Dec 8 → Dec 22" },
];

export const LONG_ROWS: SyncRow[] = Array.from({ length: 24 }, (_, i) => ({
  id: 100 + i,
  type: i % 6 === 5 ? "Epic" : "Feature",
  title: `Feature number ${String(i + 1)}`,
  text: "Start date Oct 14 → Oct 28 · Target date Dec 8 → Dec 22",
}));
