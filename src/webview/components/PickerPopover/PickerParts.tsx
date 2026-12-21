import type { ReactNode } from "react";
import { Badge } from "../Badge/Badge.tsx";
import { cx } from "../cx.ts";
import { CheckboxField } from "../Field/ChoiceFields.tsx";
import { Skeleton } from "../Skeleton/Skeleton.tsx";
import s from "./PickerPopover.module.css";

export interface PickerGroupProps {
  /** The title in mono caps. */
  title: ReactNode;
  /** A count pill after the title. */
  count?: number;
  /** Makes the group a named `role="group"`. */
  label?: string;
  /** A hairline above it (a group that follows another). */
  separated?: boolean;
  busy?: boolean;
  children?: ReactNode;
}

/** A titled run of rows; the title stays at the top of the list while its rows scroll. */
export function PickerGroup({ title, count, label, separated, busy, children }: PickerGroupProps) {
  return (
    <div
      className={cx(s.group, separated && s.separated)}
      {...(label ? { role: "group", "aria-label": label } : {})}
      aria-busy={busy || undefined}
    >
      <span className={s.title}>
        <span>{title}</span>
        {count !== undefined && (
          <Badge tone="count" size="sm">
            {count}
          </Badge>
        )}
      </span>
      {children}
    </div>
  );
}

export interface PickerRowProps {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  /** The name, drawn as text (use `Marked` for typed words). */
  name: ReactNode;
  /** A glyph, tile or avatar before the name. It is decoration (`aria-hidden`). */
  leading?: ReactNode;
  /** Text after the name (dates, "N members", a sign-in name). */
  trailing?: ReactNode;
  trailingTitle?: string;
  /** Ticked and fixed: the row cannot be changed. */
  locked?: boolean;
  title?: string;
  /** Extra look of the trailing text. */
  emphasis?: "now" | "past";
}

/** One checkbox row, one height: the box, an optional leading visual, the name, trailing text. */
export function PickerRow({
  checked,
  onCheckedChange,
  name,
  leading,
  trailing,
  trailingTitle,
  locked,
  title,
  emphasis,
}: PickerRowProps) {
  return (
    <CheckboxField
      className={cx(s.row, locked && s.locked)}
      checked={checked}
      disabled={locked}
      title={title}
      onCheckedChange={onCheckedChange}
      label={
        <>
          {leading && (
            <span className={s.lead} aria-hidden="true">
              {leading}
            </span>
          )}
          <span className={s.name}>{name}</span>
          {trailing && (
            <span
              className={cx(s.trail, emphasis === "now" && s.now, emphasis === "past" && s.past)}
              title={trailingTitle}
            >
              {trailing}
            </span>
          )}
        </>
      }
    />
  );
}

/** A hairline between runs of rows inside one group. */
export function PickerSeparator() {
  return <span className={s.sep} />;
}

/** Placeholder rows while the list is read: the lines are 62, 48 and 70 % wide, in turn. */
export function PickerSkeleton({ rows }: { rows: number }) {
  const widths = ["62%", "48%", "70%"];
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className={cx(s.row, s.skeleton)} aria-hidden="true">
          <Skeleton width="var(--space-3)" height="var(--space-3)" />
          <Skeleton width="var(--avatar-md)" height="var(--avatar-md)" shape="circle" />
          <Skeleton
            width={widths[i % widths.length] ?? "62%"}
            height="var(--space-3)"
            shape="circle"
          />
        </span>
      ))}
    </>
  );
}
