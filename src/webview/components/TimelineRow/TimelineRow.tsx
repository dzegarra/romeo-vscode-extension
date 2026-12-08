import { AnimatePresence, motion } from "motion/react";
import type { KeyboardEvent, MouseEvent, ReactElement } from "react";
import { PR_ABBREV } from "../../../core/cards/refAbbrev.ts";
import { teamInitials } from "../../../core/cards/teamInitials.ts";
import { useTeamPaint } from "../../teamPalette.tsx";
import { WorkItemHover, type HoverRow } from "../Popover/WorkItemHover.tsx";
import { layoutMarks, marksAtRest, mergeSpans } from "../../../core/timeline/layout.ts";
import type { RowAction, TimelineRow as Row } from "../../../core/timeline/types.ts";
import { sprintLine } from "../../../core/timeline/sprintShort.ts";
import { TREE_DRAW, TRUNK } from "../../motion.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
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
      {...(hover?.stations ? { stations: hover.stations } : {})}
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
  // Only the label itself reacts: its badges and buttons keep their own click and keys.
  const onLabelKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") toggle(!expanded);
    else if (e.key === "ArrowRight") toggle(true);
    else if (e.key === "ArrowLeft") toggle(false);
    else return;
    e.preventDefault();
  };
  const onLabelClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("a, button")) return;
    toggle(!expanded);
  };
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
        {...itemTarget(row)}
        data-read-only={row.readOnly || undefined}
        aria-busy={row.busy || undefined}
      >
        <div
          className={cx(s.label, expandable && s.toggle)}
          role={expandable ? "button" : undefined}
          tabIndex={expandable ? 0 : undefined}
          aria-expanded={expandable ? expanded : undefined}
          onClick={expandable ? onLabelClick : undefined}
          onKeyDown={expandable ? onLabelKey : undefined}
        >
          <AnimatePresence presenceAffectsLayout={false} initial={false}>
            {expanded ? (
              <motion.span key="trunk" className={s.trunk} aria-hidden="true" {...TRUNK} />
            ) : null}
          </AnimatePresence>
          {review ? (
            <>
              <span className={s.l1}>
                <Badge info={label.ref} title={title} onOpenItem={onOpenItem} />
                {compact ? (
                  <span className={s.title} title={label.title}>
                    {label.title}
                  </span>
                ) : null}
                {label.meta ? (
                  <span
                    className={cx(s.meta, label.metaTone === "you" && s.metaYou)}
                    title={label.meta}
                  >
                    {label.meta}
                  </span>
                ) : null}
              </span>
              {compact ? null : (
                <span className={s.title} title={label.title}>
                  {label.title}
                </span>
              )}
            </>
          ) : (
            <>
              <span className={s.l1}>
                {expandable ? (
                  <motion.span
                    className={s.chev}
                    aria-hidden="true"
                    initial={false}
                    animate={{ rotate: expanded ? 90 : 0 }}
                    transition={TREE_DRAW}
                  >
                    <Glyph name="chevron-right" size={14} />
                  </motion.span>
                ) : (
                  <span className={s.chev} aria-hidden="true" />
                )}
                {compact ? (
                  <>
                    <ItemHover row={row} onOpenItem={onOpenItem}>
                      <Badge info={label.ref} title={title} onOpenItem={onOpenItem} tabIndex={0} />
                    </ItemHover>
                    {label.linkedRef ? (
                      <Badge info={label.linkedRef} title={title} onOpenItem={onOpenItem} />
                    ) : null}
                    <span
                      className={cx(s.title, row.kind === "item" && s.strong)}
                      title={label.title}
                    >
                      {label.title}
                    </span>
                    {label.here ? <span className={s.dot} title="Checked out here" /> : null}
                  </>
                ) : (
                  <>
                    {/* A PR row names its task first, then the PR; an item row, the item. */}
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
                    {sprint ? (
                      <>
                        <span className={s.sep}>·</span>
                        <SprintChip {...sprint} />
                      </>
                    ) : null}
                    {state ? (
                      <>
                        <span className={s.sep}>·</span>
                        {state}
                      </>
                    ) : null}
                    {label.here ? (
                      <span className={s.here} title="Its branch is checked out in this window">
                        <span className={s.dot} aria-hidden="true" />
                        here
                      </span>
                    ) : null}
                    {label.next ? (
                      <span className={cx(s.next, TONE_CLASS[label.next.tone])}>
                        {label.next.text}
                      </span>
                    ) : null}
                  </>
                )}
              </span>
              {compact ? null : (
                <span
                  className={cx(s.title, s.line2, expanded && row.kind === "item" && s.strong)}
                  title={label.title}
                >
                  {label.title}
                </span>
              )}
            </>
          )}
        </div>
        <div className={s.lane}>
          {spans.map((span) => (
            <Bar key={`${span.kind}${span.from}`} span={span} />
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
            onOpenItem={onOpenItem}
            onAction={onAction}
            onHoverPr={onHoverPr}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}
