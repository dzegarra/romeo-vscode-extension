// What a search is and what it matches (042/FR-001), shared by the three boards; the sidebar and the glossary match
// by the same words. Pure.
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

/** What the words of a search look into: each word may be in another one. */
export interface Findable {
  ids?: readonly (number | undefined)[];
  /** Titles, names. */
  texts: readonly (string | undefined)[];
}

export interface Search {
  matches: (entry: Findable) => boolean;
  /** Nothing has the words as typed: `matches` takes the ones with similar words. */
  similar: boolean;
}

/** Without capitals and accents. */
export const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase();

/** The words typed, without capitals, accents and a leading `#`. None under `min` characters: no search. */
export function searchWords(query: string, min = 1): string[] {
  const words = plain(query)
    .split(/\s+/)
    .map((word) => word.replace(/^#/, ""))
    .filter((word) => word !== "");
  return words.join(" ").length < min ? [] : words;
}

/** Every word is somewhere in the entry, in any order. */
export function hasWords(words: readonly string[], { ids = [], texts }: Findable): boolean {
  const all = [...ids, ...texts].flatMap((v) => (v === undefined ? [] : [plain(String(v))]));
  return words.every((word) => all.some((text) => text.includes(word)));
}

/** The typos a word may have. None in short words nor in anything with a digit: another id is another item. */
const typosIn = (word: string): number =>
  !/^\p{L}+$/u.test(word) || word.length < 5 ? 0 : word.length < 8 ? 1 : 2;

/**
 * `word` is the start of `target`, or all of it, but for `max` letters wrong, missing, added or swapped with the
 * next one (the edit distance with swaps).
 */
function startsNearly(word: string, target: string, max: number): boolean {
  const width = Math.min(target.length, word.length + max);
  let before: number[] = [];
  let row = Array.from({ length: width + 1 }, (_, j) => j);
  for (let i = 1; i <= word.length; i++) {
    const next = [i];
    for (let j = 1; j <= width; j++) {
      const cost = word[i - 1] === target[j - 1] ? 0 : 1;
      let least = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + cost);
      if (i > 1 && j > 1 && word[i - 1] === target[j - 2] && word[i - 2] === target[j - 1])
        least = Math.min(least, before[j - 2]! + 1);
      next.push(least);
    }
    before = row;
    row = next;
  }
  return Math.min(...row) <= max;
}

/** As `hasWords`, but a word may also be like the start of a word of the texts. */
function hasSimilarWords(words: readonly string[], entry: Findable): boolean {
  const parts = entry.texts.flatMap((text) => plain(text ?? "").split(/[^\p{L}\p{N}]+/u));
  return words.every((word) => {
    if (hasWords([word], entry)) return true;
    const max = typosIn(word);
    return max > 0 && parts.some((part) => startsNearly(word, part, max));
  });
}

/**
 * Examples of what to type, from a board's own work items: an id, another one's title, a person. Nothing made up: a
 * missing kind is left out, and so is one too short to search.
 */
export function searchExamples(
  items: readonly { id: number; title: string; person?: string | undefined }[],
): string[] {
  const first = items[0];
  if (!first) return [];
  const person = items.find((item) => item.person)?.person;
  return [`#${String(first.id)}`, (items[1] ?? first).title, person ?? ""].filter(isSearch);
}

/** Whether the text is long enough to search. */
export const isSearch = (query: string): boolean => searchWords(query, MIN_QUERY).length > 0;

/**
 * Matches what has every word typed. Only when none of `entries` does, similar words match too. `entries` is all the
 * board holds, drawn or not and whatever is filtered: a word that is there is no typo. Undefined: no search.
 */
export function searchFor(query: string, entries: Iterable<Findable>): Search | undefined {
  const words = searchWords(query, MIN_QUERY);
  if (!words.length) return undefined;
  const all = [...entries];
  const exact = all.some((entry) => hasWords(words, entry));
  const similar = !exact && all.some((entry) => hasSimilarWords(words, entry));
  const has = similar ? hasSimilarWords : hasWords;
  return { matches: (entry) => has(words, entry), similar };
}
