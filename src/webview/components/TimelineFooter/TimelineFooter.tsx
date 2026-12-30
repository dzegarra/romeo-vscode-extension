import type { ReactNode } from "react";
import type { Footer, RefInfo } from "../../../core/timeline/types.ts";
import { FooterSwap } from "../FooterSwap.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Badge } from "../TimelineRow/parts.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import s from "./TimelineFooter.module.css";

export interface TimelineFooterProps {
  /** Left out before the first model arrives: the strip is drawn empty. */
  footer?: Footer;
  /** The `asleepAfterDays` setting; 0 means the check is off. */
  asleepAfterDays?: number;
  /** False: nothing about asleep items is said (the Release planner, which does not check them). */
  asleepShown?: boolean;
  /** An asleep item was chosen: the page jumps to its row. */
  onJump?: (id: string) => void;
  /** Whole team: Retry after the team's work could not be read. */
  onRetry?: () => void;
  /** The ring turns beside the loading line; false: the line is plain text (the planner's "what is loaded"). */
  busy?: boolean;
  /** The planner's `EditingLine`, kept here while locked too, so that the footer keeps its size. */
  line?: ReactNode;
  /** Tints the strip; the line shows, crossfaded in, unless a load or write is in progress. */
  editing?: boolean;
  /** Given: "Cancel" beside the loading line, for a write that can be stopped (041/FR-012). */
  onCancel?: () => void;
}

/** Whole team: the owner after an asleep badge, "(you)" or the first name. */
const ownerLabel = (owner: string): string =>
  owner === "You" ? "you" : (owner.trim().split(/\s+/)[0] ?? owner);

const idle = (days: number): string =>
  `in progress, no update for ${days} working ${days === 1 ? "day" : "days"}`;

const head = (ref: RefInfo): string =>
  ref.kind === "item" ? `${ref.type.name} ${ref.id}` : `Pull request ${ref.id}`;

/** The strip under the timeline, always drawn: what loads now, and the items asleep. */
export function TimelineFooter({
  footer,
  asleepAfterDays = 1,
  asleepShown = true,
  onJump,
  onRetry,
  busy = true,
  line,
  editing = false,
  onCancel,
}: TimelineFooterProps) {
  const loading = footer?.loading ?? "";
  const asleep = footer?.asleep ?? [];
  // Whole team: the team data's own line (FR-012), said here and nowhere else.
  const team = footer?.team;
  const teamLoading = team?.state !== "failed" && team?.loading ? team.loading : "";
  const progress = (busy && loading !== "") || teamLoading !== "";
  const loads = (
    <>
      {loading !== "" && (
        <span className={s.load} role="status">
          {busy && <Spinner size={12} />}
          {loading}
        </span>
      )}
      {loading !== "" && onCancel && (
        <Button variant="link" compact onClick={onCancel}>
          Cancel
        </Button>
      )}
      {teamLoading !== "" && teamLoading !== loading && (
        <span className={s.load} role="status">
          <Spinner size={12} />
          {teamLoading}
        </span>
      )}
    </>
  );
  return (
    <footer className={s.root} data-editing={editing}>
      {line === undefined ? (
        loads
      ) : (
        <FooterSwap showLine={editing && !progress} line={line}>
          {loads}
        </FooterSwap>
      )}
      {team?.state === "failed" && (
        <span className={s.failed} role="alert">
          <Glyph name="alert" size={14} />
          <span
            className={s.failedText}
            title={`The team's work could not be read${team.error ? `: ${team.error}` : ""}`}
          >
            {`The team's work could not be read${team.error ? `: ${team.error}` : ""}`}
          </span>
          <Button variant="secondary" compact onClick={onRetry}>
            Retry
          </Button>
        </span>
      )}
      {team?.nobody === true && team.state !== "failed" && (
        <span className={s.hint}>
          Only your work is shown. Choose teammates or a whole team with People to see their work
          under yours.
        </span>
      )}
      {footer && asleep.length > 0 && (
        <span className={s.group}>
          <span className={s.key}>Asleep</span>
          {asleep.map((a) => {
            const text = `${head(a.ref)} · ${a.title} · ${idle(a.days)}`;
            return (
              <span key={a.id} className={s.owned}>
                <Button
                  variant="raw"
                  label={a.owner && team ? `${text} · ${a.owner}` : text}
                  onClick={() => onJump?.(a.id)}
                >
                  <Badge info={a.ref} title="" onOpenItem={undefined} />
                </Button>
                {a.owner && team ? <span className={s.owner}>({ownerLabel(a.owner)})</span> : null}
              </span>
            );
          })}
        </span>
      )}
      {asleepShown && footer && asleep.length === 0 && asleepAfterDays <= 0 && (
        <span className={s.group}>
          <span className={s.muted} title="Asleep after days is 0 in the settings">
            Asleep check off
          </span>
        </span>
      )}
      {asleepShown && footer && asleep.length === 0 && asleepAfterDays > 0 && (
        <span className={s.group}>
          <span className={s.muted}>Nothing asleep</span>
        </span>
      )}
    </footer>
  );
}
