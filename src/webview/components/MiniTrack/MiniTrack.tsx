import type { Station, StationState } from "../../../core/track/stations.ts";
import { cx } from "../cx.ts";
import { segmentTitle } from "../TrackBars/trackText.ts";
import s from "./MiniTrack.module.css";

export interface MiniTrackProps {
  /** The six stations of a pull request, in order. */
  stations: readonly Station[];
  /** The facts are not known (links not read): every bar is not reached. */
  notKnown?: string;
  /** The work item was removed: every bar is grey. */
  removed?: boolean;
  /** The tooltip; by default one line per station. */
  title?: string;
}

const STATE: Record<StationState, string | undefined> = {
  passed: s.passed,
  inFlight: s.inFlight,
  yourMove: s.yourMove,
  attention: s.yourMove,
  broken: s.broken,
  notReached: undefined,
};

/**
 * The track of one pull request in a row: six short bars, an image named by its tooltip. The names
 * and the line naming the station to look at are the row's (PrTracks) or TrackBars'.
 */
export function MiniTrack({ stations, notKnown, removed, title }: MiniTrackProps) {
  const grey = !!notKnown || !!removed;
  const text =
    title ?? stations.map((st) => segmentTitle(st, !!notKnown).replace("\n", " · ")).join("\n");
  return (
    <span className={s.mini} role="img" aria-label={text} title={text}>
      {stations.map((st) => (
        <span
          key={st.id}
          className={cx(s.bar, !grey && STATE[st.state])}
          data-station={st.id}
          data-state={grey ? "notReached" : st.state}
        />
      ))}
    </span>
  );
}
