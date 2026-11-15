import type { StationState, TrackModel } from "../../protocol.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./Track.module.css";

export interface TrackProps {
  track: TrackModel;
  /** `compact`: six small segments and no caption (010 story 3.9). */
  density?: "normal" | "compact";
}

/** The mark of each state, so no state relies on colour alone (010 FR-015). */
const MARK: Record<StationState, "check" | "dot" | "arrow" | null> = {
  passed: "check",
  inFlight: "dot",
  yourMove: "arrow",
  notReached: null,
};

/**
 * The track of a work item: Branch, Pull request, CI, Review, Ready to merge, Finished (010
 * story 3). Passed is a filled circle with a check, in flight a ring with a dot, the user's move
 * a filled diamond, not reached a dashed ring. The caption names the station to look at.
 */
export function Track({ track, density }: TrackProps) {
  const compact = density === "compact";
  return (
    <div className={cx(s.root, compact && s.compact)} data-track="" data-look-at={track.lookAt}>
      <ol className={s.stations} aria-label="Track">
        {track.stations.map((st) => (
          <li
            key={st.id}
            className={cx(s.station, st.id === track.lookAt && s.lookAt)}
            data-station={st.id}
            data-state={st.state}
            title={st.text}
            aria-label={st.text}
          >
            <span className={s.node} aria-hidden="true">
              {compact ? null : MARK[st.state] === "check" ? (
                <Glyph name="check" size={9} />
              ) : MARK[st.state] === "arrow" ? (
                <span className={s.arrow} />
              ) : MARK[st.state] === "dot" ? (
                <span className={s.dot} />
              ) : null}
            </span>
          </li>
        ))}
      </ol>
      {compact || !track.caption ? null : (
        <span className={s.caption} data-caption="">
          {track.caption}
        </span>
      )}
    </div>
  );
}
