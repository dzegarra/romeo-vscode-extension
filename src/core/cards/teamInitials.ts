// The badge of a team: initials and a colour taken from the name (018 FR-006). Ported from the old
// project's team/teamView.ts (teamBadge, avatarColour); two followed teams with the same initials get
// one more letter of the last word of their names instead of a counter. The colour is an index into
// the six-colour palette, so a stylesheet picks the token and the code holds no literal. Pure.

/** The colours of the palette: `colour` is 0 to `TEAM_COLOURS - 1`. */
export const TEAM_COLOURS = 6;

export interface TeamInitials {
  initials: string;
  colour: number;
}

const wordsOf = (name: string): string[] =>
  name
    .replace(/\bteam\b/gi, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** The first letters of the words, three at most ("Mobile Apps" -> "MA"); one word: its first three
 * letters ("Checkout" -> "CHE"). A word "Team" is dropped (the board "Cards (spec 018)"). */
export function teamInitials(name: string): string {
  const words = wordsOf(name);
  const [first] = words;
  if (!first) return name.trim().slice(0, 3).toUpperCase();
  if (words.length === 1) return first.slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase();
}

/** A stable palette index (0 to 5) from the name; the case of the name does not change it. */
export function teamColour(name: string): number {
  let hash = 0;
  for (const letter of name.toLowerCase()) hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) % 9973;
  return hash % TEAM_COLOURS;
}

/**
 * The badges of the followed teams, by name. Teams that would share initials each get one more letter
 * of the last word of their name (the next one not used yet), until they differ.
 */
export function teamBadges(names: readonly string[]): Map<string, TeamInitials> {
  const unique = [...new Set(names)];
  const initials = new Map(unique.map((n) => [n, teamInitials(n)]));
  const spare = new Map(
    unique.map((n) => {
      const words = wordsOf(n);
      const last = words.at(-1) ?? "";
      return [n, last.slice(words.length === 1 ? 3 : 1).split("")];
    }),
  );
  const clashing = () => {
    const seen = new Map<string, string[]>();
    for (const n of unique) seen.set(initials.get(n)!, [...(seen.get(initials.get(n)!) ?? []), n]);
    return [...seen.values()].filter((g) => g.length > 1);
  };
  for (let guard = 0; guard < 8; guard++) {
    const groups = clashing();
    if (groups.length === 0) break;
    let moved = false;
    for (const group of groups)
      for (const n of group) {
        const letter = spare.get(n)?.shift();
        if (letter !== undefined) {
          initials.set(n, initials.get(n)! + letter.toUpperCase());
          moved = true;
        }
      }
    if (!moved) break;
  }
  return new Map(unique.map((n) => [n, { initials: initials.get(n)!, colour: teamColour(n) }]));
}
