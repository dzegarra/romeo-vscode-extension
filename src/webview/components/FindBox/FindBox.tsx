import type { KeyboardEvent, RefObject } from "react";
import type { FindState } from "../../../core/find/query.ts";
import { countText } from "../../../core/find/walk.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group/input-group.tsx";
import s from "./FindBox.module.css";

export interface FindBoxResult {
  /** How many matches the board walks. */
  count: number;
  /** The current match's place from 1; 0 while there is none. */
  position: number;
  /** Something matched that the board does not draw. */
  undrawn: boolean;
}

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
  result?: FindBoxResult | undefined;
  /** The chain shown, or (`chain: false`) the one item asked for: the chip. */
  focus?: FindState["focus"] | undefined;
  /** Until the first plan is on the board. */
  disabled?: boolean;
}

/** The search box of a board's header (042/FR-002, FR-003), on baby-ui `input-group`. */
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
  const count = result ? countText(result.count, result.position, result.undrawn) : "";
  const none = result !== undefined && result.count === 0;
  const chip = focus && `${focus.chain ? "Chain of " : ""}#${String(focus.id)}`;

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

  const button = (label: string, icon: "chevron-up" | "chevron-down" | "x", press: () => void) => (
    <Button variant="icon" compact icon={icon} label={label} onClick={press} />
  );

  return (
    <div className={s.root} role="search">
      <InputGroup
        size="sm"
        className={cx(s.frame, (value !== "" || focus !== undefined) && s.active)}
      >
        <InputGroupAddon className={s.start}>
          <Glyph name="search" size={14} className={s.glass} />
          {focus && (
            <Badge tone="accent" size="sm" className={s.chip} title={chip}>
              {focus.chain && <Glyph name="link" size={12} className={s.link} />}
              <span>
                {focus.chain && <span className={s.chainOf}>Chain of </span>}#{focus.id}
              </span>
            </Badge>
          )}
        </InputGroupAddon>
        <InputGroupInput
          {...(inputRef ? { ref: inputRef } : {})}
          className={s.input}
          type="text"
          role="searchbox"
          aria-label="Find a work item by id, title or person"
          placeholder={focus ? "" : "Id, title or person"}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <InputGroupAddon align="inline-end" className={s.end}>
          {/* The words on screen; the live region below says them. */}
          {result && (
            <span
              className={cx(s.count, none && (result.undrawn ? s.undrawn : s.noMatch))}
              title={count}
              aria-hidden="true"
            >
              {count}
            </span>
          )}
          {result && result.count > 0 && (
            <>
              {button("Previous match (Shift + Enter)", "chevron-up", onPrevious)}
              {button("Next match (Enter)", "chevron-down", onNext)}
            </>
          )}
          {(value !== "" || focus !== undefined) &&
            button("Clear the search (Esc)", "x", () => {
              onClear();
              inputRef?.current?.focus();
            })}
        </InputGroupAddon>
      </InputGroup>
      {/* Always on the page, so a change is announced; it changes only when the search has settled. */}
      <span className="sr-only" role="status">
        {count}
      </span>
    </div>
  );
}
