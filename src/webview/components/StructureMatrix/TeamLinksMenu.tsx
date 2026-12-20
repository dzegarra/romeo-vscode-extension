import { useState } from "react";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Menu, MenuItem } from "../Menu/Menu.tsx";
import s from "./TeamLinksMenu.module.css";

export interface TeamLinksMenuItem {
  /** The words of the item ("Open team iterations in Azure DevOps"). */
  text: string;
  onPick: () => void;
}

export interface TeamLinksMenuProps {
  /** The team the "…" button belongs to (its accessible name). */
  teamName: string;
  items: readonly TeamLinksMenuItem[];
  /** Draws the menu open and keeps it (stories). */
  open?: boolean;
}

/**
 * The "…" menu of a team header in `StructureMatrix` (049 FR-014): the links to the team's
 * settings pages, in a compact `Menu` (components/Menu); the external glyph ends each row.
 */
export function TeamLinksMenu({ teamName, items, open: forced }: TeamLinksMenuProps) {
  const [open, setOpen] = useState(false);
  const shown = forced ?? open;
  return (
    <span className={s.trigger} data-open={shown || undefined}>
      <Menu
        compact
        align="end"
        open={shown}
        onOpenChange={setOpen}
        trigger={
          <Button
            variant="icon"
            compact
            icon="more"
            label={`${teamName} actions`}
            expanded={shown}
            haspopup="menu"
          />
        }
      >
        {items.map((it) => (
          <MenuItem key={it.text} end={<Glyph name="external" size={12} />} onSelect={it.onPick}>
            {it.text}
          </MenuItem>
        ))}
      </Menu>
    </span>
  );
}
