import { useEffect, useState, type ReactNode } from "react";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import s from "./Button.module.css";

export interface ButtonProps {
  variant?: "primary" | "secondary" | "ghost" | "link" | "icon" | "mini";
  block?: boolean;
  icon?: GlyphName;
  /** Required for `variant="icon"`: the accessible name and the tooltip. A `mini` button may set it too (its text is then not the name). */
  label?: string;
  focused?: boolean;
  /** A button that opens a popover: sets `aria-expanded` and draws it pressed while open. */
  expanded?: boolean;
  /** A fold toggle: sets `aria-expanded` only, with no pressed look. */
  folds?: "open" | "closed";
  /** The id of the region it opens (`aria-controls`). */
  controls?: string;
  disabled?: boolean;
  /**
   * Icon variant: a job is running. The glyph turns in link colour, the name becomes `busyLabel`
   * (default: `label` + "…"), the button is `aria-disabled` (it keeps focus) and ignores presses.
   * When it ends the glyph finishes its turn, then rests.
   */
  busy?: boolean;
  /** The accessible name and tooltip while `busy`, e.g. "Refreshing…". */
  busyLabel?: string;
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
  folds,
  controls,
  disabled,
  busy,
  busyLabel,
  tabIndex,
  children,
  onClick,
}: ButtonProps) {
  // The glyph keeps turning after `busy` ends, until the turn it is in is done.
  const [turning, setTurning] = useState(false);
  useEffect(() => {
    if (busy) setTurning(true);
  }, [busy]);
  const name = busy ? (busyLabel ?? `${label ?? ""}…`) : label;
  return (
    <button
      type="button"
      className={cx(
        s.root,
        s[variant],
        block && s.block,
        focused && s.focused,
        expanded && s.expanded,
        busy && s.busy,
      )}
      aria-label={variant === "icon" || variant === "mini" ? name : undefined}
      title={variant === "icon" || variant === "mini" ? name : undefined}
      aria-expanded={expanded ?? (folds === undefined ? undefined : folds === "open")}
      aria-controls={controls}
      aria-disabled={busy || undefined}
      disabled={disabled}
      tabIndex={tabIndex}
      onClick={busy ? undefined : onClick}
      onAnimationIteration={() => {
        if (!busy) setTurning(false);
      }}
    >
      {icon && (
        <Glyph
          name={icon}
          className={turning ? s.turning : undefined}
          size={variant === "icon" ? 14 : variant === "link" || variant === "mini" ? 12 : 16}
        />
      )}
      {children}
    </button>
  );
}
