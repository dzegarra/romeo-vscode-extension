import {
  Fragment,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useState,
  type RefObject,
} from "react";
import {} from "../../../core/planner/dates.ts";
import { POPOVER_WIDTH } from "../Popover/Popover.tsx";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { RenderCount } from "../../pageStore.ts";
import { cx } from "../cx.ts";
import { type ActivityInfo, type DayBar } from "./model.ts";
import s from "./SharedCapacity.module.css";
import { TimeUnit, hText, infoOf } from "./shared.ts";

/** The day card's distance from the day it describes (--space-2). */
export const CARD_GAP = 8;

/** The card's name of an activity: "No activity" for the unassigned one. */
const cardLabel = (activities: readonly ActivityInfo[], key: string): string =>
  key === "" ? "No activity" : infoOf(activities, key).label;

/** The blue dot of a row typed on this screen and not applied yet. */
function EditedDot() {
  return <i className={s.editedDot} aria-label="Changed here, not applied yet" />;
}

/**
 * The day card on baby-ui's popover, portalled: a person's section is a stacking context (`contain`), so a card
 * drawn inside it would pass under the sections below. It sits outside the strip, or the strip would get its pointer events.
 */
export function DayCard({
  bar,
  strip,
  left,
  width,
  onClose,
  ...content
}: {
  /** The hovered day; none: the card is closed. */
  bar: DayBar | undefined;
  target: number;
  activities: readonly ActivityInfo[];
  /** The person's strip of days, and the day's place in it. */
  strip: RefObject<HTMLDivElement | null>;
  left: number;
  width: number;
  onClose: () => void;
}) {
  // The portal takes its tokens from the nearest themed ancestor (Storybook), else the body.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  useLayoutEffect(
    () => setThemed(strip.current?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null),
    [strip],
  );
  // The card keeps its last day while it leaves, so it neither empties nor jumps during the exit.
  const last = useRef<{ bar: DayBar; left: number; width: number } | undefined>(undefined);
  if (bar) last.current = { bar, left, width };
  const shown = last.current;
  // Base UI does not animate a popover that mounts already open: the first render is closed.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (bar) setReady(true);
  }, [bar]);
  // A new anchor per day makes the popup move to it.
  const anchor = useMemo(
    () => ({
      getBoundingClientRect: () => {
        const r = strip.current?.getBoundingClientRect();
        return r && shown
          ? new DOMRect(r.left + shown.left, r.top, shown.width, r.height)
          : new DOMRect();
      },
    }),
    [strip, shown?.left, shown?.width],
  );
  if (!shown) return null;
  return (
    <Popover
      open={bar !== undefined && ready}
      onOpenChange={(next, details) => {
        if (!next && details.reason === "escape-key") onClose();
      }}
    >
      <PopoverContent
        anchor={anchor}
        {...(themed ? { container: themed } : {})}
        side="bottom"
        align="start"
        sideOffset={CARD_GAP}
        initialFocus={false}
        finalFocus={false}
        role="status"
        className={s.card}
        style={{ width: POPOVER_WIDTH }}
      >
        <DayCardContent bar={shown.bar} {...content} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * What makes a day (FR-002): the total in hours, a meter against the target with the verdict in words, the
 * activities summed over the teams and the teams summed over activities. Rows never wrap: the full name is the title.
 */
function DayCardContent({
  bar,
  target,
  activities,
}: {
  bar: DayBar;
  target: number;
  activities: readonly ActivityInfo[];
}) {
  const u = useContext(TimeUnit).short;
  if (bar.off)
    return (
      <>
        <div className={s.cardHead}>
          <b>{bar.label}</b>
        </div>
        <div className={s.cardOff}>
          <span className={s.cardEmoji} aria-hidden>
            {"🏖️"}
          </span>
          <span>
            <b className={s.cardStrong}>Day off</b>
            <br />
            <span className={s.cardMuted}>In every team. No capacity expected.</span>
          </span>
        </div>
      </>
    );
  const cap = target * 1.5;
  const pct = (h: number): string => `${String((Math.min(Math.max(h, 0), cap) / cap) * 100)}%`;
  const diff = Math.round((bar.total - target) * 10) / 10;
  // Past 1.5 × the target the meter is full: the activities shrink in proportion and a cut marks the end.
  const cut = bar.total > cap;
  const k = cut ? cap / bar.total : 1;
  const { card } = bar;
  const empty = card.activities.length === 0 && card.teams.length === 0;
  const anyEdited = card.activities.some((g) => g.edited) || card.teams.some((r) => r.edited);
  return (
    <>
      <div className={s.cardHead}>
        <b>{bar.label}</b>
        <span className={s.cardTotal}>{`${hText(bar.total)} ${u}`}</span>
      </div>
      <RenderCount id="Cap.Meter">
        <div className={s.meter} aria-hidden>
          {bar.segments.map((g) => (
            <b
              key={g.key}
              className={s.meterSeg}
              style={{ width: pct(g.hours * k), background: infoOf(activities, g.key).colour }}
            />
          ))}
          {cut && <i className={s.meterCut} />}
          <i className={s.meterTarget} style={{ left: pct(target) }} />
          {diff > 0 && (
            <i
              className={s.meterOver}
              style={{ left: pct(target), width: pct(Math.min(bar.total, cap) - target) }}
            />
          )}
          {diff < 0 && (
            <i
              className={s.meterUnder}
              style={{ left: pct(bar.total), width: pct(target - bar.total) }}
            />
          )}
        </div>
      </RenderCount>
      <div className={cx(s.cardVerdict, diff > 0 ? s.so : diff < 0 ? s.su : s.ok)}>
        {diff > 0
          ? `${hText(diff)} ${u} over the ${hText(target)} ${u} target`
          : diff < 0
            ? `${hText(-diff)} ${u} under the ${hText(target)} ${u} target`
            : `On the ${hText(target)} ${u} target`}
      </div>
      {empty ? (
        <div className={s.cardMuted}>No capacity declared in any team for this day.</div>
      ) : (
        <>
          <div className={s.cardSection}>
            <span className={s.cardLabel}>Activities</span>
            <div className={s.cardRows}>
              {card.activities.map((g) => {
                const label = cardLabel(activities, g.key);
                return (
                  <Fragment key={g.key}>
                    <i
                      className={s.swatch}
                      style={{ ["--c" as string]: infoOf(activities, g.key).colour }}
                    />
                    <span className={s.cardName} title={label}>
                      {label}
                    </span>
                    <span className={s.cardHours}>
                      {g.edited && <EditedDot />}
                      {`${hText(g.hours)} ${u}`}
                    </span>
                  </Fragment>
                );
              })}
            </div>
          </div>
          <div className={s.cardSection}>
            <span className={s.cardLabel}>Teams</span>
            <div className={s.cardRows}>
              {card.teams.map((r) => (
                <Fragment key={r.team}>
                  <TeamBadge name={r.team} size="sm" />
                  <span className={s.cardName} title={r.team}>
                    {r.team}
                  </span>
                  <span className={cx(s.cardHours, r.teamOff && s.cardMuted)}>
                    {r.edited && <EditedDot />}
                    {r.teamOff ? "Team day off" : `${hText(r.hours)} ${u}`}
                  </span>
                </Fragment>
              ))}
            </div>
          </div>
          {anyEdited && (
            <div className={s.cardFoot}>
              <EditedDot />
              Changed here, not applied yet
            </div>
          )}
        </>
      )}
    </>
  );
}
