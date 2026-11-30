import type { ReactNode } from "react";
import { currentStation, type Station, type StationState } from "../../../core/track/stations.ts";
import { cx } from "../cx.ts";
import s from "./TrackBars.module.css";
import { FULL_NAMES, SHORT_NAMES, stationText } from "./trackText.ts";

export interface TrackBarsProps {
  /** The six stations, in order. */
  stations: readonly Station[];
  /** The accessible name of the list of stations: "Track of 24". */
  label: string;
  /** The name of each station under its segment: none, the short ones (a card), or the full ones. */
  names?: "none" | "short" | "full";
  /** What the track does not show when several PRs are open at once: "+1 PR". */
  more?: string;
  /** The facts are not known: the segments are not reached and the line says why ("links not read"). */
  notKnown?: string;
  /** The work item was removed: grey segments, and the line says Done, then removed. */
  removed?: boolean;
}

const STATE_CLASS: Record<StationState, string | undefined> = {
  passed: s.passed,
  inFlight: s.inFlight,
  yourMove: s.yourMove,
  broken: s.broken,
  notReached: undefined,
};

const TEXT_CLASS: Record<StationState, string | undefined> = {
  passed: undefined,
  inFlight: s.textInFlight,
  yourMove: s.textYourMove,
  broken: s.textBroken,
  notReached: undefined,
};

/** The line under the strip: the station to look at, and why. */
function Caption({
  current,
  stations,
  more,
  notKnown,
  removed,
}: {
  current: Station | undefined;
  stations: readonly Station[];
  more: string | undefined;
  notKnown: string | undefined;
  removed: boolean | undefined;
}) {
  let text: ReactNode;
  if (notKnown) text = `Not known: ${notKnown}`;
  else if (removed)
    text = (
      <>
        <b>Done</b> · removed
      </>
    );
  else if (!current) {
    // Everything passed: Done, with what the last station says ("PR merged, every task done").
    const note = stations.find((st) => st.id === "done")?.note;
    text = (
      <>
        <b>Done</b>
        {note ? ` · ${note}` : ""}
      </>
    );
  } else if (current.state === "notReached") {
    text = (
      <>
        Next: <b>{FULL_NAMES[current.id]}</b>
        {current.note ? ` · ${current.note}` : ""}
      </>
    );
  } else {
    text = (
      <>
        <b className={TEXT_CLASS[current.state]}>{FULL_NAMES[current.id]}</b>
        {current.note ? ` · ${current.note}` : ""}
      </>
    );
  }
  return (
    <p className={s.caption} data-caption="">
      {text}
      {more ? (
        <>
          {" "}
          <span className={s.more}>{more}</span>
        </>
      ) : null}
    </p>
  );
}

/** The six stations: one segment each, then the station to look at in words. */
export function TrackBars({
  stations,
  label,
  names = "none",
  more,
  notKnown,
  removed,
}: TrackBarsProps) {
  const grey = !!notKnown || !!removed;
  const current = grey ? undefined : currentStation(stations);
  const nameOf = names === "short" ? SHORT_NAMES : FULL_NAMES;
  return (
    <div className={s.track} data-track="" data-look-at={current?.id}>
      <ol className={s.bars} aria-label={label}>
        {stations.map((st) => (
          <li
            key={st.id}
            className={cx(s.station, !grey && STATE_CLASS[st.state], current === st && s.current)}
            data-station={st.id}
            data-state={grey ? "notReached" : st.state}
            title={stationText(st, !!notKnown)}
            aria-label={stationText(st, !!notKnown)}
          />
        ))}
      </ol>
      {names !== "none" ? (
        <ol className={s.names} aria-hidden="true">
          {stations.map((st) => (
            <li
              key={st.id}
              className={cx(current === st && s.on, current === st && TEXT_CLASS[st.state])}
            >
              {nameOf[st.id]}
            </li>
          ))}
        </ol>
      ) : null}
      <Caption
        current={current}
        stations={stations}
        more={more}
        notKnown={notKnown}
        removed={removed}
      />
    </div>
  );
}
