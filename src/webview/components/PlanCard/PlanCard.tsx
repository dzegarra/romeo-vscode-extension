import type { CSSProperties } from "react";
import { cx } from "../cx.ts";
import { FoldChevron } from "../Board/fold.tsx";
import { PlanBadge } from "../PlanBadge/PlanBadge.tsx";
import { PlanCardItem, type PlanCardItemProps } from "../PlanCardItem/PlanCardItem.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import type {
  PlanCardCallbacks,
  PlanCardModel,
  PlanItemModel,
  PlanParentModel,
} from "./planCardTypes.ts";
import s from "./PlanCard.module.css";

export type {
  PlanCardCallbacks,
  PlanCardModel,
  PlanDensity,
  PlanItemModel,
  PlanParentModel,
} from "./planCardTypes.ts";

/** How many badges fit next to the title: a card of one column keeps the title and one badge, the others are counted. */
export function badgeRoom(width: number | undefined): number {
  if (width === undefined || width >= 320) return Number.POSITIVE_INFINITY;
  return width < 200 ? 1 : 3;
}

/** A parent this wide or less shows only its title; zooming in brings the rest. */
export const TITLE_ONLY_WIDTH = 160;

export type PlanCardProps = {
  model: PlanCardModel;
  /** While the board is finding (042/FR-004): the card keeps its look, the others fade. */
  lit?: boolean | undefined;
} & PlanCardCallbacks &
  Pick<PlanCardItemProps, "linkHandle" | "hideLinkHandle">;

const isItem = (model: PlanCardModel): model is PlanItemModel =>
  model.level === "requirement" || model.level === "bug";

function PlanCardParent({
  model,
  onToggle,
  onDragStart,
  dragLocked,
  lit,
}: { model: PlanParentModel; lit?: boolean | undefined } & Pick<
  PlanCardCallbacks,
  "onToggle" | "onDragStart" | "dragLocked"
>) {
  const { level, id, title, open } = model;
  const group = level === "group";
  const comfortable = model.density === "comfortable";
  const room = badgeRoom(model.width);
  const eagle = model.eagle === true;
  const titleOnly = eagle || (model.width !== undefined && model.width <= TITLE_ONLY_WIDTH);
  const toggle = (): void => onToggle?.(id);
  // A Feature card is dragged along its lane (033); a group is not.
  const pressable = onDragStart !== undefined && model.level === "card" && id !== undefined;
  const draggable = pressable && !dragLocked;
  return (
    <div
      className={cx(
        s.card,
        s.parent,
        s[group ? "group" : "cardLevel"],
        s[model.shade ?? model.tone],
        comfortable && s.comfortable,
        open && s.open,
        model.error && s.error,
        model.unplanned && s.unplanned,
        draggable && s.draggable,
        model.dropTarget === "ok" && s.dropOk,
      )}
      style={{ "--hue": model.hue, width: model.width, height: model.height } as CSSProperties}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      aria-label={`${open ? "Fold" : "Unfold"} ${title}`}
      title={`${title} · click anywhere on this card to ${open ? "fold" : "unfold"}`}
      data-id={id}
      data-lit={lit || undefined}
      data-tip={group ? "epic" : "feature"}
      // What the card's right-click menu reads (041/FR-001); the "no group" card is no work item.
      data-plan-level={id === undefined ? undefined : level}
      data-plan-finished={id === undefined ? undefined : model.category === "Completed"}
      data-drop-target={model.dropTarget}
      data-nopan={pressable ? "" : undefined}
      onPointerDown={
        pressable
          ? (event) => {
              if (event.button === 0) onDragStart(id, event);
            }
          : undefined
      }
      onClick={toggle}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          toggle();
        }
      }}
    >
      <span className={s.lead}>
        <span className={cx(s.fold, !titleOnly && !group && s.tight)}>
          <FoldChevron open={open} />
        </span>
        {!titleOnly && id !== undefined && (
          <RefBadge
            kind="item"
            id={id}
            type={model.type}
            size="sm"
            tabIndex={-1}
            {...(model.category ? { category: model.category } : {})}
          />
        )}
        <span className={s.text}>
          <span className={s.name}>{title}</span>
          {!titleOnly && comfortable && model.meta && <span className={s.meta}>{model.meta}</span>}
        </span>
        {!titleOnly && !comfortable && model.count && (
          <span className={s.count}>{model.count}</span>
        )}
        {!titleOnly &&
          model.badges.slice(0, room).map((badge) => <PlanBadge key={badge} kind={badge} />)}
        {!titleOnly && model.badges.length > room && (
          <span className={s.more}>+{model.badges.length - room}</span>
        )}
      </span>
      {!titleOnly && model.days && (
        <span className={s.days} title={model.daysTip}>
          {model.days}
        </span>
      )}
    </div>
  );
}

/**
 * The card of the Release planner, in three looks: a group is FILLED with its hue, a card level OUTLINED, a requirement
 * or a bug NEUTRAL grey with a border of the hue. A group or card level is the fold button.
 */
export function PlanCard({ model, lit, ...handlers }: PlanCardProps) {
  if (isItem(model)) return <PlanCardItem model={model} lit={lit} {...handlers} />;
  return (
    <PlanCardParent
      model={model}
      lit={lit}
      {...(handlers.onToggle ? { onToggle: handlers.onToggle } : {})}
      {...(handlers.onDragStart ? { onDragStart: handlers.onDragStart } : {})}
      {...(handlers.dragLocked ? { dragLocked: true } : {})}
    />
  );
}
