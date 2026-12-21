import { useEffect, useState } from "react";
import {
  buttonText,
  filterIterations,
  tickedFirst,
} from "../../../core/timeline/iterationPicker.ts";
import type { IterationChoice } from "../../../core/timeline/types.ts";
import { Button } from "../Button/Button.tsx";
import { Marked } from "../PickerPopover/Marked.tsx";
import { PickerGroup, PickerRow } from "../PickerPopover/PickerParts.tsx";
import { PickerPopover, type PickerPopoverProps } from "../PickerPopover/PickerPopover.tsx";
import s from "./IterationPicker.module.css";

export interface IterationPickerProps {
  iterations: IterationChoice[];
  open: boolean;
  /** The trigger's size, as in `Button`: 24 px when set, else 32 px. */
  compact?: PickerPopoverProps["compact"];
  onOpenChange?: (open: boolean) => void;
  /** The chosen ids, once, when "Apply" is pressed (ticks and Reset only change a draft). */
  onChoose?: (ids: string[]) => void;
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
 * The iterations the timeline draws (014, 022 US3): the button "Iterations N" and a panel kept
 * inside the window (it scrolls inside, the filter and the footer stay): a filter box, the ticked
 * iterations first, then each team's. The parent owns `open` and the chosen set.
 */
export function IterationPicker({
  iterations,
  open,
  compact,
  onOpenChange,
  onChoose,
  onShowEarlier,
  today = new Date().toISOString().slice(0, 10),
}: IterationPickerProps) {
  const [query, setQuery] = useState("");
  // The ticks not applied yet; null = the applied ones. Closing drops it.
  const [draft, setDraft] = useState<string[] | null>(null);
  const applied = iterations.filter((i) => i.chosen);
  const list = draft ? iterations.map((i) => ({ ...i, chosen: draft.includes(i.id) })) : iterations;
  const chosen = list.filter((i) => i.chosen);
  const starts = chosen.map((i) => i.start).filter((d): d is string => !!d);
  const finishes = chosen.map((i) => i.finish).filter((d): d is string => !!d);
  const span =
    starts.length && finishes.length ? range(starts.sort()[0], finishes.sort().at(-1)) : "";

  // Closed: the filter is empty again and the draft is dropped.
  useEffect(() => {
    if (!open) {
      setQuery("");
      setDraft(null);
    }
  }, [open]);

  const toggle = (id: string) =>
    setDraft(list.filter((i) => (i.id === id ? !i.chosen : i.chosen)).map((i) => i.id));
  const apply = () => {
    onChoose?.(chosen.map((i) => i.id));
    setDraft(null);
    onOpenChange?.(false);
  };

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = filterIterations(list, query);
  const ticked = tickedFirst(shown).filter((i) => i.chosen);
  const teams = [...new Set(list.map((i) => i.team))]
    .map((team) => ({ team, rows: shown.filter((i) => i.team === team && !i.chosen) }))
    .filter((g) => g.rows.length > 0 || (words.length === 0 && onShowEarlier));
  const text = buttonText(iterations);
  const nApplied = applied.length;

  const row = (it: IterationChoice, withTeam: boolean) => {
    const w = when(it, today);
    return (
      <PickerRow
        key={it.id}
        checked={it.chosen}
        onCheckedChange={() => toggle(it.id)}
        name={
          <>
            <Marked text={it.name} words={words} />
            {withTeam && (
              <span className={s.team}>
                {" \u00b7 "}
                <Marked text={it.team} words={words} />
              </span>
            )}
          </>
        }
        trailing={range(it.start, it.finish)}
        emphasis={w === "Past" ? "past" : w === "Current" ? "now" : undefined}
      />
    );
  };

  return (
    <PickerPopover
      compact={compact}
      open={open}
      onOpenChange={onOpenChange}
      text={nApplied === 1 ? text : "Iterations"}
      count={nApplied === 1 ? undefined : nApplied}
      glyph="calendar"
      ariaLabel={text}
      title="Choose the iterations to draw"
      label="Iterations"
      filterLabel="Filter iterations"
      query={query}
      onQueryChange={setQuery}
      filterEnd={
        words.length > 0 && (
          <span className={s.n}>
            {shown.length} of {list.length}
          </span>
        )
      }
      empty={
        shown.length === 0 && (
          <>
            No iteration matches {"\u201c"}
            {query.trim()}
            {"\u201d"}.
            <Button variant="link" compact onClick={() => setQuery("")}>
              Clear the filter
            </Button>
          </>
        )
      }
      footer={
        <div className={s.foot}>
          <span className={s.summary}>
            {chosen.length} chosen{span && ` \u00b7 ${span}`}
          </span>
          <span className={s.actions}>
            <Button variant="ghost" onClick={() => setDraft([])}>
              Reset
            </Button>
            <Button variant="primary" onClick={apply}>
              Apply
            </Button>
          </span>
        </div>
      }
    >
      {ticked.length > 0 && (
        <PickerGroup title="Chosen" count={ticked.length} label="Chosen">
          {ticked.map((it) => row(it, true))}
        </PickerGroup>
      )}
      {teams.map(({ team, rows }) => (
        <PickerGroup
          key={team}
          title={<Marked text={team} words={words} />}
          count={rows.length}
          label={team}
          separated={ticked.length > 0}
        >
          {rows.map((it) => row(it, false))}
          {onShowEarlier && words.length === 0 && (
            <span className={s.more}>
              <Button variant="link" compact onClick={() => onShowEarlier(team)}>
                Earlier iterations
              </Button>
            </span>
          )}
        </PickerGroup>
      ))}
    </PickerPopover>
  );
}
