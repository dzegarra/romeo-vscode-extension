import type { ItemTrack, PrTrack } from "../../../core/track/itemTrack.ts";
import type { Station } from "../../../core/track/stations.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { MiniTrack } from "./MiniTrack.tsx";
import { captionParts, notKnownText, rowName, rowTip } from "./prTracksText.ts";
import s from "./PrTracks.module.css";

/** The track of a work item (038): the open PRs cut to 3, and how many more there are. */
export type CardTrack = ItemTrack & { more?: number };

const TONE = { warning: s.warn, flight: s.flight, plain: undefined } as const;
const NOT_REACHED: Station[] = (
  ["branch", "pullRequest", "ci", "review", "readyToMerge", "merged"] as const
).map((id) => ({ id, state: "notReached" }));

/** One quiet row of a PR: "!123", its compact bars, the station to look at. */
function PrRow({ pr }: { pr: PrTrack }) {
  const tip = rowTip(pr);
  return (
    <>
      <span className={s.id} title={tip}>
        !{pr.id}
      </span>
      <MiniTrack stations={pr.stations} title={tip} />
      <span className={s.name}>{rowName(pr)}</span>
    </>
  );
}

function Hint({ text }: { text: string }) {
  const branch = !["No branch yet", "Local branch", "Branch pushed"].includes(text);
  return (
    <p className={s.hint} data-hint="">
      <Glyph name="git-branch" size={12} />
      <span className={cx(branch && s.branchName)}>{text}</span>
    </p>
  );
}

/** "+2 more" and "2 merged": what the rows do not draw. */
function Counts({ track }: { track: CardTrack }) {
  return (
    <>
      {track.more ? <span className={s.note}>+{track.more} more</span> : null}
      {track.merged > 0 ? (
        <span className={s.note}>
          <Glyph name="git-merge" size={12} className={s.merged} />
          {track.merged} merged
        </span>
      ) : null}
    </>
  );
}

/**
 * The track area of a work item card and of its hover: one row per open PR, the branch hint of a
 * started item with no PR, then the caption (the next step) with the counts. Nothing when the item
 * has nothing to say (removed, or no PR, no hint, no next step and nothing merged).
 */
export function PrTracks({ track }: { track: CardTrack }) {
  if (track.removed) return null;
  const notKnown = notKnownText(track);
  const next = track.next ? captionParts(track.next) : undefined;
  const empty = !notKnown && !next && track.prs.length === 0 && !track.hint && track.merged === 0;
  if (empty) return null;
  return (
    <div className={s.area} data-pr-tracks="">
      {track.prs.length > 0 || track.hint || notKnown ? (
        <div className={s.rows}>
          {track.prs.map((pr) => (
            <PrRow key={pr.key} pr={pr} />
          ))}
          {notKnown ? (
            <>
              <span className={s.id}>!—</span>
              <MiniTrack stations={NOT_REACHED} notKnown={notKnown} />
              <span className={s.name} />
            </>
          ) : null}
          {track.hint ? <Hint text={track.hint} /> : null}
        </div>
      ) : null}
      {notKnown || next || track.merged > 0 || track.more ? (
        <div className={s.line} data-caption="">
          {/* The counts lead, under the rows' ids, so they line up with the tracks above. */}
          <Counts track={track} />
          <span className={s.words}>
            {notKnown ? (
              <>
                <b>Not known</b>: {notKnown}
              </>
            ) : next ? (
              <>
                <b className={TONE[next.tone]}>{next.word}</b>
                {next.rest}
                {next.pr ? <span className={s.mono}>{next.pr}</span> : null}
              </>
            ) : null}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The signals line of a compact card: the row of the first open PR, "+N" for the other open ones, the
 * merged count, the hint. The card's tone carries "your move" and "in flight".
 */
export function PrTracksCompact({ track }: { track: CardTrack }) {
  if (track.removed) return null;
  const first = track.prs[0];
  const others = track.prs.length - 1 + (track.more ?? 0);
  const notKnown = notKnownText(track);
  return (
    <div className={s.compact} data-pr-tracks="">
      {first ? (
        <>
          <span className={s.id} title={rowTip(first)}>
            !{first.id}
          </span>
          <MiniTrack stations={first.stations} title={rowTip(first)} />
          <span className={s.name}>{rowName(first)}</span>
        </>
      ) : null}
      {notKnown ? (
        <>
          <MiniTrack stations={NOT_REACHED} notKnown={notKnown} />
          <span className={s.name}>Not known</span>
        </>
      ) : null}
      {others > 0 ? (
        <span className={s.note} title={track.prs.slice(1).map(rowTip).join("\n")}>
          +{others}
        </span>
      ) : null}
      {track.merged > 0 ? (
        <span className={s.note}>
          <Glyph name="git-merge" size={12} className={s.merged} />
          {track.merged}
        </span>
      ) : null}
      {!first && track.hint ? (
        <span className={s.name}>
          <Glyph name="git-branch" size={12} /> {track.hint}
        </span>
      ) : null}
    </div>
  );
}
