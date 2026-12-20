import { useState } from "react";
import { TextField } from "../TextField/TextField.tsx";
import s from "./EstimateCard.module.css";

export interface EstimateCardProps {
  /** What the item has now; none: the field is empty. */
  value?: number | undefined;
  /** The field's name from the process ("Story Points"), the label. */
  label?: string;
  /** What the owner typed before (a story starts with it): starts the input instead of `value`. */
  draft?: string;
  /** The write is on its way: the input is locked. */
  writing?: boolean;
  /** Enter on a valid number writes it; on an empty input it removes the estimate. */
  onWrite?: (value: number | undefined) => void;
  /** Esc, or a click away: nothing is written. */
  onCancel?: () => void;
}

const text = (value: number | undefined): string =>
  value === undefined ? "" : String(Math.round(value * 100) / 100);

/** Empty is "remove"; a number from 0 up is a value; anything else is invalid. */
export function parseEstimate(
  raw: string,
): { ok: true; value: number | undefined } | { ok: false } {
  const t = raw.trim().replace(",", ".");
  if (t === "") return { ok: true, value: undefined };
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? { ok: true, value: n } : { ok: false };
}

/**
 * The small editor of a card's estimate (035/US6): one number, Enter writes the team's estimate field, Esc closes. The
 * caller places it (a popover or inline).
 */
export function EstimateCard({
  value,
  label = "Estimate",
  draft,
  writing = false,
  onWrite,
  onCancel,
}: EstimateCardProps) {
  const [raw, setRaw] = useState(draft ?? text(value));
  const parsed = parseEstimate(raw);
  const invalid = !parsed.ok;
  const removing = parsed.ok && parsed.value === undefined && value !== undefined;
  const hint = invalid
    ? "Type a number, 0 or more."
    : writing
      ? "Writing…"
      : removing
        ? "Enter removes the estimate · Esc cancels"
        : "Enter writes · Esc cancels";
  return (
    <div className={s.root}>
      <TextField
        label={label}
        compact
        inputMode="decimal"
        autoFocus
        value={raw}
        placeholder="none"
        disabled={writing}
        hint={invalid ? undefined : hint}
        error={invalid ? hint : undefined}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => setRaw(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onCancel?.();
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (parsed.ok && !writing) onWrite?.(parsed.value);
          }
        }}
      />
    </div>
  );
}
