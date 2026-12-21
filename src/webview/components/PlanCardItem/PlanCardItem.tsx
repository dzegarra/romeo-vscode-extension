import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { PlanBadge } from "../PlanBadge/PlanBadge.tsx";
import type { PlanCardCallbacks, PlanItemModel } from "../PlanCard/planCardTypes.ts";
import s from "../PlanCard/PlanCard.module.css";
import { Spinner } from "../Spinner/Spinner.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";

/** A chip is small: the first badges (the worst first) show, the others are counted. */
const MAX_BADGES = 2;
/** A card of one column inside an open parent (140 px) has no room for a badge: only "+N". */
const NARROW = 150;

export interface PlanCardItemProps extends Pick<
  PlanCardCallbacks,
  "onOpen" | "onSelect" | "onDragStart"
> {
  model: PlanItemModel;
  /** The handle of a new link (034 US2): left out while locked, the card shows none. `onStart` gets the pointer down. */
  linkHandle?: { onStart: (event: ReactPointerEvent<HTMLButtonElement>, id: number) => void };
  /** A link (or a card) is being dragged: the handle hides. */
  hideLinkHandle?: boolean;
  /** While editing (035/FR-016): a click on the estimate opens the editor (the page sets `estimateEditor`). */
  onEstimate?: (id: number) => void;
  /** The estimate editor, open on this card: drawn inline, under the card's head. */
  estimateEditor?: ReactNode;
}

/**
 * A requirement or a bug as a grey card with a border in the hue of its grouping: id, activity, badges, effort,
 * assignee and the title. Readiness shows in the border and the surface. In the eagle view only the title.
 */
export function PlanCardItem({
  model,
  onOpen,
  onSelect,
  onDragStart,
  linkHandle,
  hideLinkHandle,
  onEstimate,
  estimateEditor,
}: PlanCardItemProps) {
  const { id, title } = model;
  const effortClass = cx(s.effort, model.effort === "–" && s.none);
  const effort: ReactNode =
    model.pending === "move" && model.spinner ? (
      <span className={s.spinner}>
        <Spinner size={12} label="Writing" />
      </span>
    ) : onEstimate && !model.pending ? (
      <Button
        variant="raw"
        inline
        title={model.effortTip ?? "Edit the estimate"}
        ariaLabel={`Estimate of #${String(id)}: ${model.effort}`}
        aria-expanded={estimateEditor ? true : undefined}
        // A click here edits the estimate: it is neither a pick nor the start of a drag.
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onEstimate(id);
        }}
      >
        <span className={cx(effortClass, s.effortButton)}>{model.effort}</span>
      </Button>
    ) : (
      <span className={effortClass} title={model.effortTip}>
        {model.effort}
      </span>
    );
  const max = model.width !== undefined && model.width < NARROW ? 0 : MAX_BADGES;
  return (
    <div
      className={cx(
        s.card,
        s.item,
        model.eagle && s.eagle,
        s[model.shade ?? model.tone],
        model.error && s.error,
        model.unplanned && s.unplanned,
        onSelect && s.selectable,
        model.selected && s.selected,
        model.picked && s.picked,
        model.pending === "move" && s.pendingMove,
        model.pending === "link" && s.pendingLink,
        onDragStart && !model.pending && s.draggable,
        model.dragging && s.dragSource,
      )}
      aria-busy={model.pending ? true : undefined}
      style={{ "--hue": model.hue, width: model.width } as CSSProperties}
      data-id={id}
      data-card-id={id}
      data-tip="item"
      data-nopan={onDragStart && !model.pending ? "" : undefined}
      aria-selected={model.picked ? true : undefined}
      onClick={
        onSelect
          ? (event) => {
              if (!(event.target instanceof Element && event.target.closest("button")))
                onSelect(id, event.shiftKey);
            }
          : undefined
      }
      onPointerDown={
        onDragStart && !model.pending
          ? (event) => {
              if (event.button === 0) onDragStart(id, event);
            }
          : undefined
      }
      onMouseDown={
        onSelect
          ? (event) => {
              if (event.shiftKey) event.preventDefault();
            }
          : undefined
      }
    >
      {!model.eagle && (
        <div className={s.head}>
          <RefBadge
            kind="item"
            id={id}
            type={model.type}
            size="sm"
            title={title}
            {...(model.category ? { category: model.category } : {})}
            {...(onOpen ? { onClick: () => onOpen(id) } : {})}
          />
          {model.activity && (
            <span className={s.activity} title={model.activity}>
              {model.activity}
            </span>
          )}
          {model.noCapacity && (
            <span
              className={s.noCapacity}
              role="img"
              aria-label={`No capacity in ${model.noCapacity}`}
              title={`No capacity in ${model.noCapacity}`}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 1.5 15 14H1L8 1.5Zm-.8 4.5v4h1.6V6H7.2Zm0 5v1.6h1.6V11H7.2Z" />
              </svg>
            </span>
          )}
          {model.outside && (
            <span
              className={cx(s.outsideMark, model.outside.added && s.outsideAdded)}
              data-nopan=""
              data-popup=""
              onPointerDown={(event) => event.stopPropagation()}
            >
              <Button variant="raw" inline ariaLabel={model.outside.text} haspopup="true">
                <span className={cx(s.noCapacity, s.outsideButton)}>
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M8 1.5 15 14H1L8 1.5Zm-.8 4.5v4h1.6V6H7.2Zm0 5v1.6h1.6V11H7.2Z" />
                  </svg>
                </span>
              </Button>
              {/* Padded at the top, so the pointer can cross from the mark into the popup */}
              <span className={s.outsideWrap}>
                <span className={s.outsidePop} role="group" aria-label={model.outside.text}>
                  <span className={s.outsideText}>{model.outside.text}</span>
                  {model.outside.added ? (
                    <span className={s.outsideDone}>Added to this sprint</span>
                  ) : (
                    model.outside.onAdd && (
                      <Button
                        variant="link"
                        inline
                        onClick={(event) => {
                          event.stopPropagation();
                          model.outside?.onAdd?.();
                        }}
                      >
                        {model.outside.action}
                      </Button>
                    )
                  )}
                </span>
              </span>
            </span>
          )}
          {model.badges.slice(0, max).map((badge) => (
            <PlanBadge key={badge} kind={badge} tip={false} />
          ))}
          {model.badges.length > max && (
            <span className={s.more} title={model.badges.slice(max).join(", ")}>
              +{model.badges.length - max}
            </span>
          )}
          {effort}
          {model.who && <Avatar name={model.who} size="xs" card={false} />}
        </div>
      )}
      <div className={cx(s.title, model.eagle && s.eagleTitle)}>{title}</div>
      {estimateEditor && (
        <div
          className={s.estimateEditor}
          data-nopan=""
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          {estimateEditor}
        </div>
      )}
      {/* Centred ON the right border (half outside); an item card does not clip */}
      {linkHandle && !model.pending && (
        <span className={cx(s.linkHandle, hideLinkHandle && s.linkHandleHidden)}>
          <Button
            variant="raw"
            ariaLabel={`Draw a link from #${String(id)}`}
            title="Drag onto another card to link them"
            data-link-handle=""
            data-nopan=""
            {...(hideLinkHandle ? { tabIndex: -1 } : {})}
            onPointerDown={(event) => {
              if (event.button === 0) {
                event.stopPropagation();
                linkHandle.onStart(event, id);
              }
            }}
          />
        </span>
      )}
    </div>
  );
}
