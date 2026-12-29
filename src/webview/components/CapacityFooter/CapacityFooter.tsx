import type { ReactNode } from "react";
import { FooterSwap } from "../FooterSwap.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import s from "./CapacityFooter.module.css";

export interface CapacityFooterProps {
  /** The progress at the left: "Reading capacity…", "Writing capacity…"; empty: nothing. */
  progress?: string;
  /** The ring turns beside the progress. */
  busy?: boolean;
  /** Amber, at the right: "⚠ 3 items assigned outside" (the title is its native tooltip). */
  warnings?: readonly { text: string; title?: string }[];
  /** Grey, after the warnings: "No velocity yet". */
  notes?: readonly { text: string; title?: string }[];
  /** Everything is the host's latest: "Up to date" at the left, where the progress shows; the progress takes its place. */
  upToDate?: boolean;
  /** A write that failed as a whole, with Retry. */
  error?: string;
  onRetry?: () => void;
  /** Capacity edits that were not saved: "⨯ N capacity edits not saved"; a click shows the first one. */
  unsaved?: number;
  onShowUnsaved?: () => void;
  /** The planner's `EditingLine`, kept here while locked too, so that the footer keeps its size. */
  line?: ReactNode;
  /** Tints the strip; the line shows, crossfaded in, unless a load or write is in progress. */
  editing?: boolean;
}

/**
 * The strip under the Capacity planner (035/FR-017): the progress at the left, at the right the warnings, the quiet
 * notes, a write error with Retry and the count of edits not saved.
 */
export function CapacityFooter({
  progress = "",
  busy = false,
  upToDate = false,
  warnings = [],
  notes = [],
  error,
  onRetry,
  unsaved = 0,
  onShowUnsaved,
  line,
  editing = false,
}: CapacityFooterProps) {
  const status = (
    <>
      {progress !== "" && (
        <span className={s.load} role="status">
          {busy && <Spinner size={12} />}
          {progress}
        </span>
      )}
      {progress === "" && !busy && upToDate && (
        <span className={s.quiet} role="status">
          Up to date
        </span>
      )}
    </>
  );
  return (
    <footer className={s.root} data-editing={editing}>
      {line === undefined ? (
        status
      ) : (
        <FooterSwap showLine={editing && progress === ""} line={line}>
          {status}
        </FooterSwap>
      )}
      <span className={s.end}>
        {warnings.map((w) => (
          <span key={w.text} className={s.warn} role="status" title={w.title}>
            ⚠ {w.text}
          </span>
        ))}
        {notes.map((n) => (
          <span key={n.text} className={s.quiet} title={n.title}>
            {n.text}
          </span>
        ))}
        {error !== undefined && (
          <span className={s.failed} role="alert">
            <Glyph name="alert" size={14} />
            <span className={s.failedText} title={error}>
              {error}
            </span>
            <Button variant="secondary" compact onClick={onRetry}>
              Retry
            </Button>
          </span>
        )}
        {unsaved > 0 && (
          <Button
            variant="link"
            compact
            title="Show the first edit that was not saved"
            onClick={onShowUnsaved}
          >
            <span className={s.unsaved}>
              ⨯ {unsaved} capacity {unsaved === 1 ? "edit" : "edits"} not saved
            </span>
          </Button>
        )}
      </span>
    </footer>
  );
}
