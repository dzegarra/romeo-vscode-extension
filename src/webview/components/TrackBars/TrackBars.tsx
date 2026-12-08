import { currentStation, type Station, type StationState } from "../../../core/track/stations.ts";
import { cx } from "../cx.ts";
import s from "./TrackBars.module.css";
import { TrackCaption } from "./TrackCaption.tsx";
import { FULL_NAMES, SHORT_NAMES, segmentTitle, stationText } from "./trackText.ts";

export interface TrackBarsProps {
  /** The six stations, in order. */
  stations: readonly Station[];
  /** The accessible name of the list of stations: "Track of 24". */
  label: string;
  /** The name of each station under its segment: none, the short ones (a card), or the full ones. */
  names?: "none" | "short" | "full";
  /** The facts are not known: the segments are not reached and the line says why ("links not read"). */
  notKnown?: string;
}

const STATE_CLASS: Record<StationState, string | undefined> = {
  passed: s.passed,
  inFlight: s.inFlight,
  yourMove: s.yourMove,
  attention: s.yourMove,
  broken: s.broken,
  notReached: undefined,
};

const TEXT_CLASS: Record<StationState, string | undefined> = {
  passed: undefined,
  inFlight: s.textInFlight,
  yourMove: s.textYourMove,
  attention: s.textYourMove,
  broken: s.textBroken,
  notReached: undefined,
};

/** The six stations of a PR: one segment each, the names, then the station to look at in words. */
export function TrackBars({ stations, label, names = "none", notKnown }: TrackBarsProps) {
  const grey = !!notKnown;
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
            title={segmentTitle(st, !!notKnown)}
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
      <TrackCaption current={current} stations={stations} notKnown={notKnown} />
    </div>
  );
}
