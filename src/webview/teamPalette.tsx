import { createContext, useContext, type ReactNode } from "react";
import { teamPaint, type TeamPalette } from "../core/cards/teamColors.ts";

// The page's side of the one team palette: the host posts it with the state and each page puts it
// here, so a team has the same colour in every badge, lane and axis of the page.

const TeamPaletteContext = createContext<TeamPalette | undefined>(undefined);

/** Gives the components below the host's team palette (undefined: every team falls back to its hash). */
export function TeamPaletteProvider({
  palette,
  children,
}: {
  palette: TeamPalette | undefined;
  children: ReactNode;
}) {
  return <TeamPaletteContext.Provider value={palette}>{children}</TeamPaletteContext.Provider>;
}

/** The palette's own entry for a team; undefined when the page has no palette or the team is not in it. */
export function useTeamEntry(name: string): { colour: number; override?: string } | undefined {
  return useContext(TeamPaletteContext)?.[name.trim().toLowerCase()];
}

/** The colour of a team: its palette entry (index and the user's colour), else the one its name gives. */
export function useTeamPaint(name: string): { colour: number; override?: string } {
  return teamPaint(name, useContext(TeamPaletteContext));
}
