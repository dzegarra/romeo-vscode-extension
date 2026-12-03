import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  buttonText,
  filterIterations,
  tickedFirst,
} from "../../../core/timeline/iterationPicker.ts";
import type { IterationChoice } from "../../../core/timeline/types.ts";
import { cx } from "../cx.ts";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import s from "./IterationPicker.module.css";

export interface IterationPickerProps {
  iterations: IterationChoice[];
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The chosen ids, once, when "Apply" is pressed (ticks and Reset only change a draft). */
  onChoose?: (ids: string[]) => void;
  /** Not used any more: Reset changes the draft; Apply posts it. */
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

/** `text` with the typed words marked: text nodes and `<mark>`, never markup from the data. */
function Marked({ text, words }: { text: string; words: readonly string[] }): ReactNode {
  if (words.length === 0) return text;
  const lower = text.toLowerCase();
  const on = Array.from({ length: text.length }, () => false);
  for (const w of words) {
    for (let at = lower.indexOf(w); at >= 0; at = lower.indexOf(w, at + w.length))
      on.fill(true, at, at + w.length);
  }
  const out: ReactNode[] = [];
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && on[j] === on[i]) j++;
    const part = text.slice(i, j);
    out.push(on[i] ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>);
    i = j;
  }
  return out;
}

/**
 * The iterations the timeline draws (014, 022 US3): the button "Iterations N" and a panel kept
 * inside the window (it scrolls inside, the filter and the footer stay): a filter box, the ticked
 * iterations first, then each team's. The parent owns `open` and the chosen set.
 */
export function IterationPicker({
  iterations,
  open,
  onOpenChange,
  onChoose,
  onShowEarlier,
  today = new Date().toISOString().slice(0, 10),
}: IterationPickerProps) {
  const panelId = useId();
  const filterRef = useRef<HTMLInputElement>(null);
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

  // Open: the filter has the focus. Closed: the filter is empty again.
  useEffect(() => {
    if (open) filterRef.current?.focus({ preventScroll: true });
    else {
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
      <label key={it.id} className={s.row}>
        <input type="checkbox" checked={it.chosen} onChange={() => toggle(it.id)} />
        <span className={s.name}>
          <Marked text={it.name} words={words} />
          {withTeam && (
            <span className={s.team}>
              {" \u00b7 "}
              <Marked text={it.team} words={words} />
            </span>
          )}
        </span>
        <span className={cx(s.dates, w === "Past" && s.past, w === "Current" && s.current)}>
          {range(it.start, it.finish)}
        </span>
      </label>
    );
  };

  return (
    <div className={s.root}>
      <button
        type="button"
        className={cx(s.trigger, open && s.on)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={text}
        title="Choose the iterations to draw"
        onClick={() => onOpenChange?.(!open)}
      >
        <Glyph name="calendar" size={14} />
        {nApplied === 1 ? (
          <span className={s.name1}>{text}</span>
        ) : (
          <>
            <span className={s.label}>Iterations</span>
            <span className={s.count}>{nApplied}</span>
          </>
        )}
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
          <label className={s.filter}>
            <Glyph name="search" size={14} />
            <span className={s.hidden}>Filter the iterations by name or team</span>
            <input
              ref={filterRef}
              type="text"
              placeholder="Filter iterations"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {words.length > 0 && (
              <>
                <span className={s.n}>
                  {shown.length} of {list.length}
                </span>
                <button
                  type="button"
                  className={s.x}
                  aria-label="Clear the filter"
                  title="Clear the filter"
                  onClick={() => {
                    setQuery("");
                    filterRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <Glyph name="x" size={12} />
                </button>
              </>
            )}
          </label>
          <div className={s.list}>
            {shown.length === 0 && (
              <p className={s.empty} role="status">
                No iteration matches {"\u201c"}
                {query.trim()}
                {"\u201d"}.
                <button type="button" className={s.more} onClick={() => setQuery("")}>
                  Clear the filter
                </button>
              </p>
            )}
            {ticked.length > 0 && (
              <div className={s.group} role="group" aria-label="Chosen">
                <span className={s.title}>
                  <span>Chosen</span>
                  <span className={s.c}>{ticked.length}</span>
                </span>
                {ticked.map((it) => row(it, true))}
              </div>
            )}
            {teams.map(({ team, rows }) => (
              <div
                key={team}
                className={cx(s.group, ticked.length > 0 && s.sep)}
                role="group"
                aria-label={team}
              >
                <span className={s.title}>
                  <span>
                    <Marked text={team} words={words} />
                  </span>
                  <span className={s.c}>{rows.length}</span>
                </span>
                {rows.map((it) => row(it, false))}
                {onShowEarlier && words.length === 0 && (
                  <button type="button" className={s.more} onClick={() => onShowEarlier(team)}>
                    Earlier iterations
                  </button>
                )}
              </div>
            ))}
          </div>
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
        </div>
      )}
    </div>
  );
}
