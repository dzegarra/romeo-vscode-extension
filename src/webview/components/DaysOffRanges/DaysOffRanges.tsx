import { useState } from "react";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import type { DaysOffBeyondRow, DaysOffRow } from "../SharedCapacity/model.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import s from "./DaysOffRanges.module.css";

export interface DaysOffRangesProps {
  /** The person's name: the accessible names. */
  person: string;
  ranges: readonly DaysOffRow[];
  /** Typed parts beyond a team's last sprint (FR-010). */
  beyond?: readonly DaysOffBeyondRow[];
  /** Day to pixels of the board (the same as the person's row). */
  x: (day: Day) => number;
  /** The width of the days area. */
  width: number;
  /** What the adding row says about the typed dates. */
  check?: (range: { start: string; end: string }) => { error?: string; beyond: string[] };
  /** Starts the adding row open with these dates (stories). */
  initialAdding?: { start: string; end: string };
  onAdd?: (range: { start: string; end: string }) => void;
  onRemove?: (index: number) => void;
}

/** The label sits right of the band, or left of the remove button when the band is near the right edge. */
const labelLeft = (right: number, width: number): number =>
  Math.max(4, Math.min(right + 8, width - 330));

/**
 * The days-off rows of an opened person (045 T012, FR-009, FR-010): one row per range, drawn at its dates, with a
 * remove button pinned on the right; a range in one team only is amber. "Add days off" opens a row with two date
 * fields and an outline previewing the range on the axis. Reference: the approved board "Members capacity (045)".
 */
export function DaysOffRanges({
  person,
  ranges,
  beyond = [],
  x,
  width,
  check,
  initialAdding,
  onAdd,
  onRemove,
}: DaysOffRangesProps) {
  const [draft, setDraft] = useState<{ start: string; end: string } | undefined>(initialAdding);
  const a = draft ? parseDay(draft.start) : undefined;
  const b = draft ? parseDay(draft.end) : undefined;
  const verdict = draft && check ? check(draft) : { beyond: [] as string[] };
  const valid = a !== undefined && b !== undefined && verdict.error === undefined;
  const add = (): void => {
    if (!draft || !valid) return;
    onAdd?.(draft);
    setDraft(undefined);
  };
  return (
    <>
      <div className={s.row}>
        <div className={cx(s.lb, s.head)}>
          Days off
          {!draft && (
            <Button variant="mini" icon="plus" onClick={() => setDraft({ start: "", end: "" })}>
              Add
            </Button>
          )}
        </div>
        <div className={s.dy}>
          {ranges.length === 0 && !draft && <span className={s.none}>No days off</span>}
        </div>
      </div>
      {ranges.map((r, i) => {
        const left = x(parseDay(r.start) ?? 0);
        const right = x((parseDay(r.end) ?? 0) + 1);
        return (
          <div key={`${r.start}/${r.end}`} className={s.row}>
            <div className={s.lb} />
            <div className={s.dy}>
              <span className={s.band} style={{ left, width: right - left }} />
              <span className={s.text} style={{ left: labelLeft(right, width) }}>
                {r.text}
                {r.warning && (
                  <span className={s.warn}>
                    {" "}
                    {"⚠"} {r.warning}
                  </span>
                )}
              </span>
              <span className={s.remove}>
                <Button
                  variant="icon"
                  icon="trash"
                  label={`Remove days off ${r.text.split(" · ")[0] ?? ""} of ${person}`}
                  onClick={() => onRemove?.(i)}
                />
              </span>
            </div>
          </div>
        );
      })}
      {beyond.length > 0 && (
        <div className={s.row}>
          <div className={s.lb} />
          <div className={cx(s.dy, s.notes)}>
            {beyond.map((x2) => (
              <span key={x2.team + x2.text} className={s.beyond}>
                {"⚠"} {x2.text} is after {x2.team}&apos;s last sprint: not written
              </span>
            ))}
          </div>
        </div>
      )}
      {draft && (
        <div className={cx(s.row, s.adding)}>
          <div className={s.lb} />
          <div className={s.dy}>
            {valid && x(a) < width && (
              <span
                className={s.outline}
                data-testid="preview"
                style={{ left: x(a), width: Math.max(0, Math.min(x(b + 1), width) - x(a)) }}
              />
            )}
            <span className={s.form}>
              <input
                className={s.input}
                type="date"
                aria-label={`Days off of ${person}: from`}
                aria-invalid={verdict.error ? true : undefined}
                value={draft.start}
                onChange={(e) => setDraft({ ...draft, start: e.target.value })}
              />
              to
              <input
                className={s.input}
                type="date"
                aria-label={`Days off of ${person}: to`}
                aria-invalid={verdict.error ? true : undefined}
                value={draft.end}
                onChange={(e) => setDraft({ ...draft, end: e.target.value })}
              />
              <Button variant="ghost" onClick={() => setDraft(undefined)}>
                Cancel
              </Button>
              <Button variant="secondary" disabled={!valid} onClick={add}>
                Add
              </Button>
            </span>
          </div>
        </div>
      )}
      {draft && (verdict.error || verdict.beyond.length > 0) && (
        <div className={s.row}>
          <div className={s.lb} />
          <div className={cx(s.dy, s.notes)}>
            {verdict.error && (
              <span className={s.error} role="alert">
                {verdict.error}
              </span>
            )}
            {verdict.beyond.map((t) => (
              <span key={t} className={s.beyond}>
                {"⚠"} {t}
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
