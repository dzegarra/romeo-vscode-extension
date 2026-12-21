import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { menu } from "../../lib/menu.ts";

export interface MenuListItemProps {
  /** A muted hint after the text ("used"); the row still picks. */
  hint?: string;
  /** The value's own face: mono, for field and tag names. */
  mono?: boolean;
  onSelect: () => void;
  children: ReactNode;
}

/** A row of a filtered list in a popover: the sm menu row (28 px) on its own button. */
export function MenuListItem({ hint, mono, onSelect, children }: MenuListItemProps) {
  return (
    <button
      type="button"
      className={cn(
        menu().item(),
        "border-0 bg-transparent rounded-sm py-1.5 text-xs hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.08]",
        mono && "font-mono",
      )}
      onClick={onSelect}
    >
      <span className="min-w-0 truncate">{children}</span>
      {hint ? (
        <span className="ml-auto shrink-0 font-sans text-muted-foreground">{hint}</span>
      ) : null}
    </button>
  );
}
