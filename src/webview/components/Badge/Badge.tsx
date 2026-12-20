import type { ComponentProps, CSSProperties } from "react";
import { Badge as KitBadge } from "../ui/badge/badge.tsx";
import { cn } from "../../lib/cn.ts";
import { Glyph, type GlyphName } from "../icons.tsx";

export type BadgeTone =
  | "neutral"
  | "accent"
  | "outline"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "count"
  /** The colour is set at run time with `color` (a team, a legend entry). */
  | "color";

export interface BadgeProps extends Omit<ComponentProps<"span">, "color"> {
  tone?: BadgeTone;
  /** `md` 20 px, `sm` 16 px. */
  size?: "md" | "sm";
  /** Text only: no fill, no edge, no padding. */
  ghost?: boolean;
  /** A dashed edge (a draft, an absent value). */
  dashed?: boolean;
  /** `count`: the filled variant (active filters); `color`: filled with its colour (done, merged). */
  solid?: boolean;
  /** The colour of a `color` badge: a `#rrggbb` or a colour token. */
  color?: string;
  icon?: GlyphName;
}

/** The kit's variant closest to each tone; the classes below paint the tone on our tokens. */
const KIT = {
  neutral: "secondary",
  accent: "default",
  outline: "outline",
  info: "info",
  success: "success",
  warning: "warning",
  danger: "destructive",
  count: "secondary",
  color: "outline",
} as const;

const TONE: Record<BadgeTone, string> = {
  neutral: "border-transparent bg-fg/10 text-fg",
  accent: "border-transparent bg-accent-soft text-fg",
  outline: "border-hairline-strong bg-transparent text-fg-muted",
  info: "border-transparent bg-info-soft text-link",
  success: "border-transparent bg-success-soft text-success",
  warning: "border-transparent bg-warning-soft text-warning-fg",
  danger: "border-transparent bg-danger/20 text-[color-mix(in_oklab,var(--danger)_55%,var(--fg))]",
  count: "min-w-5 justify-center rounded-full border-transparent bg-track px-1.5 text-fg",
  color:
    "border-[color-mix(in_oklab,var(--tone)_60%,transparent)] bg-[color-mix(in_oklab,var(--tone)_14%,transparent)] text-fg",
};

/** A ghost badge keeps only the tone's text colour. */
const GHOST: Partial<Record<BadgeTone, string>> = {
  neutral: "text-fg-muted",
  outline: "text-fg-muted",
};

type Look = Pick<BadgeProps, "tone" | "size" | "ghost" | "dashed" | "solid" | "color">;

/** The classes of a badge, for a control that must draw as one (a RefBadge that is a button). */
export function badgeClasses({ tone = "neutral", size = "md", ghost, dashed, solid, color }: Look) {
  const sm = size === "sm";
  return cn(
    "h-5 gap-1 rounded-xs px-1.5 text-[length:var(--text-badge-size)] leading-[var(--text-badge-line)] tracking-[var(--text-badge--letter-spacing)]",
    "[&_svg]:size-3",
    sm &&
      "h-4 gap-0.5 px-1 text-[length:var(--text-badge-sm-size)] leading-[var(--text-badge-sm-line)] [&_svg]:size-2.5",
    TONE[tone],
    tone === "color" && !color && "[--tone:var(--fg-muted)]",
    tone === "color" && solid && "border-transparent bg-(--tone) text-success-fg",
    tone === "count" && sm && "min-w-4 px-1",
    tone === "count" && solid && "bg-brand text-accent-fg",
    ghost && ["border-transparent bg-transparent p-0", GHOST[tone]],
    dashed && "border-dashed",
  );
}

/** The kit variant a tone sits on. */
export const kitVariant = (tone: BadgeTone) => KIT[tone];

/**
 * A label or a number (FR-004). Never interactive: what you can click is a Chip or a Button.
 * Two heights, 20 and 16 px; labels use radius-xs, counts radius-full.
 */
export function Badge({
  tone = "neutral",
  size = "md",
  ghost,
  dashed,
  solid,
  color,
  icon,
  className,
  style,
  children,
  ...rest
}: BadgeProps) {
  return (
    <KitBadge
      variant={KIT[tone]}
      size="sm"
      style={tone === "color" && color ? ({ "--tone": color, ...style } as CSSProperties) : style}
      className={cn(badgeClasses({ tone, size, ghost, dashed, solid, color }), className)}
      {...rest}
    >
      {icon ? <Glyph name={icon} size={size === "sm" ? 10 : 12} /> : null}
      {children}
    </KitBadge>
  );
}
