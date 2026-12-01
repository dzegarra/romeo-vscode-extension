// `romeo-azdo.teams.colors` (018 FR-006): a colour per team name that replaces the palette pick of the
// team badge. Matching is case-insensitive; a value that is not `#rrggbb` is ignored. Pure, 0 requests.

/** Team name (lower case) -> `#rrggbb` (lower case). */
export type TeamColors = ReadonlyMap<string, string>;

const HEX = /^#[0-9a-f]{6}$/i;

export function parseTeamColors(raw: unknown): TeamColors {
  const out = new Map<string, string>();
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return out;
  for (const [name, value] of Object.entries(raw)) {
    if (typeof value === "string" && HEX.test(value.trim()) && name.trim())
      out.set(name.trim().toLowerCase(), value.trim().toLowerCase());
  }
  return out;
}

/** The colour the user set for the team, if any. */
export function teamColorOverride(
  name: string,
  colors: TeamColors | undefined,
): string | undefined {
  return colors?.get(name.trim().toLowerCase());
}
