import { countText } from "../../../core/find/walk.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import s from "./SearchField.module.css";

export interface SearchResult {
  /** How many matches there are to walk. */
  count: number;
  /** The current match's place from 1; 0 while there is none. */
  position: number;
  /** Something matched that the board does not draw. */
  undrawn: boolean;
}

export interface SearchMatchesProps {
  /** Left out while nothing is searched: no count and no arrows. */
  result?: SearchResult | undefined;
  /** The arrows; left out where the search filters a list and there is nothing to walk. */
  onNext?: () => void;
  onPrevious?: () => void;
}

/** The count (or "no match") and the previous / next arrows, inside a `SearchField` (`end`). Keep it mounted: it holds the live region. */
export function SearchMatches({ result, onNext, onPrevious }: SearchMatchesProps) {
  const text = result ? countText(result.count, result.position, result.undrawn) : "";
  const none = result?.count === 0;
  return (
    <>
      {/* The words on screen; the live region below says them. */}
      {result && (
        <span
          className={cx(s.count, none && (result.undrawn ? s.undrawn : s.noMatch))}
          title={text}
          aria-hidden="true"
        >
          {text}
        </span>
      )}
      {result && !none && onNext && onPrevious && (
        <>
          <Button
            variant="icon"
            compact
            icon="chevron-up"
            label="Previous match (Shift + Enter)"
            onClick={onPrevious}
          />
          <Button
            variant="icon"
            compact
            icon="chevron-down"
            label="Next match (Enter)"
            onClick={onNext}
          />
        </>
      )}
      <span className="sr-only" role="status">
        {text}
      </span>
    </>
  );
}
