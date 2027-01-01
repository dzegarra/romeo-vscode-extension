import { countText } from "../../../core/find/walk.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Hint } from "../Hint/Hint.tsx";
import s from "./SearchField.module.css";

export interface SearchResult {
  /** How many matches there are to walk. */
  count: number;
  /** The current match's place from 1; 0 while there is none. */
  position: number;
  /** Something matched that the board does not draw. */
  undrawn: boolean;
  /** The text typed, when nothing has its words and the matches have similar ones. */
  similarTo?: string | undefined;
}

export interface SearchMatchesProps {
  /** Left out while nothing is searched: no count and no arrows. */
  result?: SearchResult | undefined;
  /** The arrows; left out where the search filters a list and there is nothing to walk. */
  onNext?: () => void;
  onPrevious?: () => void;
  /** Draws the tooltip of similar matches open (stories). */
  tipOpen?: boolean;
}

const SIMILAR = "similar";

/** The count (or "no match") and the previous / next arrows, inside a `SearchField` (`end`). Keep it mounted: it holds the live region. */
export function SearchMatches({ result, onNext, onPrevious, tipOpen }: SearchMatchesProps) {
  const none = result?.count === 0;
  const similar = !none && result?.similarTo !== undefined;
  const text = result ? countText(result.count, result.position, result.undrawn, similar) : "";
  const found = result?.count === 1 ? "1 match has" : `${String(result?.count)} matches have`;
  return (
    <>
      {/* The words on screen; the live region below says them. */}
      {result && similar && (
        <Hint
          text={`Nothing on the board has “${String(result.similarTo)}”. ${found} similar words.`}
          {...(tipOpen ? { open: true } : {})}
        >
          <span className={s.count} aria-hidden="true">
            {text.slice(0, -SIMILAR.length)}
            <span className={s.similar}>{SIMILAR}</span>
          </span>
        </Hint>
      )}
      {result && !similar && (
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
        {similar && !result?.position ? `No exact match, ${text}` : text}
      </span>
    </>
  );
}
