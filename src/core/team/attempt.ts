import type { Person, TeamChoice } from "./people";

// The attempt key (015 FR-007): one string for everything that makes the team data worth
// loading again. Every whole-team view derives the same key, so two tabs never load twice, and
// a failed attempt is repeated only when the key changes or Retry is pressed.

export interface AttemptInput {
  /** A number that changes when the user's own data was loaded again. */
  userRevision: number;
  people: readonly Person[];
  teams: readonly TeamChoice[];
  /** The chosen iterations' ids. */
  iterations: readonly string[];
  /** How many times Refresh (or Retry) was pressed. */
  refresh: number;
}

/** FNV-1a, 32 bits: short and stable, no crypto needed. */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

const sorted = (lines: string[]): string => lines.sort().join("\n");

export function attemptKey(input: AttemptInput): string {
  const people = sorted(
    input.people.map((p) => `${p.id.toLowerCase()}|${p.name}|${p.uniqueName ?? ""}`),
  );
  const teams = sorted(input.teams.map((t) => `${t.id.toLowerCase()}|${t.projectId}`));
  const iterations = [...input.iterations].sort().join(",");
  return [input.userRevision, hash(people), hash(teams), hash(iterations), input.refresh].join(":");
}

/**
 * What of the user's own list decides whether the team data is worth loading again: the ids and
 * revisions of its cards. A cycle that changed nothing gives the same fingerprint, whatever its
 * `asOf`, so the sidebar's timer never reloads the team (FR-007).
 */
export function listFingerprint(cards: readonly { id: number; rev?: number }[]): string {
  return cards
    .map((c) => `${c.id}@${c.rev ?? ""}`)
    .sort()
    .join(",");
}
