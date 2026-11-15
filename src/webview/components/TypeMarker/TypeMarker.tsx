import { cx } from "../cx.ts";
import { TypeGlyph } from "../icons.tsx";
import type { TypeInfo } from "../types.ts";
import s from "./TypeMarker.module.css";

export interface TypeMarkerProps {
  type: TypeInfo;
  size?: "sm" | "md";
}

export function TypeMarker({ type, size = "md" }: TypeMarkerProps) {
  return (
    <span
      className={cx(s.root, s[size])}
      style={{ ["--type" as string]: type.color }}
      title={type.name}
      role="img"
      aria-label={type.name}
    >
      <TypeGlyph icon={type.icon} />
    </span>
  );
}
