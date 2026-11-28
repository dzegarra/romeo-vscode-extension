import type { Footer } from "../../../core/timeline/types.ts";
import { Badge } from "../TimelineRow/parts.tsx";
import s from "./TimelineFooter.module.css";

export interface TimelineFooterProps {
  footer: Footer;
  /** An asleep item was chosen: the page jumps to its row. */
  onJump?: (id: string) => void;
}

const idle = (days: number): string =>
  `in progress, no update for ${days} working ${days === 1 ? "day" : "days"}`;

/** The strip under the timeline: what loads now, and the items asleep. */
export function TimelineFooter({ footer, onJump }: TimelineFooterProps) {
  const { loading, asleep } = footer;
  if (loading === "" && asleep.length === 0) return null;
  return (
    <footer className={s.root}>
      {loading !== "" && (
        <span className={s.load} role="status">
          <span className={s.spinner} aria-hidden="true" />
          {loading}
        </span>
      )}
      {asleep.length > 0 && (
        <span className={s.group}>
          <span className={s.key}>Asleep</span>
          {asleep.map((a) => (
            <button
              key={a.id}
              type="button"
              className={s.item}
              title={`${a.title}: ${idle(a.days)}`}
              aria-label={`${a.title}: ${idle(a.days)}`}
              onClick={() => onJump?.(a.id)}
            >
              <Badge info={a.ref} title={a.title} onOpenItem={undefined} />
              <span className={s.days}>{idle(a.days)}</span>
            </button>
          ))}
        </span>
      )}
    </footer>
  );
}
