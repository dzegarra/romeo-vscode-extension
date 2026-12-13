import type { CSSProperties } from "react";
import { teamColour, teamInitials } from "../../../core/cards/teamInitials.ts";
import { cx } from "../cx.ts";
import { useTeamEntry } from "../../teamPalette.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import s from "./TeamBadge.module.css";

export interface TeamBadgeProps {
  /** The full name of the team: the tooltip, and the source of the initials and the colour. */
  name: string;
  /** The letters to show (`teamBadges` adds a letter when two followed teams share initials). */
  initials?: string;
  /** The palette index, 0 to 15 (`TEAM_COLOURS`); by default taken from the name. */
  colour?: number;
  /** A `#rrggbb` the user set (`romeo-azdo.teams.colors`): replaces the palette colour. */
  override?: string;
  /** As high as a RefBadge: `md` 20 px, `sm` 16 px. */
  size?: "sm" | "md";
  /** Draws the tooltip open (stories, canvas). */
  open?: boolean;
  /** Its own "Team: …" tooltip; off where a larger tooltip already names the team. Default on. */
  hint?: boolean;
}

/** The team of a work item or a pull request: its initials on a colour taken from its name. */
export function TeamBadge({
  name,
  initials,
  colour,
  override,
  size = "md",
  open,
  hint = true,
}: TeamBadgeProps) {
  // The page's palette first (one colour per team in every view), then the props, then the name's hash.
  const entry = useTeamEntry(name);
  const index = entry?.colour ?? colour ?? teamColour(name);
  const chosen = override ?? entry?.override;
  // The one runtime value: the user's own colour, set as the badge's colour variable.
  const style = chosen ? ({ "--t": chosen } as CSSProperties) : undefined;
  const text = `Team: ${name}`;
  const badge = (
    <span
      className={cx(s.root, s[size], s[`c${index}`])}
      style={style}
      role="img"
      aria-label={text}
    >
      {initials ?? teamInitials(name)}
    </span>
  );
  return hint ? (
    <Hint text={text} {...(open ? { open } : {})}>
      {badge}
    </Hint>
  ) : (
    badge
  );
}
