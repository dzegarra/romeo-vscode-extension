import { AnimatePresence, motion } from "motion/react";
import { FOLD } from "../../motion.tsx";
import type { StationId, StationState } from "../../../core/track/stations.ts";
import { stationTitle } from "../../../core/track/stations.ts";
import type { Track as TrackModel } from "../../../core/track/track.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./Track.module.css";

export interface TrackProps {
  track: TrackModel;
  /**
   * `compact`: six small segments and no caption (010 story 3.9). `wide`: markers on a line with
   * the full names and a note each, for the details panel (012 story 3).
   */
  density?: "normal" | "compact" | "wide";
}

const STATE_CLASS: Record<StationState, string | undefined> = {
  passed: s.passed,
  inFlight: s.inFlight,
  yourMove: s.yourMove,
  broken: undefined,
  notReached: undefined,
};

/** Short names under the segments: six full names do not fit 260 px (the tooltips have them). */
const SHORT: Record<StationId, string> = {
  branch: "Branch",
  pullRequest: "PR",
  ci: "CI",
  review: "Review",
  readyToMerge: "Merge",
  done: "Done",
};

/** The colour of a label: only the colour, none of the segment's fill, stripes or height. */
const TEXT_CLASS: Record<StationState, string | undefined> = {
  passed: s.textPassed,
  inFlight: s.textInFlight,
  yourMove: s.textYourMove,
  broken: undefined,
  notReached: undefined,
};

/** The full names of the wide density, which has the room for them. */
const FULL: Record<StationId, string> = {
  branch: "Branch",
  pullRequest: "Pull request",
  ci: "CI",
  review: "Review",
  readyToMerge: "Ready to merge",
  done: "Done",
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
  if (density === "wide") return <WideTrack track={track} />;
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
            title={stationTitle(st)}
            aria-label={stationTitle(st)}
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

/** The note under a station's name: its own label, else what the caption says of the station to look at. */
function noteOf(track: TrackModel, st: TrackModel["stations"][number]): string | undefined {
  if (st.note) return st.note;
  if (st.id !== track.lookAt || st.state === "passed") return undefined;
  const [, ...rest] = track.caption.split(" · ");
  if (rest.length > 0 && MORE.test(rest[rest.length - 1]!)) rest.pop();
  return rest.join(" · ") || STATE_WORD[st.state];
}

const MARK_CLASS: Record<StationState, string> = {
  passed: s.markPassed!,
  inFlight: s.markInFlight!,
  yourMove: s.markYourMove!,
  broken: s.markYourMove!,
  notReached: s.markNotReached!,
};

/**
 * The wide density: the six stations as markers on a line, each with its full name and a note
 * (where the branch is, the CI result, who the review waits for). The marker's shape says the
 * state as well as its colour: a check, a bar, a half fill, a dashed ring (FR-015).
 */
function WideTrack({ track }: { track: TrackModel }) {
  const last = track.stations.length - 1;
  return (
    <ol className={s.wide} aria-label="Track" data-track="" data-look-at={track.lookAt}>
      {track.stations.map((st, i) => {
        const note = noteOf(track, st);
        const done = st.state === "passed";
        return (
          <li
            key={st.id}
            className={s.step}
            data-station={st.id}
            data-state={st.state}
            title={stationTitle(st)}
            aria-label={stationTitle(st)}
          >
            <div className={s.rail}>
              <span className={cx(s.mark, MARK_CLASS[st.state])} aria-hidden="true">
                {done ? <Glyph name="check" size={10} /> : null}
                {st.state === "yourMove" ? <span className={s.bang} /> : null}
              </span>
              {i < last ? <span className={cx(s.line, done && s.linePassed)} /> : null}
            </div>
            <span
              className={cx(
                s.stepName,
                st.state === "notReached" && s.nameOff,
                st.state === "yourMove" && s.nameYourMove,
              )}
            >
              {FULL[st.id]}
            </span>
            {note ? <span className={s.note}>{note}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
