import * as RadixPopover from "@radix-ui/react-popover";
import { useCallback, useState } from "react";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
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
 * settings pages. A Radix popover (already a dependency; no dropdown menu is installed) with
 * `role="menu"` items, arrow keys and Escape.
 */
export function TeamLinksMenu({ teamName, items, open: forced }: TeamLinksMenuProps) {
  const [open, setOpen] = useState(false);
  // The card is portalled: its tokens come from the nearest themed ancestor (Storybook), else the body.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  const anchor = useCallback(
    (el: HTMLElement | null) => setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null),
    [],
  );
  const shown = forced ?? open;
  return (
    <RadixPopover.Root open={shown} onOpenChange={setOpen}>
      <RadixPopover.Trigger asChild>
        <span ref={anchor} className={s.trigger} data-open={shown || undefined}>
          <Button
            variant="icon"
            compact
            icon="more"
            label={`${teamName} actions`}
            expanded={shown}
          />
        </span>
      </RadixPopover.Trigger>
      <RadixPopover.Portal {...(themed ? { container: themed } : {})}>
        <RadixPopover.Content
          className={s.menu}
          role="menu"
          align="end"
          sideOffset={4}
          collisionPadding={8}
          onKeyDown={(e) => {
            const nodes = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")];
            const at = nodes.indexOf(document.activeElement as HTMLElement);
            if (e.key === "ArrowDown") nodes[(at + 1) % nodes.length]?.focus();
            else if (e.key === "ArrowUp") nodes[(at - 1 + nodes.length) % nodes.length]?.focus();
            else return;
            e.preventDefault();
          }}
        >
          {items.map((it) => (
            <button
              key={it.text}
              type="button"
              role="menuitem"
              className={s.item}
              onClick={() => {
                setOpen(false);
                it.onPick();
              }}
            >
              <Glyph name="external" size={14} />
              <span className={s.text}>{it.text}</span>
            </button>
          ))}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
