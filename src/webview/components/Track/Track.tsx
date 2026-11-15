import type { StationId, StationState, TrackModel } from "../../protocol.ts";
import { cx } from "../cx.ts";
import s from "./Track.module.css";

export interface TrackProps {
  track: TrackModel;
  /** `compact`: six small segments and no caption (010 story 3.9). */
  density?: "normal" | "compact";
}

const STATE_CLASS: Record<StationState, string | undefined> = {
  passed: s.passed,
  inFlight: s.inFlight,
  yourMove: s.yourMove,
  notReached: undefined,
};

/** Short names under the segments: six full names do not fit 260 px (the tooltips have them). */
const SHORT: Record<StationId, string> = {
  branch: "Branch",
  pullRequest: "PR",
  ci: "CI",
  review: "Review",
  readyToMerge: "Merge",
  finished: "Done",
};

const MORE = /^\+\d+ PRs?$/;

/** The caption in words: the station to look at (coloured), its label, "+N PRs" (010 story 3). */
function Caption({ track }: { track: TrackModel }) {
  const at = track.stations.find((st) => st.id === track.lookAt);
  if (!at || !track.caption) return null;
  // Under its own segment: it grows to the right from the first three columns, to the left from
  // the last three, so the text always stays inside the track and points at its segment.
  const index = track.stations.indexOf(at);
  const right = index >= 3;
  const place = {
    gridColumn: right ? `1 / ${index + 2}` : `${index + 1} / 7`,
    textAlign: right ? ("right" as const) : ("left" as const),
  };
  if (at.state === "passed")
    return (
      <p className={s.caption} style={place}>
        Done
      </p>
    );
  const [name = "", ...rest] = track.caption.split(" · ");
  const more = rest.length > 0 && MORE.test(rest[rest.length - 1]!) ? rest.pop() : undefined;
  // Not reached yet: the next step of the work (a removed item has only its word).
  const next = at.state === "notReached" && name !== track.caption;
  return (
    <p className={s.caption} style={place} data-caption="">
      {next ? "Next: " : null}
      <span className={cx(s.current, STATE_CLASS[at.state])}>{name}</span>
      {rest.length > 0 ? ` · ${rest.join(" · ")}` : null}
      {more ? <span className={s.more}> {more}</span> : null}
    </p>
  );
}

/**
 * The track of a work item: six segments, one per station (Branch, Pull request, CI, Review,
 * Ready to merge, Finished), and under them the station to look at in words (010 story 3). The
 * state is the segment's colour and also its shape: in flight is striped, your move is taller,
 * not reached is hollow, so none relies on colour alone (FR-015).
 */
export function Track({ track, density }: TrackProps) {
  const compact = density === "compact";
  return (
    <div className={cx(s.root, compact && s.compact)} data-track="" data-look-at={track.lookAt}>
      <ol className={s.bars} aria-label="Track">
        {track.stations.map((st) => (
          <li
            key={st.id}
            className={cx(
              s.station,
              STATE_CLASS[st.state],
              !compact && st.id === track.lookAt && s.lookAt,
            )}
            data-station={st.id}
            data-state={st.state}
            title={st.text}
            aria-label={st.text}
          />
        ))}
      </ol>
      {compact ? null : (
        <ol className={s.names} aria-hidden="true">
          {track.stations.map((st) => (
            <li key={st.id} className={cx(st.id === track.lookAt && s.nameLookAt)}>
              {SHORT[st.id]}
            </li>
          ))}
        </ol>
      )}
      {compact ? null : (
        <div className={s.captionRow}>
          <Caption track={track} />
        </div>
      )}
    </div>
  );
}
