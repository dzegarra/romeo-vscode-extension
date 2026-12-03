/** The abbreviation of a pull request in a RefBadge. */
export const PR_ABBREV = "PR";

/**
 * Abbreviation of a work item type name (021 FR-005), computed from the name only (constitution I):
 * two or more words give their initials in capitals, one word is kept as given. Empty input gives
 * `undefined`, so the badge shows none. A pull request uses `PR_ABBREV`.
 */
export function refAbbrev(typeName: string | undefined): string | undefined {
  const words = (typeName ?? "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return undefined;
  if (words.length === 1) return words[0];
  return words.map((w) => Array.from(w)[0]!.toUpperCase()).join("");
}
