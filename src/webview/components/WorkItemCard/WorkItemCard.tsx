import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from "react";
import type { CardDensity, CardSnoozed, WorkItemCardModel } from "../../../core/cards/models.ts";
import type { MenuLevel } from "../../../core/menu/target.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { MetaBadge } from "../MetaBadge/MetaBadge.tsx";
import { PrTracks, PrTracksCompact } from "../MiniTrack/PrTracks.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { StateButton } from "../StateButton/StateButton.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import { type StateInfo, type TypeInfo, isUnknown } from "../types.ts";
import { WorkCard } from "../WorkCard/WorkCard.tsx";
import { WorkItemHover } from "../Popover/WorkItemHover.tsx";
import { ZzBadge } from "../ZzBadge/ZzBadge.tsx";
import { HereMark } from "./HereMark.tsx";
import { TasksLine, type TaskMarker } from "./TasksLine.tsx";
import { taskTotal } from "./tasksTip.ts";
import s from "./WorkItemCard.module.css";

export interface WorkItemCardProps {
  /** What the card says: the same model in every view (018 FR-002). */
  card: WorkItemCardModel;
  /** The process's marker of the item's type (colour and icon: the model carries only the name). */
  type: TypeInfo;
  /** The state with the process colour (the model carries only its name and category). */
  state: StateInfo;
  /** The level the right-click menu keys on (017), from the team's backlog on the host. */
  menuLevel?: MenuLevel;
  density?: CardDensity;
  /** Its item is in the Details panel. */
  selected?: boolean;
  /** Lit by the hover of another card of its work item. */
  highlighted?: boolean;
  /** Loading: grey lines in place of the content. */
  skeleton?: boolean;
  /** The first row of the Now queue, or any tree level of the page. */
  level?: number;
  /** Changed since you last looked (004/FR-017): a dot left of the title. */
  changed?: boolean;
  /** Bumped by the page when a refresh changed this item: the card flashes once (004/FR-021). */
  changedAt?: number;
  /** Keyboard focus and hover looks (stories, canvas). */
  focused?: boolean;
  hovered?: boolean;
  /** Enter and the context menu: Open in browser and Copy link. */
  onOpen?: () => void;
  onCopyLink?: () => void;
  /** The id is a link to the Details panel (012). */
  onOpenDetails?: (id: number) => void;
  /** The process marker and menu level of the tasks in the fold (the model carries only names). */
  tasks?: readonly TaskMarker[];
  /** A PR chip in the fold opens its pull request, by key (018 FR-008). */
  onOpenPullRequest?: (key: string) => void;
  /** The fold starts open (stories, canvas). */
  foldOpen?: boolean;
  /** The task list is driven from outside (Expand all, Collapse all, a remembered choice). */
  tasksOpen?: boolean;
  onToggleTasks?: () => void;
  /** The state pill of one's own item runs 017's Change state... */
  onChangeState?: () => void;
}

/** True once after `changedAt` goes up from the value of the first render (the first model animates nothing). */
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

/** The dot of a change since you last looked, left of the title (it sits in the card's padding). */
function ChangedDot({ compact }: { compact?: boolean }) {
  return (
    <span
      className={cx(s.changedDot, compact && s.changedDotCompact)}
      title="Changed since you last looked"
      aria-hidden="true"
    />
  );
}

/** Said by a screen reader on the card: → in the sidebar trees focuses the ID badge (treeKeys.ts). */
const HOVER_HINT = "Right arrow: hover card of the ID.";

/** The hover card of the card's ID badge, and only it (018 FR-010): from the card's own model. */
function CardHover({ p, children }: { p: WorkItemCardProps; children: ReactElement }) {
  const { card, type, state } = p;
  return (
    <WorkItemHover
      id={card.workItem}
      type={type}
      state={state}
      title={card.title}
      track={card.itemTrack}
      {...(card.team ? { team: card.team } : {})}
      {...(card.assignee
        ? {
            assignee: {
              name: card.assignee.name,
              ...(card.assignee.person ? { person: card.assignee.person } : {}),
            },
          }
        : {})}
      {...(card.chain ? { chain: card.chain } : {})}
      {...(p.onOpenDetails ? { onOpen: p.onOpenDetails } : {})}
    >
      {children}
    </WorkItemHover>
  );
}

const BLOCKER_GLYPH = { waits: "alert-triangle", tag: "alert" } as const;

/** The state dot of the compact card: the process colour, hollow for a state the process lost. */
function StateDot({ state }: { state: StateInfo }) {
  const unknown = isUnknown(state);
  return (
    <span
      className={cx(s.dot, unknown && s.dotUnknown)}
      style={state.color ? ({ ["--sc" as string]: state.color } as CSSProperties) : undefined}
      role="img"
      aria-label={`State: ${state.name}`}
      title={unknown ? "This state is no longer in the process" : state.name}
    />
  );
}

function Assignee({ card, size }: { card: WorkItemCardModel; size: "xs" | "sm" }) {
  return (
    <Avatar
      size={size}
      {...(card.assignee ? { name: card.assignee.name } : {})}
      {...(card.assignee?.person ? { person: card.assignee.person } : {})}
    />
  );
}

/** 054: what the chip says to a screen reader: the count and each snoozed alert with its end. */
function snoozedLabel(snoozed: readonly CardSnoozed[]): string {
  return `${snoozed.length} snoozed team rule alerts: ${snoozed
    .map((z) => `${z.message}, ${z.until}`)
    .join("; ")}`;
}

/** 054: the tooltip of the snoozed chip, in both densities: each alert and when it comes back. */
function SnoozedTip({ snoozed }: { snoozed: readonly CardSnoozed[] }) {
  return (
    <span className={s.snoozedTip}>
      <b>{snoozed.length} snoozed team rule alerts</b>
      {snoozed.map((z) => (
        <span key={`${z.message}:${z.until}`} className={s.snoozedTipRow}>
          <span>{z.message}</span>
          <span className={s.snoozedTipUntil}>{z.until}</span>
        </span>
      ))}
      <span className={s.snoozedTipFoot}>Right-click › Unsnooze team rule alerts</span>
    </span>
  );
}

/** The normal face: every line the card has; lines without content are not drawn. */
function NormalFace(p: WorkItemCardProps) {
  const { card, type, state } = p;
  return (
    <>
      {p.changed ? <ChangedDot /> : null}
      <div className={cx(s.head, s.line)} data-card-head="">
        <CardHover p={p}>
          <RefBadge
            kind="item"
            id={card.workItem}
            type={type}
            category={state.category}
            stateName={state.name}
            title={card.title}
            size="sm"
            tabIndex={-1}
            {...(p.onOpenDetails ? { onClick: () => p.onOpenDetails?.(card.workItem) } : {})}
          />
        </CardHover>
        {card.team ? (
          <TeamBadge
            name={card.team.name}
            initials={card.team.initials}
            colour={card.team.colour}
            {...(card.team.override ? { override: card.team.override } : {})}
            size="sm"
          />
        ) : null}
        <Assignee card={card} size="xs" />
        {card.priority ? <MetaBadge size="sm" priority={card.priority} /> : null}
        <span className={s.headRight}>
          {card.hereKind ? <HereMark kind={card.hereKind} /> : null}
          {card.asleep ? <ZzBadge text={card.asleep.text} title={card.asleep.title} /> : null}
          <StateButton
            state={state}
            readOnly={card.readOnly ?? false}
            {...(p.onChangeState ? { onChangeState: p.onChangeState } : {})}
          />
        </span>
      </div>
      <span className={s.title} title={card.title}>
        {card.title}
      </span>
      {card.parent ? (
        <span
          className={cx(s.line, s.muted, s.parent)}
          title={`${card.parent.type} ${card.parent.id}: ${card.parent.title}`}
          data-parent=""
        >
          <Glyph name="arrow-up" size={11} className={s.noShrink} />
          <span className={cx(s.mono, s.noShrink)}>#{card.parent.id}</span>
          <span className={cx(s.grow, s.clip)}>{card.parent.title}</span>
        </span>
      ) : null}
      {card.tags.length > 0 ? (
        <span className={s.badges}>
          {card.tags.map((tag) => (
            <MetaBadge key={tag} size="sm" tag={tag} />
          ))}
        </span>
      ) : null}
      {card.blockers.map((b) => {
        return (
          <span
            key={`${b.kind}:${b.text}`}
            className={cx(s.line, s.blocker, b.yourMove && s.yourMove)}
            data-blocker={b.kind}
          >
            <Glyph name={BLOCKER_GLYPH[b.kind]} size={11} />
            <span className={cx(s.grow, s.clip)}>{b.text}</span>
          </span>
        );
      })}
      {(card.alerts ?? []).map((a) => (
        <span key={a.rule} className={cx(s.line, s.alert)} data-alert={a.rule}>
          <Glyph name="circle-x" size={11} />
          <span className={cx(s.grow, s.clip)} title={a.message}>
            {a.message}
          </span>
        </span>
      ))}
      {card.snoozed?.length ? (
        <Hint text={<SnoozedTip snoozed={card.snoozed} />}>
          <span
            className={s.snoozedChip}
            tabIndex={0}
            role="group"
            aria-label={snoozedLabel(card.snoozed)}
            data-snoozed=""
          >
            <Badge tone="snoozed" icon="bell-off">
              {card.snoozed.length} snoozed
            </Badge>
          </span>
        </Hint>
      ) : null}
      {(card.links ?? []).map((link) => (
        <span key={link.id} className={cx(s.line, s.muted)} title={link.tip} data-link="">
          <Glyph name="link" size={11} className={s.noShrink} />
          <span className={cx(s.grow, s.clip)}>{link.text}</span>
        </span>
      ))}
      <PrTracks track={card.itemTrack} />
      <TasksLine
        card={card}
        {...(p.tasks ? { tasks: p.tasks } : {})}
        {...(p.onOpenDetails ? { onOpenDetails: p.onOpenDetails } : {})}
        {...(p.onOpenPullRequest ? { onOpenPullRequest: p.onOpenPullRequest } : {})}
        {...(p.foldOpen ? { defaultOpen: true } : {})}
        {...(p.tasksOpen !== undefined ? { open: p.tasksOpen } : {})}
        {...(p.onToggleTasks ? { onToggle: p.onToggleTasks } : {})}
      />
    </>
  );
}

/** The compact face: two lines of a fixed height (id, title, here mark, state dot, avatar; the strip). */
function CompactFace(p: WorkItemCardProps) {
  const { card, type, state } = p;
  const total = card.tasks ? taskTotal(card.tasks) : 0;
  return (
    <>
      {p.changed ? <ChangedDot compact /> : null}
      <div className={cx(s.line, s.compactHead)} data-card-head="">
        <CardHover p={p}>
          <RefBadge
            kind="item"
            id={card.workItem}
            type={type}
            category={state.category}
            stateName={state.name}
            title={card.title}
            size="sm"
            tabIndex={-1}
          />
        </CardHover>
        <Assignee card={card} size="xs" />
        <span className={cx(s.grow, s.clip)} title={card.title}>
          {card.title}
        </span>
        {card.hereKind ? <HereMark kind={card.hereKind} /> : null}
        {card.asleep ? <ZzBadge text={card.asleep.text} title={card.asleep.title} /> : null}
        <StateDot state={state} />
      </div>
      <div className={cx(s.line, s.compactSignals)}>
        <PrTracksCompact track={card.itemTrack} />
        {card.blockers.length > 0 ? (
          <span
            className={cx(s.signal, card.blockers.some((b) => b.yourMove) && s.yourMove)}
            title={card.blockers.map((b) => b.text).join(" · ")}
          >
            <Glyph name="clock" size={11} />
          </span>
        ) : null}
        {card.alerts?.length ? (
          <span
            className={cx(s.signal, s.alertCount)}
            title={card.alerts.map((a) => a.message).join(" · ")}
            data-alerts=""
          >
            <Glyph name="circle-x" size={11} />
            {card.alerts.length}
          </span>
        ) : null}
        {card.snoozed?.length ? (
          <Hint text={<SnoozedTip snoozed={card.snoozed} />}>
            <span
              className={cx(s.signal, s.snoozedCount)}
              tabIndex={0}
              role="group"
              aria-label={snoozedLabel(card.snoozed)}
              data-snoozed=""
            >
              <Glyph name="bell-off" size={11} />
              {card.snoozed.length}
            </span>
          </Hint>
        ) : null}
        {card.tasks && total > 0 ? (
          <span className={cx(s.mono, s.muted)} title={`${card.tasks.done} of ${total} tasks done`}>
            {card.tasks.done}/{total}
          </span>
        ) : null}
      </div>
    </>
  );
}

/**
 * A work item as a card, drawn from the shared model (018 FR-002). The shell (tone, frame, density
 * morph) is WorkCard; the parts are StateButton, TeamBadge, MetaBadge, the PR tracks (PrTracks) and the tasks line.
 * The root carries the right-click target (`data-id`, `data-level`, `data-type-name`, 017), which
 * every part inside inherits.
 */
export function WorkItemCard(p: WorkItemCardProps) {
  const { card, density = "normal" } = p;
  const flash = useFlash(p.changedAt);
  return (
    <WorkCard
      as="li"
      card={card}
      density={density}
      clickable
      className={cx(s.root, flash && s.flash, p.focused && s.focused, p.hovered && s.hovered)}
      selected={p.selected ?? false}
      highlighted={p.highlighted ?? false}
      skeleton={p.skeleton ?? false}
      label={`${p.type.name} ${card.id}, ${card.title}, ${card.state}`}
      rootProps={{
        // The page keeps the one tab stop of the tree (treeKeys.ts).
        tabIndex: -1,
        "aria-level": p.level ?? 3,
        "aria-selected": p.selected ?? false,
        "data-id": card.workItem,
        "data-level": p.menuLevel,
        "data-type-name": p.type.name,
        "data-density": density,
        "data-updated": flash ? "" : undefined,
        "aria-description": p.changed ? `Changed since you last looked. ${HOVER_HINT}` : HOVER_HINT,
      }}
    >
      {density === "compact" ? <CompactFace {...p} /> : <NormalFace {...p} />}
    </WorkCard>
  );
}
