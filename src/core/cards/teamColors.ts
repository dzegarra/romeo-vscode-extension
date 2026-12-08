import { teamColour, teamColours } from "./teamInitials";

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

/**
 * One palette for every view: the followed teams of the project get distinct colour indexes
 * (`teamColours`), and the user's colours ride along. Keyed by lower-case name; a plain object, since
 * the host posts it to the webviews.
 */
export type TeamPalette = Readonly<Record<string, { colour: number; override?: string }>>;

export function buildTeamPalette(followed: readonly string[], overrides: TeamColors): TeamPalette {
  const out: Record<string, { colour: number; override?: string }> = {};
  for (const [name, colour] of teamColours(followed)) out[name.toLowerCase()] = { colour };
  for (const [name, override] of overrides)
    out[name] = { colour: out[name]?.colour ?? teamColour(name), override };
  return out;
}

/** The colour of a team: its palette entry, else the one its name gives. */
export function teamPaint(
  name: string,
  palette: TeamPalette | undefined,
): { colour: number; override?: string } {
  return palette?.[name.trim().toLowerCase()] ?? { colour: teamColour(name) };
}
