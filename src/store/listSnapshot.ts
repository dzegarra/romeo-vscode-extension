import type { WorkItem } from "../core/myWork/model";

// What one window hands the others through the shared record (006 FR-014): the work items behind
// the sprint list after a cycle, enough to build the same list without a request. The teams and
// the process each window has of its own (cached, 002/003). Kept to what the view shows: the
// rich-text fields (descriptions, history, repro steps) are left out (FR-017).

export const LIST_KINDS = { fast: "list-fast", slow: "list-slow" } as const;

export interface ListSnapshot {
  /** The user it was read for: `@Me` of the query. */
  meId: string;
  /** The sprint paths it was read for (followed teams can differ between worktrees). */
  shape: string;
  mine: number[];
  items: WorkItem[];
  /** Read with their relations. */
  expanded: number[];
  /** Asked for and not returned. */
  unreadable: number[];
}

/** Rich text every process has: never shown by the sidebar, often long, sometimes personal. */
const RICH_TEXT = new Set(["System.Description", "System.History"]);
/** A string field this long is rich text too. */
const MAX_FIELD_CHARS = 2_000;
/** HTML: the form of every rich-text field, named by the process (constitution I), not here. */
const HTML = /<\/?[a-z][^>]*>/i;

/** Without rich text. `System.*` fields other than those two are kept as they are (a title with "<b>"). */
export function leanItem(w: WorkItem): WorkItem {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(w.fields)) {
    if (RICH_TEXT.has(k)) continue;
    if (
      typeof v === "string" &&
      (v.length > MAX_FIELD_CHARS || (!k.startsWith("System.") && HTML.test(v)))
    )
      continue;
    fields[k] = v;
  }
  return { ...w, fields };
}

const ids = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((x) => typeof x === "number");

const isItem = (v: unknown): v is WorkItem =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as WorkItem).id === "number" &&
  typeof (v as WorkItem).fields === "object" &&
  (v as WorkItem).fields !== null;

/** A record answer this window can use: well formed, for this user and these sprints. */
export const snapshotFor =
  (meId: string, shape: string) =>
  (a: unknown): a is ListSnapshot => {
    if (typeof a !== "object" || a === null) return false;
    const s = a as Partial<ListSnapshot>;
    return (
      s.meId === meId &&
      s.shape === shape &&
      ids(s.mine) &&
      ids(s.expanded) &&
      ids(s.unreadable) &&
      Array.isArray(s.items) &&
      s.items.every(isItem)
    );
  };
