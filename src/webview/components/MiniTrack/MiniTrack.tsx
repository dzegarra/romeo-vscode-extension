import { currentStation, type Station, type StationState } from "../../../core/track/stations.ts";
import { cx } from "../cx.ts";
import { TrackCaption } from "../TrackBars/TrackCaption.tsx";
import { SHORT_NAMES, segmentTitle, stationText } from "../TrackBars/trackText.ts";
import s from "./MiniTrack.module.css";

export interface MiniTrackProps {
  /** The six stations, in order. */
  stations: readonly Station[];
  /** Bars only (a compact row): no labels and no line under them. */
  compact?: boolean;
  /** The facts are not known (links not read): the line says why, every segment is not reached. */
  notKnown?: string;
  /** The work item was removed: every segment is grey and the line says Done, then removed. */
  removed?: boolean;
  /** What the track does not show when several PRs are open at once: "+1 PR". */
  more?: string;
  /** The tooltip of the bars-only form; by default one line per station. */
  title?: string;
}

const STATE: Record<StationState, string | undefined> = {
  passed: s.passed,
  inFlight: s.inFlight,
  yourMove: s.yourMove,
  broken: s.broken,
  notReached: undefined,
};

/**
 * The track of a card: six short bars, each with its short name under it, the station to look at
 * outlined and bold, and the line naming it. `compact` keeps the bars alone.
 */
export function MiniTrack({ stations, compact, notKnown, removed, more, title }: MiniTrackProps) {
  const grey = !!notKnown || !!removed;
  const current = grey ? undefined : currentStation(stations);
  const text =
    title ?? stations.map((st) => segmentTitle(st, !!notKnown).replace("\n", " · ")).join("\n");
  if (compact)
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
  return (
    <div className={s.strip} data-track="" data-look-at={current?.id}>
      <ol className={s.stations} aria-label="Track">
        {stations.map((st) => (
          <li
            key={st.id}
            className={cx(s.station, !grey && STATE[st.state], current === st && s.on)}
            data-station={st.id}
            data-state={grey ? "notReached" : st.state}
            title={segmentTitle(st, !!notKnown)}
            aria-label={stationText(st, !!notKnown)}
          >
            <i className={cx(s.bar, current === st && s.current)} />
            <b className={s.name} aria-hidden="true">
              {SHORT_NAMES[st.id]}
            </b>
          </li>
        ))}
      </ol>
      <TrackCaption
        current={current}
        stations={stations}
        more={more}
        notKnown={notKnown}
        removed={removed}
      />
    </div>
  );
}
