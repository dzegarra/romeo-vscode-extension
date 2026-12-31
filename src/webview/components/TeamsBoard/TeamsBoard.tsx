import {
  memo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { CadenceSprint } from "../../../core/planner/cadences.ts";
import type { Day } from "../../../core/planner/dates.ts";
import { inWindow, isEagle, type RenderWindow } from "../../../core/planner/geometry.ts";
import { cardToken, groupToken, itemToken } from "../../../core/planner/find.ts";
import type { NoSprintBox, TeamsLayout } from "../../../core/planner/layout.ts";
import { RenderCount } from "../../pageStore.ts";
import { cx } from "../cx.ts";
import { Progress } from "../Progress/Progress.tsx";
import { Button } from "../Button/Button.tsx";
import { DragLayer, dropAxis, dropLanes, type DropView } from "../DragLayer/DragLayer.tsx";
import { PlanCard } from "../PlanCard/PlanCard.tsx";
import type { PlanCardItemProps } from "../PlanCardItem/PlanCardItem.tsx";
import type {
  PlanCardCallbacks,
  PlanCardModel,
  PlanDensity,
  PlanItemModel,
  PlanParentModel,
} from "../PlanCard/planCardTypes.ts";
import {
  PlannerBoard,
  type BoardLane,
  type PlannerBoardAxisProps,
} from "../PlannerBoard/PlannerBoard.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import s from "./TeamsBoard.module.css";
import { useMoveMotion } from "./useMoveMotion.ts";

/** What a search shows on the board (042/FR-004). Only given while something matched. */
export interface TeamsBoardFind {
  /** The matches and what contains them, as `item:12`, `feat:3`, `epic:4`. */
  lit: ReadonlySet<string>;
  /** The lanes with a match: their progress and their folded pills are not faded. */
  lanes: ReadonlySet<string>;
  /** The finished groups with a match (`done|team`): their link is not faded. */
  done: ReadonlySet<string>;
  /** The token of the current match: a ring. */
  current?: string | undefined;
}

/** What a team's section header says under its name. */
export interface TeamLabelModel {
  name: string;
  /** A line under the name, quiet. */
  sub?: string;
  /** Folded, at the right of the name: one short count of its cards, with the level name of the process. */
  count?: string;
  stats?: {
    /** A count and what it counts: "317" and the plural name (the names come from the process). */
    counts: readonly { value: string; label: string; alert?: boolean }[];
    /** Working days. */
    days: string;
    tip: string;
  };
  /** The share of the days Done. */
  progress?: { pct: number; tip: string };
  lines?: readonly { text: string; alert?: boolean }[];
}

/** A lane: what its label says, its team's sprints (the backdrop) and, when it cannot show cards, why. */
export interface TeamLaneModel {
  label: TeamLabelModel;
  /** The team's own sprints; none for a team with no sprints. */
  sprints: readonly CadenceSprint[];
  /** The team's hue (already adapted to the theme): the pills of its folded lane. */
  hue?: string;
  /** `noSprints`: the team has no sprints in the release. `notRead`: its items could not be read. */
  state?: { kind: "noSprints" | "notRead"; text: string };
}

/** The sentences of the board; the page writes them with the level names of the process. */
export interface TeamsBoardLabels {
  noSprint: string;
  /** An open card with nothing to show; `hidden` items are hidden by the options. */
  noItems: (hidden: number) => string;
  /** The pill of a folded lane: how many cards run in that span. */
  running: (count: number) => string;
  /** The link at the end of a lane to the done cards. */
  done: (count: number, unfolded: boolean) => string;
}

export interface TeamsBoardProps extends Omit<PlannerBoardAxisProps, "drop"> {
  layout: TeamsLayout;
  /** What to draw: the visible days +- 14 in 7-day buckets (`renderWindow`). */
  window: RenderWindow;
  /** By lane (team) name. */
  lanes: Readonly<Record<string, TeamLaneModel>>;
  /** The cards by work item id; the board adds position, size, open state and density. */
  groups: ReadonlyMap<number, PlanParentModel>;
  cards: ReadonlyMap<number, PlanParentModel>;
  items: ReadonlyMap<number, PlanItemModel>;
  density: PlanDensity;
  labels: TeamsBoardLabels;
  onToggleLane?: (team: string) => void;
  onToggleGroup?: (id: number) => void;
  onToggleCard?: (id: number) => void;
  /** The link to the done cards of a lane (`key` is `done|<team>`). */
  onToggleDone?: (key: string) => void;
  onOpen?: PlanCardCallbacks["onOpen"];
  onSelect?: PlanCardCallbacks["onSelect"];
  /** Left out: the plan is locked and no card can be dragged. */
  onDragStart?: PlanCardCallbacks["onDragStart"];
  /** The plan is locked: cards hear a press without looking draggable. */
  dragLocked?: boolean;
  /** The handle of a new link on each item card (034): left out while locked or a write runs. */
  linkHandle?: PlanCardItemProps["linkHandle"];
  /** A drag is running: the handles hide. */
  hideLinkHandle?: boolean;
  /** The pointer went down on a Feature card (in the lane it is drawn in): the page starts a drag (033). */
  onCardDragStart?: (id: number, lane: string, event: PointerEvent<HTMLElement>) => void;
  /** The item in the hand of a drag: its place stays, dashed and faded. */
  draggingId?: number;
  /** Picked cards dragged together (033 FR-010): their places stay dashed too. */
  draggingGroup?: readonly number[];
  /** The cards picked with Shift + click: a ring. */
  picked?: ReadonlySet<number>;
  /** Items whose write waits for Azure DevOps: a pending mark. */
  pending?: ReadonlySet<number>;
  /** The layout is the one after a move, a fold or a change of density: the boxes slide from their old places. */
  moved?: boolean;
  /**
   * Called once a new layout is in the page, before the slide measures it: the page moves the scroll there to keep a
   * card still on screen (`usePlannerAnchor`), and the slides start from where the boxes were on screen.
   */
  beforeMotion?: () => void;
  /** A drag is over a lane: the days it would land on and the header of that sprint (032 T027). */
  drop?: DropView;
  /** Drawn over the cards, in the pixels of the layout: the arrows (032 T030). */
  overlay?: ReactNode;
  /** A search is on: everything but its matches and what contains them fades. */
  find?: TeamsBoardFind | undefined;
}

/** The room a label needs (px), for `LayoutLane.minH`: padding, the badge line, name (it wraps), sub-title (it wraps at 200 px), stats, progress, lines. Only for open lanes: a folded one is a row high. */
export function laneLabelHeight(model: TeamLaneModel): number {
  const { label } = model;
  const SUB_CHARS = 30;
  let rows = 38 + (label.sub ? Math.ceil(label.sub.length / SUB_CHARS) * 15 + 3 : 0);
  rows += (label.stats ? 17 : 0) + (label.progress ? 17 : 0);
  rows += (label.lines?.length ?? 0) * 17;
  return rows + 24;
}

/** Under a team's name: its sub-title, its counts and days, its progress and its notes. */
function TeamMeta({ label, lit }: { label: TeamLabelModel; lit?: boolean | undefined }) {
  const { sub, stats, progress, lines = [] } = label;
  return (
    <span className={s.meta}>
      {sub && <span>{sub}</span>}
      {stats && (
        <span className={s.stats} title={stats.tip}>
          {stats.counts.map((count) => (
            <span key={count.label}>
              <b className={cx(count.alert && s.alertCount)}>{count.value}</b> {count.label}
            </span>
          ))}
          <span>
            <b>{stats.days}</b>d
          </span>
        </span>
      )}
      {progress && (
        <span className={s.stats} title={progress.tip}>
          <span className={s.progress} data-lit={lit || undefined}>
            <Progress done={progress.pct} inProgress={0} total={100} />
          </span>
          <span>
            <b>{progress.pct}%</b> done
          </span>
        </span>
      )}
      {lines.map((line) => (
        <span key={line.text} className={line.alert ? s.alertCount : undefined}>
          {line.text}
        </span>
      ))}
    </span>
  );
}

const place = (box: { x: number; y: number }): CSSProperties => ({ left: box.x, top: box.y });
const hueOf = (hue: string | undefined): CSSProperties =>
  ({ "--hue": hue ?? "var(--fg-subtle)" }) as CSSProperties;

type LinkHandle = NonNullable<PlanCardItemProps["linkHandle"]>;

/** The page's callbacks behind one object that never changes, so a card is not drawn again because they did. */
interface SlotHandlers {
  toggleGroup: (id: number) => void;
  toggleCard: (id: number) => void;
  open: (id: number) => void;
  select: (id: number, shift: boolean) => void;
  drag: NonNullable<PlanCardCallbacks["onDragStart"]>;
  cardDrag: (id: number, lane: string, event: PointerEvent<HTMLElement>) => void;
  link: LinkHandle;
}

interface CardSlotProps {
  kind: "group" | "card" | "item";
  id: number;
  /** The lane of a card's box. */
  lane?: string;
  model: PlanCardModel;
  x: number;
  y: number;
  flip: string;
  lit: boolean;
  current: boolean;
  handlers: SlotHandlers;
  canOpen?: boolean;
  canSelect?: boolean;
  canDrag?: boolean;
  canLink?: boolean;
  dragLocked?: boolean;
  hideLinkHandle?: boolean | undefined;
}

function sameFields(a: object, b: object): boolean {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.is(a[key as keyof typeof a], b[key as keyof typeof b]))
  );
}

/** A card at its place. Drawn again only when what it shows changes: a search redraws only what it lights (042). */
const CardSlot = memo(
  function CardSlot({
    kind,
    id,
    lane = "",
    model,
    x,
    y,
    flip,
    lit,
    current,
    handlers,
    canOpen,
    canSelect,
    canDrag,
    canLink,
    dragLocked = false,
    hideLinkHandle,
  }: CardSlotProps) {
    const ringed = "picked" in model ? model.picked : "error" in model && model.error;
    return (
      <RenderCount id="Plan.Card">
        <div
          className={s.slot}
          style={{ left: x, top: y }}
          data-flip={flip}
          data-current={current ? (ringed ? "ringed" : "") : undefined}
        >
          <PlanCard
            model={model}
            lit={lit}
            {...(kind === "item"
              ? {
                  ...(canOpen ? { onOpen: handlers.open } : {}),
                  ...(canSelect ? { onSelect: handlers.select } : {}),
                  ...(canDrag ? { onDragStart: handlers.drag } : {}),
                  ...(canLink ? { linkHandle: handlers.link } : {}),
                  ...(hideLinkHandle ? { hideLinkHandle } : {}),
                }
              : {
                  onToggle: () =>
                    kind === "group" ? handlers.toggleGroup(id) : handlers.toggleCard(id),
                  ...(canDrag
                    ? {
                        onDragStart: (_id: number, event: PointerEvent<HTMLElement>) =>
                          handlers.cardDrag(id, lane, event),
                      }
                    : {}),
                })}
            dragLocked={dragLocked}
          />
        </div>
      </RenderCount>
    );
  },
  ({ model: before, ...a }, { model: after, ...b }) =>
    sameFields(a, b) && sameFields(before, after),
);

/** The line of an open card's items with no sprint: dashed amber, the chips in rows the layout counted. */
function NoSprintLine({
  box,
  items,
  labels,
  onOpen,
  onSelect,
  picked,
  draggingGroup,
  find,
}: {
  box: NoSprintBox;
  items: ReadonlyMap<number, PlanItemModel>;
  labels: TeamsBoardLabels;
  picked?: ReadonlySet<number> | undefined;
  draggingGroup?: readonly number[] | undefined;
  find?: TeamsBoardFind | undefined;
} & Pick<PlanCardCallbacks, "onOpen" | "onSelect">) {
  const size = { width: box.w, height: box.h };
  if (!box.items.length) {
    return (
      <div
        className={s.empty}
        style={{ ...place(box), ...size }}
        data-flip={`empty|${box.cardKey}`}
      >
        {labels.noItems(box.hidden)}
      </div>
    );
  }
  return (
    <div
      className={s.noSprint}
      style={{ ...place(box), ...size }}
      data-flip={`noSprint|${box.cardKey}`}
      data-flip-size=""
      data-lit={box.items.some((entry) => find?.lit.has(itemToken(entry.id))) || undefined}
    >
      <span className={s.noSprintLabel}>{labels.noSprint}</span>
      {box.items.map((entry, index) => {
        const model = items.get(entry.id);
        const cell = box.cells[index];
        if (!model || !cell) return null;
        return (
          <div
            key={entry.id}
            className={cx(
              s.chip,
              picked?.has(entry.id) && s.picked,
              draggingGroup?.includes(entry.id) && s.dragSource,
            )}
            style={{ left: cell.x, top: cell.y, width: cell.w, ...hueOf(model.hue) }}
            data-id={entry.id}
            data-lit={find?.lit.has(itemToken(entry.id)) || undefined}
            data-current={find?.current === itemToken(entry.id) ? "" : undefined}
            title={model.title}
            aria-selected={picked?.has(entry.id) ? true : undefined}
            // Shift + press picks the chip: the browser must not extend the text selection to it.
            onMouseDown={
              onSelect
                ? (event) => {
                    if (event.shiftKey) event.preventDefault();
                  }
                : undefined
            }
            onClick={
              onSelect
                ? (event) => {
                    // The id badge opens the Details panel: that is not a pick nor a chain.
                    if (!(event.target instanceof Element && event.target.closest("button")))
                      onSelect(entry.id, event.shiftKey);
                  }
                : undefined
            }
          >
            <RefBadge
              kind="item"
              id={entry.id}
              type={model.type}
              size="sm"
              {...(model.category ? { category: model.category } : {})}
              {...(onOpen ? { onClick: () => onOpen(entry.id) } : {})}
            />
            <span className={s.chipTitle}>{model.title}</span>
            <span className={s.chipEffort}>{model.effort}</span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * The lanes of the Teams layout (032 T018): a label per team, the groups (Epics) folded or unfolded over their
 * days, the cards in packed rows inside, an opened card with its requirements and a "No sprint" line. Only what is
 * inside the render window is drawn.
 */
export function TeamsBoard({
  layout,
  window,
  lanes,
  groups,
  cards,
  items,
  density,
  labels,
  onToggleLane,
  onToggleGroup,
  onToggleCard,
  onToggleDone,
  onOpen,
  onSelect,
  onDragStart,
  dragLocked = false,
  onCardDragStart,
  linkHandle,
  hideLinkHandle,
  draggingId,
  draggingGroup,
  picked,
  pending,
  drop,
  moved = false,
  beforeMotion,
  overlay,
  find,
  ...axis
}: TeamsBoardProps) {
  const root = useRef<HTMLDivElement>(null);
  useMoveMotion(root, layout, moved, beforeMotion ? { beforeMeasure: beforeMotion } : {});
  const eagle = isEagle(axis.pxPerWeek);
  const calls = useRef({
    onToggleGroup,
    onToggleCard,
    onOpen,
    onSelect,
    onDragStart,
    onCardDragStart,
    linkHandle,
  });
  calls.current = {
    onToggleGroup,
    onToggleCard,
    onOpen,
    onSelect,
    onDragStart,
    onCardDragStart,
    linkHandle,
  };
  const [handlers] = useState<SlotHandlers>(() => ({
    toggleGroup: (id) => calls.current.onToggleGroup?.(id),
    toggleCard: (id) => calls.current.onToggleCard?.(id),
    open: (id) => calls.current.onOpen?.(id),
    select: (id, shift) => calls.current.onSelect?.(id, shift),
    drag: (id, event) => calls.current.onDragStart?.(id, event),
    cardDrag: (id, lane, event) => calls.current.onCardDragStart?.(id, lane, event),
    link: { onStart: (event, id) => calls.current.linkHandle?.onStart(event, id) },
  }));
  const here = (y: number, h: number, from: Day, to: Day): boolean =>
    inWindow(window, { y, h, from, to });
  const boardLanes: BoardLane[] = layout.lanes.map((box) => {
    const model = lanes[box.name];
    const state = model?.state;
    return {
      box,
      ...(model
        ? {
            title: model.label.name,
            // Folded: one line, so only a short count, and only when it fits whole.
            ...(!box.folded
              ? { meta: <TeamMeta label={model.label} lit={find?.lanes.has(box.name)} /> }
              : model.label.count
                ? {
                    meta: (
                      <span className={s.foldedCount} title={model.label.sub}>
                        <span>{model.label.count}</span>
                      </span>
                    ),
                  }
                : {}),
          }
        : {}),
      ...(state || !onToggleLane
        ? {}
        : { fold: { open: !box.folded, onToggle: () => onToggleLane(box.name) } }),
      ...(state
        ? {
            note: (
              <span className={state.kind === "notRead" ? s.notRead : undefined}>{state.text}</span>
            ),
          }
        : {}),
    };
  });
  return (
    <PlannerBoard
      {...axis}
      lanes={boardLanes}
      height={layout.height}
      rootRef={root}
      {...(drop ? { drop: dropAxis(drop) } : {})}
      finding={find !== undefined}
    >
      {layout.groupRegions
        .filter((box) => here(box.y, box.h, box.from, box.to))
        .map((box) => {
          const model = groups.get(Number(box.key.split("|")[0]));
          return (
            <div
              key={`groupRegion|${box.key}`}
              className={s.groupRegion}
              data-flip={`groupRegion|${box.key}`}
              data-flip-size=""
              data-lit={find?.lit.has(groupToken(Number(box.key.split("|")[0]))) || undefined}
              style={{ ...place(box), width: box.w, height: box.h, ...hueOf(model?.hue) }}
            />
          );
        })}
      {layout.groups
        .filter((box) => here(box.y, box.h, box.from, box.to))
        .map((box) => {
          const model = groups.get(box.group.id);
          if (!model) return null;
          const token = groupToken(box.group.id);
          return (
            <CardSlot
              key={`group|${box.key}`}
              kind="group"
              id={box.group.id}
              x={box.x}
              y={box.y}
              flip={`group|${box.key}`}
              model={{ ...model, open: box.open, width: box.w, height: box.h, density, eagle }}
              lit={find?.lit.has(token) === true}
              current={find?.current === token}
              handlers={handlers}
            />
          );
        })}
      {layout.regions
        .filter((box) => here(box.y, box.h, box.from, box.to))
        .map((box) => {
          const model = cards.get(Number(box.cardKey.split("|")[0]));
          return (
            <div
              key={`region|${box.cardKey}`}
              className={s.region}
              data-flip={`region|${box.cardKey}`}
              data-flip-size=""
              data-lit={find?.lit.has(cardToken(Number(box.cardKey.split("|")[0]))) || undefined}
              style={{ ...place(box), width: box.w, height: box.h, ...hueOf(model?.hue) }}
            />
          );
        })}
      {layout.cards
        .filter((box) => here(box.y, box.h, box.from, box.to))
        .map((box) => {
          const model = cards.get(box.card.id);
          if (!model) return null;
          const token = cardToken(box.card.id);
          return (
            <CardSlot
              key={`card|${box.key}`}
              kind="card"
              id={box.card.id}
              lane={box.lane}
              x={box.x}
              y={box.y}
              flip={`card|${box.key}`}
              model={{
                ...model,
                open: box.open,
                unplanned: box.unplanned,
                width: box.w,
                height: box.h,
                density,
                eagle,
                ...(drop?.parent?.id === box.card.id && drop.lane === box.lane
                  ? { dropTarget: drop.refused ? ("refused" as const) : ("ok" as const) }
                  : {}),
              }}
              lit={find?.lit.has(token) === true}
              current={find?.current === token}
              handlers={handlers}
              canDrag={onCardDragStart !== undefined}
              dragLocked={dragLocked}
            />
          );
        })}
      {layout.foot
        .filter((box) => here(box.y, box.h, axis.releaseStart, axis.releaseStart + 28))
        .flatMap((box) =>
          box.links.map((link) => (
            <span
              key={link.key}
              className={s.foot}
              style={{ ...place(box), width: box.w, height: box.h }}
              data-flip={link.key}
              data-lit={find?.done.has(link.key) || undefined}
            >
              <Button
                variant="raw"
                folds={link.unfolded ? "open" : "closed"}
                onClick={() => onToggleDone?.(link.key)}
              >
                {labels.done(link.count, link.unfolded)}
              </Button>
            </span>
          )),
        )}
      {layout.pills
        .filter((box) => here(box.y, box.h, box.from, box.to))
        .map((box) => (
          <span
            key={`pill|${box.lane}|${String(box.from)}`}
            className={s.pill}
            style={{ ...place(box), width: box.w, height: box.h, ...hueOf(lanes[box.lane]?.hue) }}
            data-flip={`pill|${box.lane}|${String(box.from)}`}
            data-lit={find?.lanes.has(box.lane) || undefined}
            title={labels.running(box.count)}
          >
            {box.count}
          </span>
        ))}
      {layout.noSprint
        .filter((box) => here(box.y, box.h, box.from, box.to))
        .map((box) => (
          <NoSprintLine
            key={`noSprint|${box.cardKey}`}
            box={box}
            items={items}
            labels={labels}
            onOpen={onOpen}
            onSelect={onSelect}
            picked={picked}
            draggingGroup={draggingGroup}
            find={find}
          />
        ))}
      {layout.items
        .filter((box) => here(box.y, box.h, box.item.from ?? window.d0, box.item.to ?? window.d1))
        .map((box) => {
          const model = items.get(box.item.id);
          if (!model) return null;
          const token = itemToken(box.item.id);
          return (
            <CardSlot
              key={`item|${box.cardKey}|${String(box.item.id)}`}
              kind="item"
              id={box.item.id}
              x={box.x}
              y={box.y}
              flip={`item|${String(box.item.id)}`}
              model={{
                ...model,
                width: box.w,
                eagle,
                ...(pending?.has(model.id) ? { pending: "move" as const, spinner: true } : {}),
                ...(draggingId === model.id || draggingGroup?.includes(model.id)
                  ? { dragging: true }
                  : {}),
                ...(picked?.has(model.id) ? { picked: true } : {}),
              }}
              lit={find?.lit.has(token) === true}
              current={find?.current === token}
              handlers={handlers}
              canOpen={onOpen !== undefined}
              canSelect={onSelect !== undefined}
              canDrag={onDragStart !== undefined}
              canLink={linkHandle !== undefined}
              hideLinkHandle={hideLinkHandle}
              dragLocked={dragLocked}
            />
          );
        })}
      {drop &&
        dropLanes(drop).flatMap((view) =>
          layout.lanes
            .filter((box) => box.name === view.lane)
            .map((box) => (
              <DragLayer
                key={`drag|${view.lane}`}
                view={view}
                lane={box}
                releaseStart={axis.releaseStart}
                pxPerWeek={axis.pxPerWeek}
              />
            )),
        )}
      {overlay}
    </PlannerBoard>
  );
}
