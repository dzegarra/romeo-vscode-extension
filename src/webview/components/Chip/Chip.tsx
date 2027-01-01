import type { CSSProperties, ReactNode } from "react";
import { Badge as KitBadge } from "../ui/badge/badge.tsx";
import { Button as KitButton } from "../ui/button/button.tsx";
import { cn } from "../../lib/cn.ts";
import { Glyph } from "../icons.tsx";

export interface ChipProps {
  label: string;
  /** A number after the label (the cards that have this value). */
  count?: number;
  /** The colour of the chip (a `#rrggbb`, or a colour token); default muted. */
  color?: string;
  /** A dot in the chip's colour before the label. */
  dot?: boolean;
  /** Anything else before the label (a glyph, a swatch); it fades when the chip is off. */
  lead?: ReactNode;
  /** Anything after the label (the badges of a filter); it fades when the chip is off. */
  trail?: ReactNode;
  /** A toggle that is off: dashed, label struck, the dot hollow. */
  off?: boolean;
  /** Makes the whole chip one button (a toggle or an opener). */
  onClick?: () => void;
  /** Adds the x button (a removable value). */
  onRemove?: () => void;
  /** The accessible name of the x button; default "Remove <label>". */
  removeLabel?: string;
  /** For a toggle: `aria-pressed`. */
  pressed?: boolean;
  disabled?: boolean;
  /** Draws the focus ring (stories). */
  focused?: boolean;
  title?: string;
  "aria-label"?: string;
}

/**
 * A value you can toggle, open or remove (FR-004): a baby-ui Badge (radius-full, a soft fill of its
 * colour) with the label as a button and, when removable, a ghost button for the x. A Badge is never
 * interactive; the Chip is.
 */
export function Chip({
  label,
  count,
  color,
  dot,
  lead,
  trail,
  off,
  onClick,
  onRemove,
  removeLabel,
  pressed,
  disabled,
  focused,
  title,
  "aria-label": ariaLabel,
}: ChipProps) {
  const live = !!onClick && !disabled;
  const body = (
    <>
      {dot ? (
        <span
          aria-hidden="true"
          className={cn(
            "size-2 shrink-0 rounded-full bg-(--tone)",
            off && "bg-transparent shadow-[inset_0_0_0_1.5px_var(--tone)]",
          )}
        />
      ) : null}
      {lead ? (
        <span className={cn("inline-flex shrink-0", off && "opacity-40 grayscale")}>{lead}</span>
      ) : null}
      <span className={cn("min-w-0 truncate", off && "line-through")} title={title ?? label}>
        {label}
      </span>
      {trail ? (
        <span
          className={cn("inline-flex shrink-0 items-center gap-1", off && "opacity-40 grayscale")}
        >
          {trail}
        </span>
      ) : null}
      {count === undefined ? null : <span className="text-fg-muted">{count}</span>}
    </>
  );
  const face = cn("inline-flex min-w-0 items-center gap-1 pl-1.5", onRemove ? "pr-1" : "pr-2");
  return (
    <KitBadge
      variant="outline"
      size="sm"
      title={title}
      style={color ? ({ "--tone": color } as CSSProperties) : undefined}
      className={cn(
        "group h-5 max-w-full gap-0 rounded-full p-0 text-[length:var(--text-badge-size)] leading-[var(--text-badge-line)] tracking-[var(--text-badge--letter-spacing)] text-fg [--tone:var(--fg-muted)]",
        "border-[color-mix(in_oklab,var(--tone)_55%,transparent)] bg-[color-mix(in_oklab,var(--tone)_14%,transparent)]",
        live &&
          "hover:border-[color-mix(in_oklab,var(--tone)_85%,transparent)] hover:bg-[color-mix(in_oklab,var(--tone)_22%,transparent)]",
        off && "border-dashed border-hairline-strong bg-transparent text-fg-muted",
        off && live && "hover:border-hairline-strong hover:bg-raised-hover",
        disabled && "pointer-events-none opacity-45",
        (focused || undefined) && "outline-2 outline-offset-1 outline-ring",
        "has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-offset-1 has-[button:focus-visible]:outline-ring",
      )}
    >
      {onClick ? (
        <button
          type="button"
          className={cn(face, "h-full cursor-pointer rounded-full outline-none")}
          aria-pressed={pressed}
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={onClick}
        >
          {body}
        </button>
      ) : (
        <span className={face} aria-label={ariaLabel}>
          {body}
        </span>
      )}
      {onRemove ? (
        <KitButton
          variant="ghost"
          size="icon-xs"
          className="mr-0.5 size-4 rounded-full text-fg-muted hover:bg-fg/15 hover:text-fg [&_svg]:size-2.5"
          aria-label={removeLabel ?? `Remove ${label}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <Glyph name="x" size={10} />
        </KitButton>
      ) : null}
    </KitBadge>
  );
}
