import { useEffect, useState } from "react";
import { filterPeople, filterTeams, filterWords } from "../../../core/team/people.ts";
import type {
  PeoplePicker as PeoplePickerModel,
  PickerPerson,
  PickerTeam,
} from "../../../core/timeline/types.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Marked } from "../PickerPopover/Marked.tsx";
import {
  PickerGroup,
  PickerRow,
  PickerSeparator,
  PickerSkeleton,
} from "../PickerPopover/PickerParts.tsx";
import { PickerPopover, type PickerPopoverProps } from "../PickerPopover/PickerPopover.tsx";
import s from "./PeoplePicker.module.css";

export interface PeoplePickerProps {
  picker: PeoplePickerModel;
  open: boolean;
  /** The trigger's size, as in `Button`: 24 px when set, else 32 px. */
  compact?: PickerPopoverProps["compact"];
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

/** The sign-in name before the "@": short enough for the row. */
const shortSignIn = (name: string | undefined): string | undefined =>
  name ? (name.split("@")[0] ?? name) : undefined;

function teamAux(t: PickerTeam): string {
  if (t.state === "loading") return "reading…";
  if (t.state === "failed") return "unreadable";
  return t.members === undefined
    ? ""
    : `${String(t.members)} ${t.members === 1 ? "member" : "members"}`;
}

/**
 * The people of the Whole team view (015 US1): the "People N ▾" button and its picker, on `PickerPopover`. A filter
 * box and Clear, then the Teams (ticking one follows its members) and the People: the chosen
 * first, then the candidates. A person who comes through a ticked team is ticked and locked.
 * Ticks save at once. The parent owns `open`; Escape or a click outside closes it.
 */
export function PeoplePicker({
  picker,
  open,
  compact,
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
  const [query, setQuery] = useState("");

  // Closed: the filter is empty again.
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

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
      <PickerRow
        key={p.id}
        locked={locked}
        title={locked ? `Follows ${p.via ?? ""}: untick the team to remove them` : undefined}
        checked={p.chosen}
        onCheckedChange={() => onTogglePerson?.(p)}
        leading={<Avatar name={p.name} person={p.personKey} />}
        name={<Marked text={p.name} words={words} />}
        trailing={locked ? `via ${p.via ?? ""}` : hint && <Marked text={hint} words={words} />}
        trailingTitle={locked ? undefined : p.uniqueName}
      />
    );
  };

  return (
    <PickerPopover
      compact={compact}
      open={open}
      onOpenChange={onOpenChange}
      text="People"
      glyph="users"
      count={picker.count}
      ariaLabel={
        picker.count > 0 ? `People, ${String(picker.count)} chosen` : "People, nobody chosen"
      }
      title="Choose the people and teams to show"
      disabled={disabled}
      label="People"
      filterLabel="Filter by name or sign-in"
      query={query}
      onQueryChange={setQuery}
      busy={loading}
      filterEnd={
        <Button
          variant="link"
          disabled={clearDisabled ?? (picker.count === 0 && !anyTicked)}
          onClick={onClear}
        >
          {clearLabel}
        </Button>
      }
      empty={nothing && (query ? <>No team or person matches “{query.trim()}”.</> : emptyText)}
    >
      {(teams.length > 0 || loading || failed) && (
        <PickerGroup title="Teams" busy={loading}>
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
            <PickerRow
              key={t.id}
              checked={t.ticked}
              onCheckedChange={() => onToggleTeam?.(t)}
              leading={
                <span className={s.tile}>
                  <Glyph name="users" size={12} />
                </span>
              }
              name={<Marked text={t.name} words={words} />}
              trailing={teamAux(t)}
            />
          ))}
          {loading && picker.teams.length === 0 && <PickerSkeleton rows={2} />}
        </PickerGroup>
      )}
      {(people.length > 0 || loading) && (
        <PickerGroup title="People">
          {chosen.map(personRow)}
          {chosen.length > 0 && others.length > 0 && <PickerSeparator />}
          {others.map(personRow)}
          {loading && (
            <>
              {chosen.length > 0 && others.length === 0 && <PickerSeparator />}
              <PickerSkeleton rows={3} />
            </>
          )}
          {failed && others.length === 0 && (
            <span className={s.note}>
              Only the people already chosen: the candidates come from your teams.
            </span>
          )}
        </PickerGroup>
      )}
      {words.length > 0 && !nothing && teams.length === 0 && !loading && !failed && (
        <span className={s.note}>Teams: none match.</span>
      )}
    </PickerPopover>
  );
}
