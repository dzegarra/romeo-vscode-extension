import type { ComponentProps, MouseEvent, ReactElement, ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu/dropdown-menu.tsx";
import { cn } from "../../lib/cn.ts";
import { Glyph, type GlyphName } from "../icons.tsx";

export interface MenuProps {
  /** The element that opens the menu: a `Button`. The menu takes its aria-expanded and aria-haspopup. */
  trigger: ReactElement;
  /** The trigger is `xs` 24 px (or the menu is in the sidebar): rows are 28 px; default 30 px. */
  compact?: boolean;
  /** Which edge of the trigger the menu lines up with. */
  align?: "start" | "end";
  open?: boolean;
  /** Starts open (stories). */
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The menu's accessible name. */
  label?: string;
  /** Extra classes for the surface (a narrower cap in the sidebar). */
  className?: string;
  children: ReactNode;
}

/** An action menu over baby-ui `dropdown-menu`: opens under its trigger, closes on a pick or Escape. */
export function Menu({
  trigger,
  compact,
  align = "start",
  open,
  defaultOpen,
  onOpenChange,
  label,
  className,
  children,
}: MenuProps) {
  return (
    <DropdownMenu open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent
        size={compact ? "sm" : "default"}
        align={align}
        aria-label={label}
        className={cn(
          "max-w-[min(calc(100vw-var(--space-4)),var(--overlay))] outline-none",
          className,
        )}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The accent-soft fill of a row that reports a state (Checked out, a task's current state). */
const STATE = "bg-accent-soft";

export interface MenuItemProps {
  /** A glyph before the text. */
  icon?: GlyphName;
  /** Anything before the text instead of a glyph (a state ring). */
  lead?: ReactNode;
  /** A muted mark after the text (an external-link glyph, "used", a check). */
  end?: ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  /** The row reports a state: the accent-soft fill. */
  state?: boolean;
  title?: string;
  testId?: string;
  onSelect?: (event: MouseEvent<HTMLElement>) => void;
  children: ReactNode;
}

export function MenuItem({
  icon,
  lead,
  end,
  destructive,
  disabled,
  state,
  title,
  testId,
  onSelect,
  children,
}: MenuItemProps) {
  return (
    <DropdownMenuItem
      destructive={destructive}
      disabled={disabled}
      title={title}
      data-testid={testId}
      className={cn(state && STATE)}
      onClick={onSelect}
    >
      {lead ?? (icon ? <Glyph name={icon} /> : null)}
      <span className="min-w-0 truncate">{children}</span>
      {end ? <span className="ml-auto shrink-0 text-muted-foreground">{end}</span> : null}
    </DropdownMenuItem>
  );
}

export interface MenuCheckItemProps extends Omit<MenuItemProps, "icon" | "lead" | "end"> {
  checked: boolean;
}

/** A choice: the kit's drawn check at the start of the checked row; every row of the menu is inset. */
export function MenuCheckItem({
  checked,
  disabled,
  state,
  title,
  testId,
  onSelect,
  children,
}: MenuCheckItemProps) {
  return (
    <DropdownMenuCheckboxItem
      checked={checked}
      closeOnClick
      disabled={disabled}
      title={title}
      data-testid={testId}
      className={cn(state && STATE)}
      onClick={onSelect as ComponentProps<typeof DropdownMenuCheckboxItem>["onClick"]}
    >
      <span className="min-w-0 truncate">{children}</span>
    </DropdownMenuCheckboxItem>
  );
}

/** A small caption over a group of rows. */
export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <DropdownMenuLabel className="text-caption tracking-wide uppercase">
      {children}
    </DropdownMenuLabel>
  );
}

export function MenuSeparator() {
  return <DropdownMenuSeparator />;
}
