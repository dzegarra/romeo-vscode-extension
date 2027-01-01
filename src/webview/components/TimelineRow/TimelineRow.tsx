import { AnimatePresence, motion } from "motion/react-sync";
import { Fragment, type ReactElement, type ReactNode } from "react";
import { PR_ABBREV } from "../../../core/cards/refAbbrev.ts";
import { teamInitials } from "../../../core/cards/teamInitials.ts";
import { useTeamPaint } from "../../teamPalette.tsx";
import { WorkItemHover, type HoverRow } from "../Popover/WorkItemHover.tsx";
import { layoutMarks, marksAtRest, mergeSpans } from "../../../core/timeline/layout.ts";
import type { RowAction, TimelineRow as Row } from "../../../core/timeline/types.ts";
import { sprintLine } from "../../../core/timeline/sprintShort.ts";
import { TRUNK } from "../../motion.tsx";
import { Button } from "../Button/Button.tsx";
import { RowLabel } from "../Board/RowLabel.tsx";
import { rowClick } from "../Board/fold.tsx";
import { cx } from "../cx.ts";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { SprintChip } from "../SprintChip/SprintChip.tsx";
import { TimelineChildRows } from "../TimelineChildRows/TimelineChildRows.tsx";
import { Badge, Bar, MarkView, TONE_CLASS, day, itemTarget } from "./parts.tsx";
import s from "./TimelineRow.module.css";

export interface TimelineRowProps {
  row: Row;
  density: "normal" | "compact";
  /** Days the lane spans; the parent sets `--day-width` (px) and `--label-width`. */
  dayCount: number;
  /** The row just jumped to from the footer: a short highlight. */
  flashed?: boolean;
  /** While the page is finding (042/FR-004): the row matches or holds a match; the others fade. */
  lit?: boolean;
  /** The current match: it has a ring. */
  current?: boolean;
  /** The same for the child rows, as ids joined by a space: a string keeps the memo of the row. */
  litChildren?: string | undefined;
  currentChild?: string | undefined;
  flashedChild?: string | undefined;
  onOpenItem?: (id: number, kind: "item" | "pr") => void;
  /** The row's own button (Create pull request, Checkout) and the children's. */
  onAction?: (action: RowAction) => void;
  /** The label was used (click, Enter, Space, or the arrows): open or close the children. */
  onToggle?: (id: string, expanded: boolean) => void;
  /** A child pull request row is hovered or focused: the host reads its commits once. */
  onHoverPr?: (key: string) => void;
  /** Children: show every event of a pull request at rest. */
  eventsAlwaysVisible?: boolean;
}

/** The hover card of an item row's ID badge (018 FR-010): from what the row holds; pull request rows have none. */
function ItemHover({
  row,
  onOpenItem,
  children,
}: {
  row: Row;
  onOpenItem: TimelineRowProps["onOpenItem"];
  children: ReactElement;
}) {
  const { label } = row;
  const paint = useTeamPaint(label.team ?? "");
  const override = paint.override ?? label.teamOverride;
  if (row.kind !== "item" || label.ref.kind !== "item") return children;
  const { ref, hover } = label;
  const team = label.team && !label.team.includes(",") ? label.team : undefined;
  const rows: HoverRow[] = [
    { k: "State", v: ref.state.name },
    ...(hover?.sprint ? [{ k: "Sprint", v: hover.sprint }] : []),
  ];
  return (
    <WorkItemHover
      id={ref.id}
      type={ref.type}
      state={ref.state}
      title={label.title}
      rows={rows}
      {...(team
        ? {
            team: {
              name: team,
              initials: teamInitials(team),
              colour: paint.colour,
              ...(override ? { override } : {}),
            },
          }
        : {})}
      {...(hover?.assignee
        ? {
            assignee: {
              name: hover.assignee.name,
              ...(hover.assignee.personKey ? { person: hover.assignee.personKey } : {}),
            },
          }
        : {})}
      {...(hover?.track ? { track: hover.track } : {})}
      {...(hover?.chain ? { chain: hover.chain } : {})}
      {...(onOpenItem ? { onOpen: (id: number) => onOpenItem(id, "item") } : {})}
    >
      {children}
    </WorkItemHover>
  );
}

/**
 * One row of the Sprint timeline (014): a sticky label on the left and the bars and marks of
 * the item on the lane, positioned in days (`left = day * --day-width`).
 */
export function TimelineRow({
  row,
  density,
  dayCount,
  flashed,
  lit,
  current,
  litChildren,
  currentChild,
  flashedChild,
  onOpenItem,
  onAction,
  onHoverPr,
  onToggle,
  eventsAlwaysVisible,
}: TimelineRowProps) {
  const compact = density === "compact";
  const { label } = row;
  const spans = mergeSpans(row.spans);
  const finish = row.marks.filter((m) => m.kind === "finish" || m.kind === "vote");
  const problems = marksAtRest(
    layoutMarks(row.marks.filter((m) => m.kind !== "finish" && m.kind !== "vote")),
  );
  const last = spans.at(-1);
  // What links the row to the user is said after the bar and after its last mark, not under it.
  const clearOfMarks = Math.max(last?.to ?? 0, ...row.marks.map((m) => m.at));
  const review = row.kind === "review";
  const isPr = label.ref.kind === "pr" && !review;
  // Compact draws no chip: the sprint goes into the badge's tooltip.
  const sprint = row.kind === "item" ? label.sprint : undefined;
  const title =
    compact && sprint
      ? `${label.title} · ${sprint.name} · ${sprintLine(sprint)}`
      : `${label.title}`;
  // Line 1's state: a work item says its state with the ring; a PR says it as text (its badge has the colour).
  const state =
    label.ref.kind === "item" ? (
      <span className={s.state}>
        <StateMarker state={label.ref.state} ringOnly size="sm" />
        {label.ref.state.name}
      </span>
    ) : label.state ? (
      <span className={s.state}>{label.state}</span>
    ) : null;
  const expandable = row.expandable && onToggle !== undefined;
  const expanded = row.expanded === true;
  const colour = label.ref.kind === "item" ? label.ref.type.color : undefined;
  const toggle = (want: boolean) => {
    if (want !== expanded) onToggle?.(row.id, want);
  };
  const labelLines: ReactNode[] = [];
  if (review) {
    if (label.meta)
      labelLines.push(
        <span
          key="meta"
          className={cx(s.meta, label.metaTone === "you" && s.metaYou)}
          title={label.meta}
        >
          {label.meta}
        </span>,
      );
  } else if (compact) {
    if (label.here) labelLines.push(<span key="here" className={s.dot} title="Checked out here" />);
  } else {
    const parts: ReactNode[] = [];
    if (sprint) parts.push(<SprintChip key="sprint" {...sprint} />);
    if (state) parts.push(<Fragment key="state">{state}</Fragment>);
    const detail = parts.flatMap((p, i) =>
      i > 0
        ? [
            <span key={`sep${String(i)}`} className={s.sep}>
              ·
            </span>,
            p,
          ]
        : [p],
    );
    if (label.here)
      detail.push(
        <span key="here" className={s.here} title="Its branch is checked out in this window">
          <span className={s.dot} aria-hidden="true" />
          here
        </span>,
      );
    if (label.next)
      detail.push(
        <span key="next" className={cx(s.next, TONE_CLASS[label.next.tone])}>
          {label.next.text}
        </span>,
      );
    if (detail.length > 0) labelLines.push(<Fragment key="detail">{detail}</Fragment>);
  }
  const fold = expandable ? { open: expanded, onToggle: () => toggle(!expanded) } : undefined;
  return (
    <>
      <div
        className={cx(
          s.row,
          compact ? s.compact : s.normal,
          isPr && s.pr,
          review && s.reviewRow,
          row.faded && s.faded,
          flashed && s.flashed,
          expanded && s.expanded,
        )}
        style={{
          ["--days" as string]: dayCount,
          ...(colour ? { ["--t" as string]: colour } : null),
        }}
        data-row-id={row.id}
        data-lit={lit || undefined}
        data-current={current || undefined}
        {...itemTarget(row)}
        data-read-only={row.readOnly || undefined}
        aria-busy={row.busy || undefined}
      >
        <RowLabel
          density={density}
          {...(fold ? { fold, onClick: rowClick(fold) } : { foldSpace: true })}
          strong={compact ? row.kind === "item" : expanded && row.kind === "item"}
          lead={
            <>
              <AnimatePresence presenceAffectsLayout={false} initial={false}>
                {expanded ? (
                  <motion.span key="trunk" className={s.trunk} aria-hidden="true" {...TRUNK} />
                ) : null}
              </AnimatePresence>
              {review ? (
                <Badge info={label.ref} title={title} onOpenItem={onOpenItem} />
              ) : compact ? (
                <>
                  <ItemHover row={row} onOpenItem={onOpenItem}>
                    <Badge info={label.ref} title={title} onOpenItem={onOpenItem} tabIndex={0} />
                  </ItemHover>
                  {label.linkedRef ? (
                    <Badge info={label.linkedRef} title={title} onOpenItem={onOpenItem} />
                  ) : null}
                </>
              ) : (
                // A PR row names its task first, then the PR; an item row, the item.
                <span className={s.badges}>
                  {label.linkedRef ? (
                    <Badge
                      info={label.linkedRef}
                      title={title}
                      onOpenItem={onOpenItem}
                      abbrev={label.abbrev}
                    />
                  ) : null}
                  <ItemHover row={row} onOpenItem={onOpenItem}>
                    <Badge
                      info={label.ref}
                      title={title}
                      onOpenItem={onOpenItem}
                      tabIndex={0}
                      abbrev={
                        label.ref.kind === "pr" ? (label.pr?.abbrev ?? PR_ABBREV) : label.abbrev
                      }
                    />
                  </ItemHover>
                </span>
              )}
            </>
          }
          title={<span title={label.title}>{label.title}</span>}
          lines={labelLines}
        />
        <div className={s.lane}>
          {spans.map((span) => (
            <Bar key={`${span.kind}${span.from}`} span={span} ringed={current && span === last} />
          ))}
          {problems.map((m) => (
            <MarkView key={`${m.kind}${m.at}`} mark={m} />
          ))}
          {finish.map((m) => (
            <MarkView key={`f${m.at}`} mark={m} />
          ))}
          {row.side || row.linkText ? (
            <span
              className={cx(
                s.side,
                !row.linkText && row.side?.tone === "warn" && s.sideWarn,
                !row.linkText && row.side?.tone === "bad" && s.sideBad,
              )}
              style={
                row.linkText
                  ? { left: day(clearOfMarks), marginLeft: "var(--space-2)" }
                  : { left: day(last?.to ?? 0) }
              }
              title={row.side?.tooltip?.join("\n")}
            >
              {row.linkText ? (
                <>
                  {row.side ? (
                    <span
                      className={cx(
                        row.side.tone === "warn" && s.sideWarn,
                        row.side.tone === "bad" && s.sideBad,
                      )}
                    >
                      {row.side.text}
                    </span>
                  ) : null}
                  <span className={cx(s.link, row.linkTone === "link" ? s.linkInfo : s.linkNeed)}>
                    {row.linkText}
                  </span>
                </>
              ) : (
                row.side?.text
              )}
            </span>
          ) : null}
          {/* Another person's row has no button, whatever the model says (015 FR-010). */}
          {row.action && review && !row.readOnly ? (
            <span className={s.act} style={{ left: day(last?.to ?? 0) }}>
              <Button variant="secondary" onClick={() => row.action && onAction?.(row.action)}>
                {row.action.label}
              </Button>
            </span>
          ) : null}
          {row.note ? (
            <span
              className={cx(
                s.side,
                s.noteText,
                row.note.tone === "soon" && s.sideWarn,
                row.note.tone === "overdue" && s.sideBad,
              )}
              style={{ left: day(last?.to ?? 0) }}
              data-note={row.note.tone}
            >
              {row.note.text}
            </span>
          ) : null}
          {row.busy ? (
            <span className={s.loading} role="status">
              {review ? "reading…" : "Loading the history"}
            </span>
          ) : null}
          {row.error ? <span className={cx(s.side, s.sideBad)}>{row.error}</span> : null}
        </div>
      </div>
      <AnimatePresence presenceAffectsLayout={false} initial={false}>
        {row.children?.length ? (
          <TimelineChildRows
            key="children"
            rows={row.children}
            density={density}
            dayCount={dayCount}
            colour={colour}
            eventsAlwaysVisible={eventsAlwaysVisible}
            lit={litChildren}
            current={currentChild}
            flashed={flashedChild}
            onOpenItem={onOpenItem}
            onAction={onAction}
            onHoverPr={onHoverPr}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}
