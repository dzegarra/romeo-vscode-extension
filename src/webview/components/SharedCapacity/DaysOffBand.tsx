import { memo, useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { Button } from "../Button/Button.tsx";
import { Hint } from "../Hint/Hint.tsx";
import { TextField } from "../TextField/TextField.tsx";
import { cx } from "../cx.ts";
import { type OffBand, type PersonRow } from "./model.ts";
import s from "./SharedCapacity.module.css";
import { WriteMark } from "./WriteMark.tsx";
import { EditorPopover } from "./EditorPopover.tsx";
import { type WriteState, LOCKED_TEXT } from "./shared.ts";

export const OffBandView = memo(function OffBandView({
  band,
  personId,
  x,
  selected,
  dragging,
  onSelect,
  onEdge,
  locked = false,
  write,
  onRetry,
}: {
  band: OffBand;
  personId: string;
  /** Locked: the band reads as it is and cannot be selected (051/FR-013). */
  locked?: boolean;
  write?: WriteState;
  onRetry?: (() => void) | undefined;
  x: (d: Day) => number;
  selected: boolean;
  dragging: boolean;
  onSelect: (personId: string, index: number | undefined) => void;
  onEdge: (e: PointerEvent<HTMLElement>, personId: string, band: OffBand, start: boolean) => void;
}) {
  const style = { left: x(band.start), width: x(band.end) - x(band.start) };
  const editable = band.index !== undefined && !locked;
  const body = (
    <span
      data-keep
      className={cx(
        s.off,
        band.status === "edited" && s.offEd,
        band.status === "removed" && s.offRm,
        selected && s.offOn,
        dragging && s.offBusy,
      )}
      style={style}
      {...(editable
        ? {
            role: "button",
            tabIndex: 0,
            "aria-label": `Days off ${band.title}`,
            "aria-pressed": selected,
            onClick: () => onSelect(personId, band.index),
            onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(personId, band.index);
              }
            },
          }
        : { role: "img", "aria-label": `Days off ${band.title}`, tabIndex: 0 })}
    >
      {band.end - band.start >= 2 && band.status !== "removed" && (
        <span className={s.offBeach} aria-hidden="true">
          {"🏖️"}
        </span>
      )}
      {write ? (
        <WriteMark write={write} onRetry={onRetry} locked={locked} side="left" />
      ) : (
        band.warning && (
          <Hint text={locked ? `${band.title} · ${LOCKED_TEXT}` : band.title}>
            <i className={s.wi} role="img" aria-label={`Problem: ${band.title}`} tabIndex={0}>
              {"⚠"}
            </i>
          </Hint>
        )
      )}
      {selected && (
        <>
          <i
            data-keep
            className={cx(s.hd, s.hl)}
            aria-hidden
            onPointerDown={(e) => onEdge(e, personId, band, true)}
          />
          <i
            data-keep
            className={cx(s.hd, s.hr)}
            aria-hidden
            onPointerDown={(e) => onEdge(e, personId, band, false)}
          />
        </>
      )}
    </span>
  );
  return body;
});

/** The small editor of a clicked days-off band: dates, problem, what Apply cuts it into, Remove (T023). */
export function OffEditor({
  person,
  band,
  left,
  span,
  onCancel,
  onSave,
  onRemove,
  onCopy,
  locked = false,
}: {
  person: PersonRow;
  band: OffBand;
  left: number;
  span: number;
  /** Copy to the other teams: writes the person's merged ranges (045/FR-011, 051/FR-009). */
  onCopy: (range: { start: string; end: string }) => void;
  locked?: boolean;
  onCancel: () => void;
  onSave: (range: { start: string; end: string }) => void;
  onRemove: () => void;
}) {
  const [start, setStart] = useState(band.from);
  const [end, setEnd] = useState(band.to);
  const title = useId();
  const a = parseDay(start);
  const b = parseDay(end);
  const bad = a === undefined || b === undefined || b < a;
  return (
    <EditorPopover left={left} span={span} labelledBy={title} onCancel={onCancel}>
      <div id={title} className={s.popTitle}>
        {person.name} · days off <span className={cx(s.sub, s.popSub)}>{band.range}</span>
      </div>
      <div className={s.dates}>
        From
        <TextField
          type="date"
          compact
          hideLabel
          label="From"
          className="w-32"
          value={start}
          aria-invalid={a === undefined || (b !== undefined && b < a) || undefined}
          autoFocus
          onChange={(e) => setStart(e.target.value)}
        />
        to
        <TextField
          type="date"
          compact
          hideLabel
          label="To"
          className="w-32"
          value={end}
          aria-invalid={b === undefined || (a !== undefined && b < a) || undefined}
          onChange={(e) => setEnd(e.target.value)}
        />
      </div>
      {bad && <div className={s.err}>The end is before the start.</div>}
      {band.problem && (
        <div className={s.warnText}>
          {"⚠"} {band.problem}
        </div>
      )}
      {band.copyable && (
        <div className={s.actions}>
          <Hint text={locked ? LOCKED_TEXT : "Writes this range to the person's other teams"}>
            <span className={locked ? s.lockedWrap : undefined} tabIndex={locked ? 0 : undefined}>
              <Button
                variant="secondary"
                disabled={locked || bad}
                onClick={() => onCopy({ start: band.from, end: band.to })}
              >
                Copy to the other teams
              </Button>
            </span>
          </Hint>
        </div>
      )}
      {band.cuts && <div className={s.sub}>On Save: {band.cuts}.</div>}
      <div className={s.actions}>
        <span className={s.removeBtn}>
          <Button variant="ghost" icon="trash" onClick={onRemove}>
            Remove
          </Button>
        </span>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="secondary" disabled={bad} onClick={() => onSave({ start, end })}>
          Save
        </Button>
      </div>
    </EditorPopover>
  );
}
