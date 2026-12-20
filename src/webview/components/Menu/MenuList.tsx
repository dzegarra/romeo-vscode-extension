import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { menu } from "../../lib/menu.ts";

/** The menu surface drawn in the flow (no popover): a filtered list that opens under its row. */
export function MenuList({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(menu({ size: "sm" }).surface(), "flex flex-col", className)}
    >
      {children}
    </div>
  );
}

export interface MenuListItemProps {
  /** A muted hint after the text ("used"); the row still picks. */
  hint?: string;
  /** The value's own face: mono, for field and tag names. */
  mono?: boolean;
  onSelect: () => void;
  children: ReactNode;
}

/** A row of a `MenuList`: the sm menu row (28 px) on its own button. */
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
