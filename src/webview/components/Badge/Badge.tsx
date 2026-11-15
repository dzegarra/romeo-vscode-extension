import type { ReactNode } from "react";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import s from "./Badge.module.css";

export interface BadgeProps {
  tone?: "neutral" | "accent" | "count";
  icon?: GlyphName;
  children?: ReactNode;
}

export function Badge({ tone = "neutral", icon, children }: BadgeProps) {
  return (
    <span className={cx(s.root, s[tone])}>
      {icon && <Glyph name={icon} size={11} />}
      {children}
    </span>
  );
}
