import type { ReactNode } from "react";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import s from "./Button.module.css";

export interface ButtonProps {
  variant?: "primary" | "secondary" | "ghost" | "link" | "icon" | "mini";
  block?: boolean;
  icon?: GlyphName;
  /** Required for `variant="icon"`: the accessible name and the tooltip. */
  label?: string;
  focused?: boolean;
  /** A button that opens a popover: sets `aria-expanded` and draws it pressed while open. */
  expanded?: boolean;
  disabled?: boolean;
  tabIndex?: number;
  children?: ReactNode;
  onClick?: () => void;
}

export function Button({
  variant = "secondary",
  block,
  icon,
  label,
  focused,
  expanded,
  disabled,
  tabIndex,
  children,
  onClick,
}: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(s.root, s[variant], block && s.block, focused && s.focused, expanded && s.expanded)}
      aria-label={variant === "icon" ? label : undefined}
      title={variant === "icon" ? label : undefined}
      aria-expanded={expanded}
      disabled={disabled}
      tabIndex={tabIndex}
      onClick={onClick}
    >
      {icon && (
        <Glyph
          name={icon}
          size={variant === "icon" ? 14 : variant === "link" || variant === "mini" ? 12 : 16}
        />
      )}
      {children}
    </button>
  );
}
