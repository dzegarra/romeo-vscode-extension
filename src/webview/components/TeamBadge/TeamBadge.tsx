import { teamColour, teamInitials } from "../../../core/cards/teamInitials.ts";
import { cx } from "../cx.ts";
import { Hint } from "../Tooltip/Hint.tsx";
import s from "./TeamBadge.module.css";

export interface TeamBadgeProps {
  /** The full name of the team: the tooltip, and the source of the initials and the colour. */
  name: string;
  /** The letters to show (`teamBadges` adds a letter when two followed teams share initials). */
  initials?: string;
  /** The palette index, 0 to 5 (`TEAM_COLOURS`); by default taken from the name. */
  colour?: number;
  /** As high as a RefBadge: `md` 20 px, `sm` 16 px. */
  size?: "sm" | "md";
  /** Draws the tooltip open (stories, canvas). */
  open?: boolean;
}

/** The team of a work item or a pull request: its initials on a colour taken from its name. */
export function TeamBadge({ name, initials, colour, size = "md", open }: TeamBadgeProps) {
  const index = colour ?? teamColour(name);
  const text = `Team: ${name}`;
  return (
    <Hint text={text} {...(open ? { open } : {})}>
      <span className={cx(s.root, s[size], s[`c${index}`])} role="img" aria-label={text}>
        {initials ?? teamInitials(name)}
      </span>
    </Hint>
  );
}
