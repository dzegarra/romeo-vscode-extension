import { Fragment, useContext, type ReactElement } from "react";
import type { CardTeam } from "../../../core/cards/models.ts";
import type { HoverChain, HoverChainLine } from "../../../core/cards/hoverCard.ts";
import type { PersonKey } from "../../../core/avatars/descriptor.ts";
import { menuContext, menuStateKey } from "../../../core/menu/target.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { cx } from "../cx.ts";
import { PrTracks, type CardTrack } from "../MiniTrack/PrTracks.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import type { StateInfo, TypeInfo } from "../types.ts";
import { MenuFlagsContext } from "./menuFlagsContext.ts";
import { HoverPopover, type HoverPopoverProps } from "./Popover.tsx";
import s from "./Popover.module.css";

/** A key and value of the card: the state, the sprint, a risk. `tone` colours the value. */
export interface HoverRow {
  k: string;
  v: string;
  tone?: "red" | "amber";
}

export interface WorkItemHoverCardProps {
  id: number;
  type: TypeInfo;
  state: StateInfo;
  title: string;
  team?: CardTeam;
  assignee?: { name: string; person?: PersonKey };
  /** The PR tracks, the hint and the next step (038), when the view holds them. */
  track?: CardTrack;
  rows?: readonly HoverRow[];
  /** What it waits for and what waits for it; absent: no chain. */
  chain?: HoverChain;
  /** A click on the card's own line or on a chain line goes to that item (the Details panel). */
  onOpen?: (id: number) => void;
  /**
   * A click on a chain line goes to the item on the board (042/FR-013), not to the Details panel: replaces `onOpen`
   * for the lines, their tooltips and the hints.
   */
  onLine?: (id: number) => void;
  /** Chain lines that are plain text: items the board does not draw. */
  plain?: ReadonlySet<number>;
}

const NEUTRAL: TypeInfo = { name: "Work item", color: "var(--fg-muted)", icon: "" };
const ARROW = { up: "↓", down: "↓", self: "●" } as const;
const TIP = {
  up: "The item waits for it",
  down: "It waits for the item",
  self: "This item",
} as const;

function Line({
  line,
  onPick,
  toBoard,
}: {
  line: HoverChainLine;
  /** None: the line is plain text. */
  onPick?: ((id: number) => void) | undefined;
  toBoard: boolean;
}) {
  const flags = useContext(MenuFlagsContext);
  const inner = (
    <>
      <span
        className={cx(s.sprint, line.tone && s[line.tone])}
        title={line.sprintName}
        data-tone={line.tone}
      >
        {line.sprint}
      </span>
      <span className={s.arrow} title={TIP[line.dir]} aria-hidden="true">
        {ARROW[line.dir]}
      </span>
      {line.held && line.type ? (
        <RefBadge
          kind="item"
          id={line.id}
          size="sm"
          type={{ ...line.type, color: line.type.color ?? NEUTRAL.color }}
          {...(line.state ? { category: line.state.category, stateName: line.state.name } : {})}
        />
      ) : (
        <RefBadge kind="item" id={line.id} size="sm" type={NEUTRAL} />
      )}
      {line.held ? (
        <span className={s.lineTitle}>{line.title}</span>
      ) : (
        <span className={cx(s.lineTitle, s.unknown)}>
          {toBoard ? "not on this board" : "not in this view"}
        </span>
      )}
      <span className={s.lineTeam}>
        {line.team ? (
          <TeamBadge
            name={line.team.name}
            initials={line.team.initials}
            colour={line.team.colour}
            {...(line.team.override ? { override: line.team.override } : {})}
            size="sm"
          />
        ) : null}
      </span>
    </>
  );
  if (line.dir === "self" || !onPick)
    return (
      <li
        className={cx(s.line, line.dir === "self" && s.self)}
        {...(toBoard && line.dir !== "self"
          ? { title: `#${String(line.id)} is not on this board` }
          : {})}
      >
        {inner}
      </li>
    );
  return (
    <li>
      <button /* style-ok: whole-card button */
        type="button"
        className={s.line}
        data-chain-line={line.id}
        // Right-click (017): the card is portalled out of the page's `markMenuTargets` root, so the
        // line writes its own context, with the flags the host sent for its item (read-only, ...).
        data-vscode-context={JSON.stringify(
          menuContext(
            {
              kind: "workItem",
              id: line.id,
              level: flags[menuStateKey("workItem", line.id)]?.level ?? "other",
              typeName: line.type?.name ?? "",
            },
            flags[menuStateKey("workItem", line.id)] ?? {},
          ),
        )}
        data-id={line.id}
        {...(line.type ? { "data-type-name": line.type.name } : {})}
        title={
          toBoard
            ? `Go to #${String(line.id)} on the board`
            : `Show #${String(line.id)} in the Details panel`
        }
        onClick={() => onPick(line.id)}
      >
        {inner}
      </button>
    </li>
  );
}

/** The body of a work item's hover card: head, title, assignee, strip, rows, then the chain (FR-010). */
export function WorkItemHoverCard(p: WorkItemHoverCardProps) {
  const unheld = p.chain?.lines.filter((l) => !l.held).map((l) => `#${String(l.id)}`) ?? [];
  const onPick = p.onLine ?? p.onOpen;
  const toBoard = p.onLine !== undefined;
  const pickable = (l: HoverChainLine): boolean => l.dir !== "self" && !p.plain?.has(l.id);
  return (
    <>
      <div className={s.head}>
        <RefBadge
          kind="item"
          id={p.id}
          size="md"
          type={p.type}
          category={p.state.category}
          stateName={p.state.name}
        />
        <span className={s.state}>{p.state.name}</span>
        {p.team ? (
          <span className={s.team}>
            <TeamBadge
              name={p.team.name}
              initials={p.team.initials}
              colour={p.team.colour}
              {...(p.team.override ? { override: p.team.override } : {})}
              size="sm"
            />
          </span>
        ) : null}
      </div>
      <span className={s.title}>{p.title}</span>
      {p.assignee ? (
        <div className={s.person}>
          <Avatar
            size="sm"
            name={p.assignee.name}
            {...(p.assignee.person ? { person: p.assignee.person } : {})}
          />
          <span>{p.assignee.name}</span>
        </div>
      ) : null}
      {p.track ? <PrTracks track={p.track} /> : null}
      {p.rows?.length ? (
        <dl className={s.rows}>
          {p.rows.map((r) => (
            <Fragment key={r.k}>
              <dt>{r.k}</dt>
              <dd className={r.tone ? s[r.tone] : undefined}>{r.v}</dd>
            </Fragment>
          ))}
        </dl>
      ) : null}
      {p.chain ? (
        <div className={s.chain} data-chain="">
          <ol>
            {p.chain.lines.map((l) => (
              <Line
                key={`${l.dir}${String(l.id)}`}
                line={l}
                toBoard={toBoard}
                onPick={pickable(l) ? onPick : undefined}
              />
            ))}
          </ol>
          {p.chain.more ? <span className={s.hint}>{p.chain.more}</span> : null}
          {p.chain.notes.map((n) => (
            <span key={n} className={s.note}>
              {n}
            </span>
          ))}
          {unheld.length ? (
            <span className={s.hint}>
              {unheld.join(" and ")} {unheld.length === 1 ? "is" : "are"}{" "}
              {toBoard ? "not on this board" : "not in this view"}:{" "}
              {unheld.length === 1 ? "its" : "their"} id only
            </span>
          ) : null}
        </div>
      ) : null}
      {toBoard ? (
        p.chain?.lines.some(pickable) ? (
          <span className={s.hint}>Click a line to go to it on the board</span>
        ) : null
      ) : p.onOpen ? (
        <span className={s.hint}>
          {p.chain
            ? "Click a line to open it in the Details panel"
            : "Click to open it in the Details panel"}
        </span>
      ) : null}
    </>
  );
}

export interface WorkItemHoverProps
  extends
    WorkItemHoverCardProps,
    Pick<HoverPopoverProps, "disabled" | "open" | "delay" | "minWidth" | "side" | "align"> {
  /** The work item's ID RefBadge: the only element that opens the card (hover or keyboard focus). */
  children: ReactElement;
}

/** `HoverPopover` with a work item's card: wraps the item's ID badge, and only it, in the trigger. */
export function WorkItemHover({
  children,
  disabled,
  open,
  delay,
  minWidth,
  side,
  align,
  ...card
}: WorkItemHoverProps) {
  return (
    <HoverPopover
      label={`#${String(card.id)} ${card.title}`}
      content={<WorkItemHoverCard {...card} />}
      {...(disabled ? { disabled } : {})}
      {...(open ? { open } : {})}
      {...(delay !== undefined ? { delay } : {})}
      {...(minWidth !== undefined ? { minWidth } : {})}
      {...(side ? { side } : {})}
      {...(align ? { align } : {})}
      openOnFocus
    >
      <span className={s.trigger} data-hover-trigger={card.id}>
        {children}
      </span>
    </HoverPopover>
  );
}
