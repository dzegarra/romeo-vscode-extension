import type { KeyboardEvent, RefObject } from "react";
import type { FindState } from "../../../core/find/query.ts";
import { SearchChip } from "../SearchField/SearchChip.tsx";
import { SearchField } from "../SearchField/SearchField.tsx";
import { SearchMatches, type SearchResult } from "../SearchField/SearchMatches.tsx";
import s from "./FindBox.module.css";

export interface FindBoxProps {
  /** The text typed (`Find.typed`). */
  value: string;
  onChange: (text: string) => void;
  /** The clear button (`Find.clear`). */
  onClear: () => void;
  /** Esc in the box (`Find.escape`). */
  onEscape: () => void;
  onNext: () => void;
  onPrevious: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  /**
   * What the search found. Left out while the board is not searching (under 2 characters, with no badge,
   * chain or item): no count and no arrows.
   */
  result?: SearchResult | undefined;
  /** The chain shown, or (`chain: false`) the one item asked for: the chip. */
  focus?: FindState["focus"] | undefined;
  /** Until the first plan is on the board. */
  disabled?: boolean;
}

/** The search box of a board's header (042/FR-002, FR-003): `SearchField` with the chip, the matches and their keys. */
export function FindBox({
  value,
  onChange,
  onClear,
  onEscape,
  onNext,
  onPrevious,
  inputRef,
  result,
  focus,
  disabled,
}: FindBoxProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    const { key, shiftKey, altKey, ctrlKey, metaKey } = event;
    const plain = !shiftKey && !altKey && !ctrlKey && !metaKey;
    let act: (() => void) | undefined;
    if (key === "Enter") act = shiftKey ? onPrevious : onNext;
    else if (key === "ArrowDown" && plain) act = onNext;
    else if (key === "ArrowUp" && plain) act = onPrevious;
    else if (key === "Escape") act = onEscape;
    if (!act) return;
    event.preventDefault();
    act();
  };

  return (
    <div className={s.root} role="search">
      <SearchField
        compact
        label="Find a work item by id, title or person"
        placeholder={focus ? "" : "Id, title or person"}
        {...(inputRef ? { inputRef } : {})}
        value={value}
        onValueChange={onChange}
        onKeyDown={onKeyDown}
        onClear={onClear}
        active={value !== "" || focus !== undefined}
        disabled={disabled}
        start={
          focus && (
            <SearchChip
              icon={focus.chain ? "link" : undefined}
              title={`${focus.chain ? "Chain of " : ""}#${String(focus.id)}`}
            >
              {focus.chain && <span className={s.chainOf}>Chain of </span>}#{focus.id}
            </SearchChip>
          )
        }
        end={<SearchMatches result={result} onNext={onNext} onPrevious={onPrevious} />}
      />
    </div>
  );
}
