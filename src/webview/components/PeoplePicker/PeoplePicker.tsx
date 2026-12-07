import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { filterPeople, filterTeams, filterWords } from "../../../core/team/people.ts";
import type {
  PeoplePicker as PeoplePickerModel,
  PickerPerson,
  PickerTeam,
} from "../../../core/timeline/types.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { PeopleButton } from "../PeopleButton/PeopleButton.tsx";
import s from "./PeoplePicker.module.css";

export interface PeoplePickerProps {
  picker: PeoplePickerModel;
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  /** A person was ticked or unticked (never one locked by a ticked team). Saved at once. */
  onTogglePerson?: (person: PickerPerson) => void;
  onToggleTeam?: (team: PickerTeam) => void;
  /** Untick every person and team. */
  onClear?: () => void;
  /** Read the teams that failed again. */
  onRetry?: () => void;
  /** Not connected: the button is disabled. */
  disabled?: boolean;
  /** The text of the Clear button (default "Clear"), for a picker where Clear means something else. */
  clearLabel?: string;
  /** Overrides when Clear is disabled (default: while nothing is chosen). */
  clearDisabled?: boolean;
  /** Said when there is nobody to choose and nothing typed. */
  emptyText?: string;
}

/** The widest panel, and the space kept between it and the edges of the tab (px, measured at runtime). */
const PANEL_WIDTH = 320;
const GUTTER = 8;

/** `text` with the typed words marked: plain text nodes and `<mark>`, never markup from the data. */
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

/** The sign-in name before the "@": short enough for the row. */
const shortSignIn = (name: string | undefined): string | undefined =>
  name ? (name.split("@")[0] ?? name) : undefined;

/** Skeleton rows: the lines are 62, 48 and 70 % wide, in turn. */
function Skeleton({ rows }: { rows: number }) {
  const lines = [s.lineA, s.lineB, s.lineC];
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className={cx(s.row, s.skeleton)} aria-hidden="true">
          <span className={s.skBox} />
          <span className={s.skDot} />
          <span className={cx(s.skLine, lines[i % lines.length])} />
        </span>
      ))}
    </>
  );
}

function teamAux(t: PickerTeam): string {
  if (t.state === "loading") return "reading…";
  if (t.state === "failed") return "unreadable";
  return t.members === undefined
    ? ""
    : `${String(t.members)} ${t.members === 1 ? "member" : "members"}`;
}

/**
 * The people of the Whole team view (015 US1): the "People N ▾" button and its picker. A filter
 * box and Clear, then the Teams (ticking one follows its members) and the People: the chosen
 * first, then the candidates. A person who comes through a ticked team is ticked and locked.
 * Ticks save at once. The parent owns `open`; Escape or a click outside closes it.
 */
export function PeoplePicker({
  picker,
  open,
  onOpenChange,
  onTogglePerson,
  onToggleTeam,
  onClear,
  onRetry,
  disabled,
  clearLabel = "Clear",
  clearDisabled,
  emptyText = "Nobody to choose: your teams have no members.",
}: PeoplePickerProps) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [place, setPlace] = useState<CSSProperties | undefined>();

  // Keep the panel inside the tab: as wide as the room allows (at most 320 px) and shifted left
  // when its anchor is too near the right edge. Measured from the viewport, again on a resize.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!open || !root) return setPlace(undefined);
    const fit = () => {
      const room = document.documentElement.clientWidth - 2 * GUTTER;
      const width = Math.max(0, Math.min(PANEL_WIDTH, room));
      const at = root.getBoundingClientRect().left;
      const left = Math.max(
        GUTTER,
        Math.min(at, document.documentElement.clientWidth - GUTTER - width),
      );
      setPlace({ width, left: left - at });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);

  // Open: the filter has the focus. Closed: the filter is empty again.
  useEffect(() => {
    if (open) filterRef.current?.focus({ preventScroll: true });
    else setQuery("");
  }, [open]);

  // A click outside closes it (the focus stays where the reader clicked); Escape closes it and
  // the focus goes back to the button.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onOpenChange?.(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onOpenChange?.(false);
      buttonRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  const words = filterWords(query);
  const teams = filterTeams(picker.teams, query);
  const people = filterPeople(
    picker.people.map((p) => ({ person: p, row: p })),
    query,
  ).map((x) => x.row);
  const chosen = people.filter((p) => p.chosen);
  const others = people.filter((p) => !p.chosen);
  const loading = picker.state === "loading";
  const failed = picker.state === "failed";
  const anyTicked = picker.teams.some((t) => t.ticked);
  const nothing = !loading && !failed && teams.length === 0 && people.length === 0;

  const personRow = (p: PickerPerson) => {
    const locked = p.via !== undefined;
    const hint = shortSignIn(p.uniqueName);
    return (
      <label
        key={p.id}
        className={cx(s.row, locked && s.via)}
        title={locked ? `Follows ${p.via ?? ""}: untick the team to remove them` : undefined}
      >
        <input
          type="checkbox"
          checked={p.chosen}
          disabled={locked}
          onChange={() => onTogglePerson?.(p)}
        />
        <span className={s.avatar} aria-hidden="true">
          <Avatar name={p.name} person={p.personKey} />
        </span>
        <span className={s.name}>
          <Marked text={p.name} words={words} />
        </span>
        {locked ? (
          <span className={s.aux}>via {p.via}</span>
        ) : (
          hint && (
            <span className={s.aux} title={p.uniqueName}>
              <Marked text={hint} words={words} />
            </span>
          )
        )}
      </label>
    );
  };

  return (
    <div ref={rootRef} className={s.root}>
      <PeopleButton
        ref={buttonRef}
        count={picker.count}
        open={open}
        disabled={disabled}
        controls={panelId}
        onClick={() => onOpenChange?.(!open)}
      />
      {open && (
        <div
          id={panelId}
          className={s.panel}
          style={place}
          role="dialog"
          aria-label="People"
          aria-busy={loading || undefined}
        >
          <div className={s.top}>
            <label className={s.filter}>
              <Glyph name="search" size={14} />
              <span className={s.hidden}>Filter people and teams by name or sign-in name</span>
              <input
                ref={filterRef}
                type="text"
                placeholder="Filter by name or sign-in"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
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
              )}
            </label>
            <Button
              variant="link"
              disabled={clearDisabled ?? (picker.count === 0 && !anyTicked)}
              onClick={onClear}
            >
              {clearLabel}
            </Button>
          </div>
          <div className={s.lists}>
            {nothing && query && (
              <p className={s.empty} role="status">
                No team or person matches “{query.trim()}”.
              </p>
            )}
            {nothing && !query && (
              <p className={s.empty} role="status">
                {emptyText}
              </p>
            )}
            {(teams.length > 0 || loading || failed) && (
              <div className={s.group} aria-busy={loading || undefined}>
                <span className={s.title}>Teams</span>
                {failed && (
                  <div className={s.fail} role="alert">
                    <Glyph name="alert" size={14} />
                    <span>Your teams could not be read.</span>
                    <Button variant="link" onClick={onRetry}>
                      Retry
                    </Button>
                  </div>
                )}
                {teams.map((t) => (
                  <label key={t.id} className={s.row}>
                    <input type="checkbox" checked={t.ticked} onChange={() => onToggleTeam?.(t)} />
                    <span className={s.tile} aria-hidden="true">
                      <Glyph name="users" size={12} />
                    </span>
                    <span className={s.name}>
                      <Marked text={t.name} words={words} />
                    </span>
                    <span className={s.aux}>{teamAux(t)}</span>
                  </label>
                ))}
                {loading && picker.teams.length === 0 && <Skeleton rows={2} />}
              </div>
            )}
            {(people.length > 0 || loading) && (
              <div className={s.group}>
                <span className={s.title}>People</span>
                {chosen.map(personRow)}
                {chosen.length > 0 && others.length > 0 && <span className={s.sep} />}
                {others.map(personRow)}
                {loading && (
                  <>
                    {chosen.length > 0 && others.length === 0 && <span className={s.sep} />}
                    <Skeleton rows={3} />
                  </>
                )}
                {failed && others.length === 0 && (
                  <span className={s.note}>
                    Only the people already chosen: the candidates come from your teams.
                  </span>
                )}
              </div>
            )}
            {words.length > 0 && !nothing && teams.length === 0 && !loading && !failed && (
              <span className={s.note}>Teams: none match.</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
