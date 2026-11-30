import type { Station } from "../../../core/track/stations.ts";
import { cx } from "../cx.ts";
import { stationText } from "../TrackBars/trackText.ts";
import s from "./MiniTrack.module.css";

export interface MiniTrackProps {
  /** The six stations, in order. */
  stations: readonly Station[];
  /** The facts are not known (links not read): every segment is drawn as not reached. */
  notKnown?: boolean;
  /** The work item was removed: every segment is grey. */
  removed?: boolean;
  /** The tooltip; by default one line per station. */
  title?: string;
}

/** The track of a card or a row: six small segments, the details in the tooltip. */
export function MiniTrack({ stations, notKnown, removed, title }: MiniTrackProps) {
  const text = title ?? stations.map((st) => stationText(st, notKnown)).join("\n");
  return (
    <span className={s.mini} role="img" aria-label={text} title={text}>
      {stations.map((st) => (
        <span
          key={st.id}
          className={cx(s.station, !notKnown && !removed && s[st.state])}
          data-station={st.id}
          data-state={notKnown || removed ? "notReached" : st.state}
        />
      ))}
    </span>
  );
}
