import type { PersonKey } from "../../../core/avatars/descriptor";
import * as RadixTooltip from "@radix-ui/react-tooltip";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { MenuLevel } from "../../../core/menu/target";
import { FOLD } from "../../motion.tsx";
import type { TrackModel } from "../../protocol.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Breadcrumb } from "../Breadcrumb/Breadcrumb.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { Marker, type MarkerProps } from "../Marker/Marker.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { TaskRow, type TaskRowProps } from "../TaskRow/TaskRow.tsx";
import { Track } from "../Track/Track.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { WaitingTooltip } from "../WaitingTooltip/WaitingTooltip.tsx";
import {
  type Assignee,
  type CrumbItem,
  type Predecessor,
  type StateInfo,
  type TypeInfo,
  isClosed,
  isUnknown,
} from "../types.ts";
import s from "./WorkItemCard.module.css";

export interface WorkItemCardProps {
  id: number;
  title: string;
  type: TypeInfo;
  /** The level the right-click menu keys on (017), from the team's backlog on the host. */
  menuLevel?: MenuLevel;
  state: StateInfo;
  /** Shown only when it is not you. */
  assignee?: Assignee;
  /** The assignee's photo key (016). */
  personKey?: PersonKey;
  breadcrumb?: CrumbItem[];
  tasks?: Omit<TaskRowProps, "level">[];
  /** Default: folded when every task is done, else unfolded. Ignored in the compact density. */
  expanded?: boolean;
  /**
   * `compact`: the title line and one line of signals (state, tasks bar); no parents, chips or
   * tasks (010 FR-013). The page unfolds a compact card to normal on a click.
   */
  density?: "normal" | "compact";
  markers?: MarkerProps[];
  /** Open predecessors, for the waiting tooltip (004/FR-019). */
  predecessors?: Predecessor[];
  /** The value of the Effort role's field (004/FR-018). */
  effort?: number;
  tags?: string[];
  devLinkCount?: number;
  /** The six-station track of the item's work (010 story 3); absent until its facts are read. */
  track?: TrackModel;
  /** Being worked on: its branch is checked out in this window (`here`) or in another worktree. */
  workingOn?: "here" | "worktree";
  /** Changed since you last looked (004/FR-017). */
  changed?: boolean;
  /** Bumped by the page when a refresh changed this item: the card flashes once (004/FR-021). */
  changedAt?: number;
  level?: number;
  selected?: boolean;
  focused?: boolean;
  hovered?: boolean;
  onOpen?: () => void;
  /** Opens the details panel (012): the id is a link and an Open icon joins the quick actions. */
  onOpenDetails?: (id: number) => void;
  onToggle?: () => void;
  onCopyLink?: () => void;
  onSelectId?: (id: number) => void;
}

function useFlash(changedAt: number | undefined): boolean {
  const first = useRef(changedAt);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (changedAt === undefined || changedAt === first.current) return;
    setFlash(false);
    const raf = requestAnimationFrame(() => setFlash(true));
    return () => cancelAnimationFrame(raf);
  }, [changedAt]);
  return flash;
}

/** Counts the times `state` changed after the first render: the ring turns into its new shape (004/FR-021). */
function useTurns(state: string): number {
  const first = useRef(state);
  const [turns, setTurns] = useState(0);
  useEffect(() => {
    if (state !== first.current) setTurns((n) => n + 1);
  }, [state]);
  return turns;
}

const MAX_TAGS = 2;
const TOOLTIP_DELAY_MS = 250;

/**
 * The waiting chip with what the card waits for (004/FR-019): a Radix tooltip that opens on hover
 * and while the card has keyboard focus (the chip itself is outside the tab order).
 */
function WaitingChip({
  predecessors,
  cardFocused,
  children,
}: {
  predecessors: Predecessor[];
  cardFocused: boolean;
  children: ReactNode;
}) {
  const [hover, setHover] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // The bubble is portalled; its tokens come from the nearest themed ancestor (Storybook scopes
  // them to a theme wrapper; the webview has them on the page root, so the body then).
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  useEffect(() => setDismissed(false), [cardFocused]);
  const open = hover || (cardFocused && !dismissed);
  return (
    <RadixTooltip.Provider delayDuration={TOOLTIP_DELAY_MS} disableHoverableContent>
      <RadixTooltip.Root
        open={open}
        onOpenChange={(next) => {
          setHover(next);
          if (!next) setDismissed(true);
        }}
      >
        <RadixTooltip.Trigger asChild>
          <span
            className={s.waitTrigger}
            data-waiting-trigger=""
            ref={(el) => setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null)}
          >
            {children}
          </span>
        </RadixTooltip.Trigger>
        <RadixTooltip.Portal {...(themed ? { container: themed } : {})}>
          <RadixTooltip.Content side="top" align="start" sideOffset={4} collisionPadding={8}>
            <WaitingTooltip predecessors={predecessors} />
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}

export function WorkItemCard(p: WorkItemCardProps) {
  const tasks = p.tasks ?? [];
  const done = tasks.filter((t) => isClosed(t.state)).length;
  const allDone = tasks.length > 0 && done === tasks.length;
  const compact = p.density === "compact";
  const expanded = !compact && tasks.length > 0 && (p.expanded ?? !allDone);
  // The "not assigned to you" chip draws the card's assignee: it takes the same photo key.
  const markers = (p.markers ?? []).map((m) =>
    m.kind === "notAssigned" && p.personKey && !m.personKey ? { ...m, personKey: p.personKey } : m,
  );
  const waiting = markers.some((m) => m.kind === "waiting");
  const tags = p.tags ?? [];
  const level = p.level ?? 3;
  const flash = useFlash(p.changedAt);
  const turns = useTurns(p.state.name);
  const [keyboardFocus, setKeyboardFocus] = useState(false);

  const spotlight = (e: PointerEvent<HTMLLIElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--sx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--sy", `${e.clientY - r.top}px`);
  };

  return (
    <motion.li
      {...FOLD}
      className={cx(
        s.root,
        isClosed(p.state) && s.closed,
        compact && s.compact,
        p.selected && s.selected,
        p.focused && s.focused,
        p.hovered && s.hovered,
        flash && s.flash,
      )}
      data-id={p.id}
      data-level={p.menuLevel}
      data-type-name={p.type.name}
      data-updated={flash ? "" : undefined}
      data-density={compact ? "compact" : "normal"}
      role="treeitem"
      aria-level={level}
      aria-selected={p.selected ?? false}
      aria-expanded={tasks.length > 0 ? expanded : undefined}
      aria-label={`${p.type.name} ${p.id}, ${p.title}, ${p.state.name}`}
      aria-description={p.changed ? "Changed since you last looked." : undefined}
      tabIndex={p.focused ? 0 : -1}
      onPointerMove={spotlight}
      onFocus={(e) =>
        setKeyboardFocus(e.target === e.currentTarget && e.target.matches(":focus-visible"))
      }
      onBlur={(e) => e.target === e.currentTarget && setKeyboardFocus(false)}
    >
      <div className={s.body}>
        {p.changed ? (
          <span className={s.dot} title="Changed since you last looked" aria-hidden="true" />
        ) : null}
        <div className={s.head} data-card-head="">
          <span
            key={turns}
            className={cx(s.ring, turns > 0 && s.turn)}
            data-turned={turns > 0 ? "" : undefined}
          >
            <StateMarker state={p.state} ringOnly />
            {waiting ? (
              <span className={s.badge} aria-hidden="true">
                <Glyph name="clock" size={9} />
              </span>
            ) : null}
          </span>
          <span className={s.title}>{p.title}</span>
          {p.workingOn ? (
            <span
              className={s.working}
              role="img"
              title={
                p.workingOn === "here" ? "Working on: this branch" : "Working on: another worktree"
              }
              aria-label={
                p.workingOn === "here"
                  ? "Working on, branch checked out here"
                  : "Working on, in another worktree"
              }
            >
              <Glyph name={p.workingOn === "here" ? "git-branch" : "folder-git"} size={12} />
            </span>
          ) : null}
          {p.assignee && p.assignee !== "You" ? (
            <Avatar name={p.assignee} person={p.personKey} />
          ) : null}
        </div>
        <AnimatePresence initial={false}>
          {!compact && p.breadcrumb?.length ? (
            <motion.div key="crumb" className={s.crumb} {...FOLD} style={{ overflow: "hidden" }}>
              <Breadcrumb items={p.breadcrumb} />
            </motion.div>
          ) : null}
        </AnimatePresence>
        <div className={s.meta}>
          <RefBadge
            kind="item"
            id={p.id}
            type={p.type}
            category={p.state.category}
            stateName={p.state.name}
            title={p.title}
            size="sm"
            {...(p.onOpenDetails
              ? {
                  onClick: () => p.onOpenDetails?.(p.id),
                  tabIndex: -1 as const,
                }
              : {})}
          />
          <span
            className={cx(s.state, isUnknown(p.state) && s.unknown)}
            title={isUnknown(p.state) ? "This state is no longer in the process" : undefined}
          >
            {p.state.name}
          </span>
          {compact || p.effort === undefined ? null : (
            <span
              className={s.effort}
              title={`Effort ${p.effort}`}
              role="img"
              aria-label={`Effort ${p.effort}`}
            >
              <Glyph name="effort" size={11} />
              {p.effort}
            </span>
          )}
          {tasks.length > 0 || p.devLinkCount ? <span className={s.spacer} /> : null}
          {tasks.length > 0 ? (
            <span
              {...(compact ? {} : { "data-toggle": "" })}
              className={cx(s.toggle, allDone && s.allDone)}
              title={`${done} of ${tasks.length} tasks done`}
              onClick={compact ? undefined : p.onToggle}
            >
              <span className={s.minibar} aria-hidden="true">
                {tasks.map((t) => (
                  <i
                    key={t.id}
                    className={
                      isClosed(t.state)
                        ? s.d
                        : t.state.category === "InProgress" || t.state.category === "Resolved"
                          ? s.p
                          : undefined
                    }
                  />
                ))}
              </span>
              <span>
                {done}/{tasks.length}
              </span>
              {compact ? null : (
                <Glyph name={expanded ? "chevron-down" : "chevron-right"} size={12} />
              )}
            </span>
          ) : null}
          {p.devLinkCount ? (
            <span className={s.toggle} title={`${p.devLinkCount} development links`}>
              <Glyph name="git-pr" size={12} />
              <span>{p.devLinkCount}</span>
            </span>
          ) : null}
        </div>
        {p.track ? (
          <div className={s.track}>
            <Track track={p.track} density={compact ? "compact" : "normal"} />
          </div>
        ) : null}
        <AnimatePresence initial={false}>
          {!compact && (markers.length > 0 || tags.length > 0) ? (
            <motion.div key="chips" className={s.chips} {...FOLD} style={{ overflow: "hidden" }}>
              {markers.map((m) =>
                m.kind === "waiting" && p.predecessors?.length ? (
                  <WaitingChip
                    key={m.kind}
                    predecessors={p.predecessors}
                    cardFocused={keyboardFocus || (p.focused ?? false)}
                  >
                    <Marker {...m} onSelectId={p.onSelectId} />
                  </WaitingChip>
                ) : (
                  <Marker key={m.kind} {...m} onSelectId={p.onSelectId} />
                ),
              )}
              {tags.slice(0, MAX_TAGS).map((t) => (
                <span key={t} className={s.tag}>
                  {t}
                </span>
              ))}
              {tags.length > MAX_TAGS ? (
                <span className={s.tag} title={tags.slice(MAX_TAGS).join(", ")}>
                  +{tags.length - MAX_TAGS}
                </span>
              ) : null}
            </motion.div>
          ) : null}
        </AnimatePresence>
        {/* Pointer shortcuts: Enter and the context menu do the same, so they stay out of the tab order (004/FR-020). */}
        <span className={s.actions} aria-hidden="true">
          {p.onOpenDetails ? (
            <Button
              variant="icon"
              icon="panel-right"
              label="Open details"
              tabIndex={-1}
              onClick={() => p.onOpenDetails?.(p.id)}
            />
          ) : null}
          <Button
            variant="icon"
            icon="external"
            label="Open in browser"
            tabIndex={-1}
            onClick={p.onOpen}
          />
          <Button
            variant="icon"
            icon="link"
            label="Copy link"
            tabIndex={-1}
            onClick={p.onCopyLink}
          />
        </span>
      </div>
      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.ul
            key="tasks"
            className={s.tasks}
            role="group"
            {...FOLD}
            style={{ overflow: "hidden" }}
          >
            {tasks.map((t) => (
              <TaskRow key={t.id} {...t} level={level + 1} />
            ))}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}
