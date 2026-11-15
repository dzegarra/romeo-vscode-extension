import { AnimatePresence, motion } from "motion/react";
import { FOLD } from "../../motion.tsx";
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

/** The colour of a label: only the colour, none of the segment's fill, stripes or height. */
const TEXT_CLASS: Record<StationState, string | undefined> = {
  passed: s.textPassed,
  inFlight: s.textInFlight,
  yourMove: s.textYourMove,
  notReached: undefined,
};

const MORE = /^\+\d+ PRs?$/;

const STATE_WORD: Partial<Record<StationState, string>> = {
  yourMove: "your move",
  inFlight: "in flight",
};

/**
 * The caption under the segment to look at, aligned to its left edge: the state label only
 * (failed, draft, a state name), not the station's name again, then "+N PRs" (010 story 3).
 */
function Caption({ track }: { track: TrackModel }) {
  const at = track.stations.find((st) => st.id === track.lookAt);
  if (!at || !track.caption) return null;
  const index = track.stations.indexOf(at);
  const style = { gridColumn: `${index + 1} / 7` };
  if (at.state === "passed")
    return (
      <p className={s.caption} style={style}>
        Done
      </p>
    );
  const [, ...rest] = track.caption.split(" · ");
  const more = rest.length > 0 && MORE.test(rest[rest.length - 1]!) ? rest.pop() : undefined;
  const label = rest.join(" · ") || STATE_WORD[at.state];
  if (!label && !more) return null;
  return (
    <p className={s.caption} style={style} data-caption="">
      {label ? <span className={cx(s.current, TEXT_CLASS[at.state])}>{label}</span> : null}
      {more ? (
        <span className={s.more}>
          {label ? " " : ""}
          {more}
        </span>
      ) : null}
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
          <motion.li
            key={st.id}
            layout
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
      <AnimatePresence initial={false}>
        {compact ? null : (
          <motion.div key="more" className={s.below} {...FOLD} style={{ overflow: "hidden" }}>
            <ol className={s.names} aria-hidden="true">
              {track.stations.map((st) => (
                <li key={st.id} className={cx(st.id === track.lookAt && s.nameLookAt)}>
                  {SHORT[st.id]}
                </li>
              ))}
            </ol>
            <div className={s.captionRow}>
              <Caption track={track} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
