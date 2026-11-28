import type { Footer, RefInfo } from "../../../core/timeline/types.ts";
import { Badge } from "../TimelineRow/parts.tsx";
import s from "./TimelineFooter.module.css";

export interface TimelineFooterProps {
  /** Left out before the first model arrives: the strip is drawn empty. */
  footer?: Footer;
  /** The `asleepAfterDays` setting; 0 means the check is off. */
  asleepAfterDays?: number;
  /** An asleep item was chosen: the page jumps to its row. */
  onJump?: (id: string) => void;
}

const idle = (days: number): string =>
  `in progress, no update for ${days} working ${days === 1 ? "day" : "days"}`;

const head = (ref: RefInfo): string =>
  ref.kind === "item" ? `${ref.type.name} ${ref.id}` : `Pull request ${ref.id}`;

/** The strip under the timeline, always drawn: what loads now, and the items asleep. */
export function TimelineFooter({ footer, asleepAfterDays = 1, onJump }: TimelineFooterProps) {
  const loading = footer?.loading ?? "";
  const asleep = footer?.asleep ?? [];
  return (
    <footer className={s.root}>
      {loading !== "" && (
        <span className={s.load} role="status">
          <span className={s.spinner} aria-hidden="true" />
          {loading}
        </span>
      )}
      {footer && asleep.length > 0 && (
        <span className={s.group}>
          <span className={s.key}>Asleep</span>
          {asleep.map((a) => {
            const text = `${head(a.ref)} · ${a.title} · ${idle(a.days)}`;
            return (
              <button
                key={a.id}
                type="button"
                className={s.item}
                title={text}
                aria-label={text}
                onClick={() => onJump?.(a.id)}
              >
                <Badge info={a.ref} title="" onOpenItem={undefined} />
              </button>
            );
          })}
        </span>
      )}
      {footer && asleep.length === 0 && asleepAfterDays <= 0 && (
        <span className={s.group}>
          <span className={s.muted} title="Asleep after days is 0 in the settings">
            Asleep check off
          </span>
        </span>
      )}
      {footer && asleep.length === 0 && asleepAfterDays > 0 && (
        <span className={s.group}>
          <span className={s.muted}>Nothing asleep</span>
        </span>
      )}
    </footer>
  );
}
