import { useState } from "react";
import type { ActivityEvent, ActivityModel } from "../../detailsProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Chip } from "../Chip/Chip.tsx";
import { Glyph, type GlyphName } from "../icons.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import { activityRows, type ActivityFilter } from "./activityRows.ts";
import s from "./ActivityList.module.css";

export interface ActivityListProps {
  activity: ActivityModel;
  /** The chosen chip ("all" by default). Controlled when given; the page keeps it across renders. */
  selectedKind?: ActivityFilter;
  onSelectKind?: (kind: ActivityFilter) => void;
  /** "Show all" is pressed. Controlled when given. */
  showAll?: boolean;
  onShowAll?: () => void;
  /** A click on the text of an event that has a `link`. */
  onOpenLink?: (url: string) => void;
}

const EMPTY_TEXT = "No state changes, pull requests or CI runs yet.";

/** The glyph and colour of an event that has no state ring. */
function iconOf(e: ActivityEvent): { glyph: GlyphName; tone: string } {
  switch (e.kind) {
    case "prCreated":
    case "prCompleted":
      return { glyph: "git-merge", tone: s.link! };
    case "push":
      return { glyph: "git-commit", tone: s.muted! };
    case "ci":
      if (e.result === "succeeded") return { glyph: "circle-check", tone: s.success! };
      if (e.result === "failed") return { glyph: "circle-x", tone: s.danger! };
      return { glyph: "circle", tone: s.muted! };
    case "vote": {
      const v = e.vote ?? 0;
      if (v >= 10) return { glyph: "circle-check", tone: s.success! };
      if (v > 0) return { glyph: "circle-check", tone: s.success! };
      if (v <= -10) return { glyph: "circle-x", tone: s.danger! };
      if (v < 0) return { glyph: "clock", tone: s.warning! };
      return { glyph: "circle", tone: s.muted! };
    }
    default:
      return { glyph: "circle", tone: s.muted! };
  }
}

function Icon({ event }: { event: ActivityEvent }) {
  if (event.kind === "state" && event.state)
    return <StateMarker state={event.state} ringOnly size="sm" />;
  const { glyph, tone } = iconOf(event);
  return <Glyph name={glyph} size={14} className={cx(s.glyph, tone)} />;
}

function Event({
  event,
  onOpenLink,
}: {
  event: ActivityEvent;
  onOpenLink?: (url: string) => void;
}) {
  const { link } = event;
  return (
    <li className={s.event}>
      <Hint text={event.day}>
        <span className={s.when} tabIndex={0}>
          {event.dateText}
        </span>
      </Hint>
      <span className={s.icon}>
        <Icon event={event} />
      </span>
      <span className={s.text}>
        {link ? (
          <Button variant="link" inline onClick={() => onOpenLink?.(link)}>
            {event.who ? <b className={s.who}>{event.who}</b> : null}
            {event.who ? " " : null}
            {event.text}
          </Button>
        ) : (
          <>
            {event.who ? <b className={s.who}>{event.who}</b> : null}
            {event.who ? " " : null}
            {event.text}
          </>
        )}
      </span>
    </li>
  );
}

function Skeleton() {
  return (
    <div className={s.skeleton} aria-busy="true" aria-label="Loading activity">
      {[s.w1, s.w2, s.w3].map((w) => (
        <div key={w} className={s.skRow}>
          <span className={cx(s.bar, s.skDate)} />
          <span className={cx(s.bar, w)} />
        </div>
      ))}
    </div>
  );
}

/**
 * The body of the details panel's Activity section (012): kind chips, the dated events, year
 * marks and "Show all". The section heading ("Activity", "14 events") is the page's.
 */
export function ActivityList({
  activity,
  selectedKind,
  onSelectKind,
  showAll,
  onShowAll,
  onOpenLink,
}: ActivityListProps) {
  const [ownKind, setOwnKind] = useState<ActivityFilter>("all");
  const [ownShowAll, setOwnShowAll] = useState(false);
  const kind = selectedKind ?? ownKind;
  const all = showAll ?? ownShowAll;

  if (activity.state !== "ready") return <Skeleton />;
  if (activity.events.length === 0) return <span className={s.empty}>{EMPTY_TEXT}</span>;

  const { rows, total, hidden } = activityRows(activity.events, kind, all, activity.spansYears);
  const select = (k: ActivityFilter) => {
    setOwnKind(k);
    onSelectKind?.(k);
  };
  const chips: { kind: ActivityFilter; label: string; count: number }[] = [
    { kind: "all", label: "All", count: activity.events.length },
    ...activity.kinds,
  ];

  return (
    <div className={s.root}>
      <div className={s.chips} role="group" aria-label="Filter activity">
        {chips.map((c) => (
          <Chip
            key={c.kind}
            label={c.label}
            count={c.count}
            pressed={c.kind === kind}
            onClick={() => select(c.kind)}
          />
        ))}
      </div>
      <ol className={s.list}>
        {rows.map((r) =>
          r.type === "year" ? (
            <li key={`y${r.year}`} className={s.year} aria-label={String(r.year)}>
              <span className={s.yearLabel}>{r.year}</span>
              <span className={s.rule} />
            </li>
          ) : (
            <Event key={r.event.date + r.event.text} event={r.event} onOpenLink={onOpenLink} />
          ),
        )}
      </ol>
      {hidden > 0 ? (
        <span className={s.more}>
          <Button
            variant="link"
            compact
            onClick={() => {
              setOwnShowAll(true);
              onShowAll?.();
            }}
          >
            Show all {total}
          </Button>
        </span>
      ) : null}
    </div>
  );
}
