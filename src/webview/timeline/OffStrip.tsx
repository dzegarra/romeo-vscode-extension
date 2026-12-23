// Who is off, above each day of the Sprint timeline's axis in Whole team (015 US4): the content of the axis's `custom` row.
import { useState } from "react";
import type { TimeScale } from "../../core/board/timeScale.ts";
import type { AxisDay, OffPerson } from "../../core/timeline/types.ts";
import { useMyKey, usePhoto } from "../avatars.tsx";
import { cx } from "../components/cx.ts";
import { Avatar } from "../components/Avatar/Avatar.tsx";
import s from "./OffStrip.module.css";

/** Most avatars drawn above one day; the rest is "+N". */
export const OFF_AVATARS = 3;

/**
 * How many avatars fit above one day of this width: 20 px circles overlapping by 2 px (the initials stay readable), and the
 * "+N" pill (16 px; 22 px from +10) when somebody is left out. 0: only the pill, with the count (a very narrow day).
 */
export function offAvatarsFit(total: number, dayWidth: number): number {
  const width = (k: number, pill: number): number =>
    4 + 20 + 18 * (k - 1) + (pill > 0 ? pill - 2 : 0);
  if (total <= OFF_AVATARS && width(total, 0) <= dayWidth) return total;
  for (let k = Math.min(OFF_AVATARS, total - 1); k >= 1; k--) {
    if (width(k, total - k >= 10 ? 22 : 16) <= dayWidth) return k;
  }
  return 0;
}

/** "Off on We 4: Ana, You": the others by name, the user last. */
export function offTitle(label: string, people: readonly OffPerson[]): string {
  const names = [
    ...people.filter((p) => !p.you).map((p) => p.name),
    ...(people.some((p) => p.you) ? ["You"] : []),
  ];
  return `Off on ${label}: ${names.join(", ")}`;
}

/**
 * The user, off: the amber ring in place of the accent one, in the same 20 px box. With a photo it
 * is drawn inside the ring and the box has the separation line of the other avatars (it stays
 * apart from the one under it); without one (or when it cannot be drawn), today's amber "Y".
 */
function YouOff() {
  const photo = usePhoto(useMyKey());
  const [failed, setFailed] = useState<string>();
  const shown = photo !== undefined && photo !== failed ? photo : undefined;
  return (
    <span className={cx(s.me, shown && s.mePhoto)}>
      {shown ? (
        <img className={s.meImg} src={shown} alt="" onError={() => setFailed(shown)} />
      ) : (
        "Y"
      )}
    </span>
  );
}

/** The avatars of who is off on a day: the user (amber ring) first, then by name, `+N` after three. */
export function OffAvatars({
  people,
  dayWidth,
  title,
}: {
  people: readonly OffPerson[];
  dayWidth: number;
  title: string;
}) {
  const ordered = [...people.filter((p) => p.you), ...people.filter((p) => !p.you)];
  const shown = offAvatarsFit(ordered.length, dayWidth);
  const left = ordered.length - shown;
  const seen = new Map<string, number>();
  return (
    <span className={s.offs} title={title} role="img" aria-label={title}>
      {ordered.slice(0, shown).map((p) => {
        if (p.you) return <YouOff key="you" />;
        // By key; else by name, and the n-th of a name without a key is its own (React keys are unique).
        const key = p.personKey
          ? `k:${p.personKey}`
          : `n:${p.name}:${String(seen.set(p.name, (seen.get(p.name) ?? 0) + 1).get(p.name))}`;
        return (
          <span key={key} className={s.av}>
            <Avatar name={p.name} person={p.personKey} size="sm" />
          </span>
        );
      })}
      {left > 0 && (
        <span className={cx(s.more, left >= 10 && s.wide)}>
          {shown === 0 ? left : `+${String(left)}`}
        </span>
      )}
    </span>
  );
}

export interface OffStripProps {
  days: readonly AxisDay[];
  /** The scale whose days are `days` (index for index). */
  scale: TimeScale;
  /** Px from the left of the days where the strip's box starts (`render({ x })` of the axis's custom row). */
  x?: number;
}

/** Who is off on each day of the axis (015 US4): the content of the axis's custom row. */
export function OffStrip({ days, scale, x = 0 }: OffStripProps) {
  return (
    <div className={s.strip} data-off-strip="team">
      {days.map((d, i) => {
        const people = d.off;
        const at = scale.days[i];
        if (!people || people.length === 0 || !at) return null;
        return (
          <span
            key={d.date}
            className={s.offCell}
            style={{ left: at.x - x, width: at.w }}
            data-off-day={d.date}
          >
            <OffAvatars
              people={people}
              dayWidth={scale.pxPerDay}
              title={offTitle(d.label, people)}
            />
          </span>
        );
      })}
    </div>
  );
}
