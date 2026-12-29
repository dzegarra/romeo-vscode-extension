import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react";
import { Button as KitButton } from "../ui/button/button.tsx";
import type { ButtonSize, ButtonVariant } from "../ui/button/variants.ts";
import { cn } from "../../lib/cn.ts";
import { Glyph, type GlyphName } from "../icons.tsx";

/** DOM attributes passed through (popup triggers, `onPointerDown`, `data-*`…); never style. */
type PassThrough = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  | "className"
  | "style"
  | "type"
  | "color"
  | "onClick"
  | "title"
  | "disabled"
  | "tabIndex"
  | "children"
>;

export interface ButtonProps extends PassThrough {
  ref?: Ref<HTMLButtonElement>;
  /** `warning` (solid amber) is only for the way out of a mode. `raw` is a bare control (a disclosure, a name) with the focus ring only. */
  variant?: "primary" | "secondary" | "warning" | "ghost" | "link" | "icon" | "raw";
  block?: boolean;
  /** The compact size (xs, 24 px); the default is sm, 32 px. For `link` and `raw` it is the text size. */
  compact?: boolean;
  /** `link` or `raw` in the middle of a line of text: no box, the text's own size. */
  inline?: boolean;
  icon?: GlyphName;
  /** Required for `variant="icon"`: the accessible name and the tooltip. Other variants may set it too. */
  label?: string;
  focused?: boolean;
  /** A button that opens a popover: sets `aria-expanded` and draws it on while open. */
  expanded?: boolean;
  /** A toggle that is on: sets `aria-pressed` and draws it on (blue tint). */
  pressed?: boolean;
  /** A fold toggle: sets `aria-expanded` only, with no on look. */
  folds?: "open" | "closed";
  /** The id of the region it opens (`aria-controls`). */
  controls?: string;
  disabled?: boolean;
  /**
   * A job is running. Icon variant: the glyph turns in link colour, the name becomes `busyLabel`
   * (default: `label` + "…"), the button is `aria-disabled` (it keeps focus) and ignores presses.
   * When it ends the glyph finishes its turn, then rests. Other variants show the kit's spinner.
   */
  busy?: boolean;
  /** The accessible name and tooltip while `busy`, e.g. "Refreshing…". */
  busyLabel?: string;
  tabIndex?: number;
  /** A tooltip for a text button with no `label` (the accessible name stays its text). */
  title?: string;
  /** The kind of popup it opens (`aria-haspopup`), with `expanded`. */
  haspopup?: "menu" | "listbox" | "dialog" | "true";
  /** The `aria-label` when it differs from the visible text. */
  ariaLabel?: string;
  /** Test hook. */
  testId?: string;
  children?: ReactNode;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
}

const KIT_VARIANT: Record<NonNullable<ButtonProps["variant"]>, ButtonVariant> = {
  primary: "default",
  secondary: "outline",
  warning: "warning",
  ghost: "ghost",
  link: "link",
  icon: "ghost",
  raw: "raw",
};

// Muted text that lights up on hover, on the hover fill of our tokens (board: ghost, icon).
const GHOST = "text-muted-foreground hover:bg-raised-hover hover:text-foreground";
// On: the blue tint of the approved toggles; the same fill for pressed and expanded.
const ON = "bg-accent-soft border-accent-line text-foreground hover:bg-accent-soft";
const FOCUSED = "ring-2 ring-ring ring-offset-2 ring-offset-background";

export function Button({
  variant = "secondary",
  block,
  compact,
  inline,
  icon,
  label,
  focused,
  expanded,
  pressed,
  folds,
  controls,
  disabled,
  busy,
  busyLabel,
  tabIndex,
  title,
  haspopup,
  ariaLabel,
  testId,
  children,
  onClick,
  ...rest
}: ButtonProps) {
  // The glyph keeps turning after `busy` ends, until the turn it is in is done.
  const [turning, setTurning] = useState(false);
  useEffect(() => {
    if (busy) setTurning(true);
  }, [busy]);
  const isIcon = variant === "icon";
  const mark = useRef<HTMLSpanElement>(null);
  // An icon button keeps its own glyph while busy, so it does not use the kit's `loading` face (the
  // kit does not take a ref, hence the hidden marker): it says "busy" itself, and stays focusable (aria-disabled, not disabled).
  useEffect(() => {
    const el = mark.current?.closest("button");
    if (!el || !isIcon) return;
    if (busy) {
      el.setAttribute("aria-disabled", "true");
      el.setAttribute("aria-busy", "true");
    } else {
      el.removeAttribute("aria-disabled");
      el.removeAttribute("aria-busy");
    }
  }, [busy, isIcon]);
  const name = busy ? (busyLabel ?? `${label ?? ""}…`) : label;
  const size: ButtonSize = isIcon
    ? compact
      ? "icon-xs"
      : "icon-sm"
    : variant === "raw" || (variant === "link" && inline)
      ? "sm"
      : variant === "link" || compact
        ? "xs"
        : "sm";
  const on = expanded || pressed;
  const glyphSize = compact || variant === "link" ? 12 : 14;
  return (
    <KitButton
      variant={KIT_VARIANT[variant]}
      size={size}
      className={cn(
        variant === "ghost" || isIcon ? GHOST : undefined,
        // One disabled look for every variant (the Buttons board): dimmed, no underline.
        "disabled:opacity-50 disabled:no-underline",
        variant === "link" && "text-link",

        variant === "link" && inline && "h-auto rounded-none border-0 p-0 text-[length:inherit]",
        on && ON,
        busy && isIcon && "cursor-progress bg-transparent text-link hover:bg-transparent",
        focused && FOCUSED,
        block && "w-full",
      )}
      loading={busy && !isIcon}
      // The kit always renders the busy face: an empty label keeps it out of the button's text.
      loadingLabel={busy && !isIcon ? (busyLabel ?? (label ? `${label}…` : "Loading…")) : ""}
      aria-label={isIcon || label ? name : ariaLabel}
      title={isIcon || label ? name : title}
      aria-haspopup={haspopup}
      data-testid={testId}
      aria-pressed={pressed}
      aria-expanded={expanded ?? (folds === undefined ? undefined : folds === "open")}
      aria-controls={controls}
      // After the named attributes: a menu trigger's aria-expanded and aria-haspopup come in here.
      {...rest}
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
          className={
            turning ? "motion-safe:animate-[spin_0.9s_linear_infinite] text-link" : undefined
          }
          size={glyphSize}
        />
      )}
      {children}
      {isIcon && <span ref={mark} hidden />}
    </KitButton>
  );
}
