import { useId } from "react";
import type { IterationChoice } from "../../../core/timeline/types.ts";
import { cx } from "../cx.ts";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import s from "./IterationPicker.module.css";

export interface IterationPickerProps {
  iterations: IterationChoice[];
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The new set of chosen ids, after a box was ticked or cleared. */
  onChoose?: (ids: string[]) => void;
  onReset?: () => void;
  /** Shows "Earlier iterations" under a team; asks for its older iterations. */
  onShowEarlier?: (team: string) => void;
  /** ISO date that decides past or future for an iteration that is not current; default: now. */
  today?: string;
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

const range = (a?: string, b?: string) => (a && b ? `${day(a)} – ${day(b)}` : "No dates");

function when(it: IterationChoice, today: string): "Past" | "Current" | "Future" | undefined {
  if (it.current) return "Current";
  if (it.finish && it.finish < today) return "Past";
  if (it.start && it.start > today) return "Future";
  return undefined;
}

/**
 * The iterations the timeline draws (014): a trigger that names the chosen ones and a panel with
 * the iterations of each team, several tickable. The parent owns `open` and the chosen set.
 */
export function IterationPicker({
  iterations,
  open,
  onOpenChange,
  onChoose,
  onReset,
  onShowEarlier,
  today = new Date().toISOString().slice(0, 10),
}: IterationPickerProps) {
  const panelId = useId();
  const chosen = iterations.filter((i) => i.chosen);
  const teams = [...new Set(iterations.map((i) => i.team))];
  const starts = chosen.map((i) => i.start).filter((d): d is string => !!d);
  const finishes = chosen.map((i) => i.finish).filter((d): d is string => !!d);
  const span =
    starts.length && finishes.length ? range(starts.sort()[0], finishes.sort().at(-1)) : "";

  const toggle = (id: string) =>
    onChoose?.(iterations.filter((i) => (i.id === id ? !i.chosen : i.chosen)).map((i) => i.id));

  return (
    <div className={s.root}>
      <button
        type="button"
        className={cx(s.trigger, open && s.on)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title="Choose the iterations to draw"
        onClick={() => onOpenChange?.(!open)}
      >
        <Glyph name="calendar" size={14} />
        <span className={s.pre}>Iterations &middot;</span>
        <span className={s.label}>
          {chosen.length ? chosen.map((i) => i.name).join(", ") : "None chosen"}
        </span>
        <Glyph name="chevron-down" size={14} />
      </button>
      {open && (
        <div
          id={panelId}
          className={s.panel}
          role="dialog"
          aria-label="Iterations"
          onKeyDown={(e) => e.key === "Escape" && onOpenChange?.(false)}
        >
          {teams.map((team) => (
            <div key={team} className={s.group} role="group" aria-label={team}>
              <span className={s.title}>{team}</span>
              {iterations
                .filter((i) => i.team === team)
                .map((it) => {
                  const w = when(it, today);
                  return (
                    <label key={it.id} className={s.row}>
                      <input type="checkbox" checked={it.chosen} onChange={() => toggle(it.id)} />
                      <span className={s.name}>{it.name}</span>
                      <span className={s.dates}>{range(it.start, it.finish)}</span>
                      <span className={cx(s.when, w === "Current" && s.current)}>{w}</span>
                    </label>
                  );
                })}
              {onShowEarlier && (
                <button type="button" className={s.more} onClick={() => onShowEarlier(team)}>
                  Earlier iterations
                </button>
              )}
            </div>
          ))}
          <div className={s.foot}>
            <span>
              {chosen.length} chosen{span && ` · ${span}`}
            </span>
            <Button variant="ghost" onClick={onReset}>
              Reset to the current sprints
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
