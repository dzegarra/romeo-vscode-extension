import { useLayoutEffect, useRef, useState } from "react";
import type { BranchLaneView } from "../../../core/branches/branchLane.ts";
import { cx } from "../cx.ts";
import { dayX, daySpan } from "../TimelineAxis/grid.ts";
import s from "./BranchLane.module.css";

export interface BranchLaneProps {
  lane: BranchLaneView;
  /** Days the lane spans; the parent sets `--day-width` (px) and `--label-width`. */
  dayCount: number;
}

/**
 * The runs of a watched branch under the work (TIMELINE-38): green and red spans, a tick per
 * merged PR and, above each red span, the PR merged before it. Ported from the old DevelopRow.
 */
export function BranchLane({ lane, dayCount }: BranchLaneProps) {
  const laneRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLSpanElement>(null);
  const [flipped, setFlipped] = useState(false);
  const tagAt = lane.tag?.at;
  // No room for the tag after the span before the lane's end: it goes under the span instead
  useLayoutEffect(() => {
    const box = laneRef.current;
    const tag = tagRef.current;
    if (!box || !tag || tagAt === undefined) return;
    const dayWidth = box.clientWidth / dayCount;
    setFlipped(tagAt * dayWidth + tag.offsetWidth > box.clientWidth);
  }, [tagAt, dayCount, lane.tag?.text]);
  return (
    <div
      className={cx(s.row, flipped && s.rowFlipped)}
      style={{ ["--days" as string]: dayCount }}
      data-row-id={`lane:${lane.id}`}
    >
      <div className={s.label}>
        <span className={s.title} title={lane.label}>
          {lane.label}
        </span>
      </div>
      <div className={s.lane} ref={laneRef}>
        {lane.spans.map((span) => (
          <span
            key={`${String(span.start)}:${String(span.end)}`}
            className={cx(s.span, span.red ? s.red : s.green)}
            style={daySpan(span.start, span.end)}
            title={span.tip}
          />
        ))}
        {lane.merges.map((merge) => (
          <span
            key={merge.pr}
            className={s.tick}
            style={{ left: dayX(merge.at) }}
            title={merge.tip}
            role="img"
            aria-label={merge.tip}
          />
        ))}
        {lane.culprits.map((culprit) => (
          <span
            key={`${String(culprit.at)}:${culprit.text}`}
            className={s.culprit}
            style={{ left: dayX(culprit.at) }}
          >
            {culprit.text}
          </span>
        ))}
        {lane.tag ? (
          <span
            ref={tagRef}
            className={cx(s.tag, flipped && s.tagFlipped)}
            title={lane.tag.text}
            style={{ left: dayX(lane.tag.at) }}
          >
            {lane.tag.text}
          </span>
        ) : null}
        {lane.note ? <span className={s.note}>{lane.note}</span> : null}
      </div>
    </div>
  );
}
