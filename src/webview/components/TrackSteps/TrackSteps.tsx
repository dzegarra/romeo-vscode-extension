import { currentStation, type Station, type StationState } from "../../../core/track/stations.ts";
import type { Track } from "../../../core/track/track.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./TrackSteps.module.css";
import { FULL_NAMES, stationText } from "../TrackBars/trackText.ts";

export interface TrackStepsProps {
  /** The track of the work item (`buildTrack`): stations, the one to look at, "+N PRs". */
  track: Track;
  /** The accessible name of the list of stations. */
  label?: string;
}

const STATE_CLASS: Record<StationState, string | undefined> = {
  passed: s.passed,
  inFlight: s.inFlight,
  yourMove: s.yourMove,
  broken: s.broken,
  notReached: undefined,
};

/** The glyph after a station's name, so the state is not only a colour (FR-015). */
function StateGlyph({ state }: { state: StationState }) {
  if (state === "passed") return <Glyph name="check" size={12} />;
  if (state === "yourMove") return <Glyph name="alert" size={12} />;
  return null;
}

/**
 * The track of the Details panel: the six stations as bars, each with its full name, a glyph for
 * the state and its lead and detail; the station to look at is outlined. Six columns, three on a narrow box.
 * Unknown facts leave a station not reached and say nothing about it.
 */
export function TrackSteps({ track, label = "Track" }: TrackStepsProps) {
  // A removed item: nothing reached, and the Done station says "removed" (buildTrack).
  const removed =
    track.stations.every((st) => st.state === "notReached") &&
    track.stations.find((st) => st.id === "done")?.lead === "removed";
  const current = removed ? undefined : currentStation(track.stations);
  const more = track.morePrs
    ? `+${track.morePrs} more PR${track.morePrs === 1 ? "" : "s"}`
    : undefined;
  return (
    <div className={s.box} data-track="" data-look-at={removed ? undefined : track.lookAt}>
      <ol className={s.steps} aria-label={label}>
        {track.stations.map((st: Station) => {
          const state = removed ? "notReached" : st.state;
          return (
            <li
              key={st.id}
              className={cx(s.col, !removed && STATE_CLASS[st.state], current === st && s.current)}
              data-station={st.id}
              data-state={state}
              title={stationText(st)}
              aria-label={stationText(st)}
            >
              <span className={s.bar} />
              <span className={s.name}>
                <span className={s.glyph} aria-hidden="true">
                  <StateGlyph state={state} />
                </span>
                <span>{FULL_NAMES[st.id]}</span>
              </span>
              {st.lead ? (
                <span className={cx(s.nt, s.lead, st.leadIsBranch && s.mono)}>{st.lead}</span>
              ) : null}
              {st.detail ? <span className={s.nt}>{st.detail}</span> : null}
            </li>
          );
        })}
      </ol>
      {more ? (
        <p className={s.more} data-caption="">
          {more}
        </p>
      ) : null}
    </div>
  );
}
