// The scope of the whole-team views (015 FR-001): the user's own work, or the work of the
// chosen people too. One choice kept per user and shared by the timeline and the Track board.

export type Scope = "mine" | "team";

/** The `globalState` key of the choice. */
export const SCOPE_KEY = "romeo-azdo.team.scope";

export function parseScope(raw: unknown): Scope {
  return raw === "team" ? "team" : "mine";
}
