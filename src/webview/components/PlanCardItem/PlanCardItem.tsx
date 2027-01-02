import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { HoverPopover } from "../Popover/Popover.tsx";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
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
  "onOpen" | "onSelect" | "onDragStart" | "dragLocked"
> {
  model: PlanItemModel;
  /** While the board is finding (042/FR-004): the card keeps its look, the others fade. */
  lit?: boolean | undefined;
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
 * The estimate editor on baby-ui's popover, under the estimate button. The parent decides when it is open (it is mounted only
 * then, so the board's many cards carry none); nothing here closes it. Its events do not reach the card: React events bubble
 * through the portal, so a press, a click or a key in it must stop here.
 */
function EstimateEditorPopover({
  anchor,
  children,
}: {
  anchor: { current: HTMLElement | null };
  children: ReactNode;
}) {
  // Base UI does not animate a popover that mounts already open: the first render is closed, so it enters.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // The portalled content takes its tokens from the nearest themed ancestor (Storybook), else the body.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  useEffect(
    () => setThemed(anchor.current?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null),
    [anchor],
  );
  return (
    <Popover open={ready}>
      <PopoverContent
        anchor={anchor}
        {...(themed ? { container: themed } : {})}
        side="bottom"
        align="end"
        sideOffset={4}
        // The input takes the focus itself (`autoFocus`); when the editor closes the focus is not given back.
        initialFocus={false}
        finalFocus={false}
        aria-label="Estimate"
        className={s.estimateEditor}
        data-nopan=""
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

/**
 * A requirement or a bug as a grey card with a border in the hue of its grouping: id, activity, badges, effort,
 * assignee and the title. Readiness shows in the border and the surface. In the eagle view only the title.
 */
export function PlanCardItem({
  model,
  lit,
  onOpen,
  onSelect,
  onDragStart,
  dragLocked,
  linkHandle,
  hideLinkHandle,
  onEstimate,
  estimateEditor,
}: PlanCardItemProps) {
  const { id, title } = model;
  const estimateAnchor = useRef<HTMLElement | null>(null);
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
        ref={(el) => {
          estimateAnchor.current = el;
        }}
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
        model.compact && s.compact,
        s[model.shade ?? model.tone],
        model.error && s.error,
        model.unplanned && s.unplanned,
        onSelect && s.selectable,
        model.selected && s.selected,
        model.picked && s.picked,
        model.pending === "move" && s.pendingMove,
        model.pending === "link" && s.pendingLink,
        onDragStart && !dragLocked && !model.pending && s.draggable,
        model.dragging && s.dragSource,
        model.dragging && model.held && s.held,
      )}
      aria-busy={model.pending ? true : undefined}
      style={{ "--hue": model.hue, width: model.width } as CSSProperties}
      data-id={id}
      data-card-id={id}
      data-lit={lit || undefined}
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
      {!model.eagle && !model.compact && (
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
            <HoverPopover
              label={model.outside.text}
              openOnFocus
              minWidth={0}
              align="end"
              className={s.outsideCard}
              content={
                // A press in the card must not start the card's drag.
                <span
                  className={s.outsidePop}
                  data-nopan=""
                  onPointerDown={(event) => event.stopPropagation()}
                >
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
              }
            >
              {/* `data-tip` marks it as its own target: the page's hover card steps aside while the pointer or the focus is here */}
              <span
                className={cx(s.outsideMark, model.outside.added && s.outsideAdded)}
                data-nopan=""
                data-tip="outside"
                onPointerDown={(event) => event.stopPropagation()}
              >
                <Button variant="raw" inline ariaLabel={model.outside.text} haspopup="true">
                  <span className={cx(s.noCapacity, s.outsideButton)}>
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M8 1.5 15 14H1L8 1.5Zm-.8 4.5v4h1.6V6H7.2Zm0 5v1.6h1.6V11H7.2Z" />
                    </svg>
                  </span>
                </Button>
              </span>
            </HoverPopover>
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
      {model.compact && onOpen ? (
        // With no id badge, the title opens the item. A press on it still drags the card.
        <div className={s.compactTitle}>
          <Button
            variant="raw"
            inline
            title={title}
            ariaLabel={`#${String(id)} ${title}`}
            onClick={() => onOpen(id)}
          >
            <span className={s.title}>{title}</span>
          </Button>
        </div>
      ) : (
        <div
          className={cx(s.title, model.eagle && s.eagleTitle)}
          {...(model.compact ? { title } : {})}
        >
          {title}
        </div>
      )}
      {estimateEditor && !model.compact && (
        <EstimateEditorPopover anchor={estimateAnchor}>{estimateEditor}</EstimateEditorPopover>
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
