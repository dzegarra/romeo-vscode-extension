import type { ReactNode } from "react";
import {
  SplitButton as KitSplitButton,
  SplitButtonAction,
  SplitButtonContent,
  SplitButtonMenu,
  SplitButtonTrigger,
} from "../ui/split-button/split-button.tsx";
import { Button } from "./Button.tsx";
import { Glyph, type GlyphName } from "../icons.tsx";

export interface SplitButtonProps {
  /** `primary` for the next step, `secondary` beside it. */
  variant?: "primary" | "secondary";
  icon?: GlyphName;
  /** The main action's text. */
  children: ReactNode;
  onClick?: () => void;
  /** The alternatives: `MenuItem`s (components/Menu). */
  menu: ReactNode;
  /** The chevron's accessible name. */
  menuLabel?: string;
  /** A job is running: only the busy main button shows (no chevron). */
  busy?: boolean;
  busyLabel?: string;
  disabled?: boolean;
  /** Removes both segments from the tab order (a bar that waits). */
  tabIndex?: number;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  testId?: string;
}

/** A main action with a chevron that opens its alternatives, over baby-ui `split-button` (057 FR-004). */
export function SplitButton({
  variant = "primary",
  icon,
  children,
  onClick,
  menu,
  menuLabel = "More options",
  busy,
  busyLabel,
  disabled,
  tabIndex,
  open,
  defaultOpen,
  onOpenChange,
  testId,
}: SplitButtonProps) {
  if (busy)
    return (
      <Button variant={variant} icon={icon} busy busyLabel={busyLabel} testId={testId}>
        {children}
      </Button>
    );
  return (
    <KitSplitButton
      variant={variant === "primary" ? "default" : "outline"}
      size="sm"
      disabled={disabled}
    >
      <SplitButtonAction onClick={onClick} data-testid={testId} tabIndex={tabIndex}>
        {icon ? <Glyph name={icon} size={14} /> : null}
        {children}
      </SplitButtonAction>
      <SplitButtonMenu open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
        <SplitButtonTrigger aria-label={menuLabel} />
        <SplitButtonContent align="start" sideOffset={4}>
          {menu}
        </SplitButtonContent>
      </SplitButtonMenu>
    </KitSplitButton>
  );
}
