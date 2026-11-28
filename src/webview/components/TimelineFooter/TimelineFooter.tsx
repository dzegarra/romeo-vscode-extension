import type { Footer } from "../../../core/timeline/types.ts";
import s from "./TimelineFooter.module.css";

export interface TimelineFooterProps {
  footer: Footer;
  /** An asleep item was chosen: the page jumps to its row. */
  onJump?: (id: string) => void;
}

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
            <button key={a.id} type="button" className={s.item} onClick={() => onJump?.(a.id)}>
              {a.title}
            </button>
          ))}
        </span>
      )}
    </footer>
  );
}
