// What a search is and what it matches (042/FR-001), shared by the three boards. Pure.
import type { BadgeKind } from "../planner/items";
import type { Filter } from "./filters";

/** Shorter queries do not search. */
export const MIN_QUERY = 2;

/** A row of the Badges list: a badge of the cards, or "No sprint". */
export type FindBadge = BadgeKind | "noSprint";

/** One search per panel; saved with the page's state (042/FR-005). */
export interface FindState {
  text: string;
  /** At most one per property. A state saved with `badges` reads as none. */
  filters: Filter[];
  /** The chain shown, or (`chain: false`) the one item asked for. */
  focus?: { id: number; chain: boolean };
}

export const NO_FIND: FindState = { text: "", filters: [] };

export interface Findable {
  id?: number;
  title?: string;
  /** The assignee's name. */
  person?: string;
}

/** Without capitals and accents. */
export const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase();

/**
 * Matches any part of the id, the title or the person's name, ignoring capitals and accents; a leading `#` is
 * dropped. Undefined under `MIN_QUERY` characters: no search.
 */
export function matcher(query: string): ((entry: Findable) => boolean) | undefined {
  const wanted = plain(query.trim().replace(/^#\s*/, ""));
  if (wanted.length < MIN_QUERY) return undefined;
  return ({ id, title, person }) =>
    (id !== undefined && String(id).includes(wanted)) ||
    (title !== undefined && plain(title).includes(wanted)) ||
    (person !== undefined && plain(person).includes(wanted));
}
