import {
  cloneElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";
import { useNarrow } from "../../useNarrow.ts";
import { DEFAULT_POPOVER_DELAY } from "../../popover/popoverDelay.ts";
import { placePopover } from "../../popover/popoverPlacement.ts";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
import s from "./Popover.module.css";

/** At or below this sidebar width there is no room for a hover card: the trigger keeps its click. */
export const HOVER_CARD_MIN_WIDTH = 261;
/** The card's own width, shrunk to fit the view (`placePopover`). */
export const POPOVER_WIDTH = 300;
const VIEW_MARGIN = 8;
/** How long the pointer may be between the trigger and the card before it closes. */
const CLOSE_GRACE_MS = 120;

export interface HoverPopoverProps {
  /** What the card says; drawn only while it is open. */
  content: ReactNode;
  /** The one element the pointer rests on (it keeps its own click; it is the anchor, not a toggle). */
  children: ReactElement;
  /** Accessible name of the card. */
  label: string;
  /** No card at all (a view that is too narrow, or an item with nothing to say). */
  disabled?: boolean;
  /** Milliseconds before it opens; `popoverDelay.ts` says the default. */
  delay?: number;
  /** Narrower panels than this get no card; `0` always shows it. */
  minWidth?: number;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  /** Draws the card open and keeps it (stories, canvas). */
  open?: boolean;
  /** A click in the card does not reach the card of the list behind it. */
  className?: string;
  /**
   * Keyboard focus on the trigger opens it at once, and blur closes it (018 FR-010). The button
   * inside the trigger gets `aria-haspopup` and `aria-expanded`.
   */
  openOnFocus?: boolean;
  /** A click on the trigger opens it too (the "+N" list); it stays open until the pointer or focus leaves. */
  openOnClick?: boolean;
  /** The card is as wide as the view allows (view width minus the margins), not the usual 300 px. */
  fill?: boolean;
  /** Told when it opens or closes (the "+N" pill draws its open look). */
  onOpenChange?: (open: boolean) => void;
}

/** The card's class: the surface of `PopoverCard`, so the portalled popup and the card in a story match. */
export const cardClass = (scrollable?: boolean, extra?: string) =>
  [s.popover, scrollable && s.scrollable, extra].filter(Boolean).join(" ");

type TriggerProps = {
  ref?: Ref<HTMLElement>;
  onPointerEnter?: (e: PointerEvent) => void;
  onPointerLeave?: (e: PointerEvent) => void;
  onFocus?: (e: FocusEvent) => void;
  onBlur?: (e: FocusEvent) => void;
  onClick?: (e: MouseEvent<HTMLElement>) => void;
};

/**
 * The hover card shell (018 FR-010, FR-011): opens on baby-ui's popover after the hover delay and stays
 * while the pointer is on it, because its lines are buttons (so it is a popover, not a tooltip).
 * It anchors to the trigger without toggling on click. Escape closes it. No focus is taken.
 * The pointer events are the only way in: PersonCard and the work item card both build on it.
 */
export function HoverPopover({
  content,
  children,
  label,
  disabled,
  delay = DEFAULT_POPOVER_DELAY,
  minWidth = HOVER_CARD_MIN_WIDTH,
  side = "bottom",
  align = "start",
  open: forced,
  className,
  openOnFocus,
  openOnClick,
  fill,
  onOpenChange,
}: HoverPopoverProps) {
  const [open, setOpen] = useState(false);
  // Base UI does not animate a popover that mounts already open (`open` in a story): it enters from a closed first render.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [narrowRef, narrow] = useNarrow(minWidth);
  // The card is portalled; its tokens come from the nearest themed ancestor (Storybook), else the body.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  const anchorRef = useCallback(
    (el: HTMLElement | null) => {
      narrowRef(el);
      anchorEl.current = el;
      setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null);
    },
    [narrowRef],
  );
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clear = () => {
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = undefined;
  };
  useEffect(() => clear, []);
  const off = disabled || (minWidth > 0 && narrow);
  useEffect(() => {
    if (off) {
      clear();
      setOpen(false);
    }
  }, [off]);

  const schedule = useCallback((want: boolean, wait: number) => {
    clear();
    timer.current = setTimeout(() => setOpen(want), wait);
  }, []);
  const enter = (e: PointerEvent) => {
    if (off || e.pointerType === "touch") return;
    schedule(true, delay);
  };
  const leave = () => schedule(false, CLOSE_GRACE_MS);
  // Only keyboard focus (`:focus-visible`) opens it: a click focuses the badge too and must not.
  const focusedOpen = useRef(false);
  // Escape in the card gives the focus back to the trigger: that one focus must not open it again.
  const escaped = useRef(false);
  const focusIn = (e: FocusEvent) => {
    if (escaped.current) {
      escaped.current = false;
      return;
    }
    if ((e.relatedTarget as Element | null)?.closest?.("[data-hover-popover]")) return;
    if (off || !openOnFocus || !(e.target as Element).matches(":focus-visible")) return;
    clear();
    focusedOpen.current = true;
    setOpen(true);
  };
  const focusOut = (e: FocusEvent) => {
    // Focus moving into the card (the "+N" rows) keeps it open; the card's own blur closes it.
    if ((e.relatedTarget as Element | null)?.closest?.("[data-hover-popover]")) return;
    if (!focusedOpen.current) return;
    focusedOpen.current = false;
    clear();
    setOpen(false);
  };

  const shown = !off && (forced ?? open);
  const anchorEl = useRef<HTMLElement | null>(null);
  const told = useRef(onOpenChange);
  told.current = onOpenChange;
  useEffect(() => told.current?.(shown), [shown]);
  // The card keeps its last content while it leaves, so it does not empty during the exit.
  const drawn = useRef(content);
  if (shown) drawn.current = content;
  useEffect(() => {
    if (!openOnFocus) return;
    const button = anchorEl.current?.querySelector("button");
    // Only a changed value is written: an identical refresh leaves the DOM untouched (004/FR-021).
    const set = (name: string, value: string) => {
      if (button && button.getAttribute(name) !== value) button.setAttribute(name, value);
    };
    set("aria-haspopup", "dialog");
    set("aria-expanded", String(shown));
  });
  const width = placePopover({
    anchorLeft: 0,
    anchorRight: 0,
    viewWidth:
      typeof document === "undefined"
        ? POPOVER_WIDTH
        : document.documentElement.clientWidth || POPOVER_WIDTH,
    preferredWidth: fill ? Number.MAX_SAFE_INTEGER : POPOVER_WIDTH,
    margin: VIEW_MARGIN,
    align: "start",
  }).width;

  // The trigger keeps its own handlers and ref; ours run after them.
  const own = (children as ReactElement<TriggerProps>).props;
  const triggerRef = useCallback(
    (el: HTMLElement | null) => {
      anchorRef(el);
      if (typeof own.ref === "function") own.ref(el);
      else if (own.ref) (own.ref as { current: HTMLElement | null }).current = el;
    },
    [anchorRef, own.ref],
  );
  const trigger = cloneElement(children as ReactElement<TriggerProps>, {
    ref: triggerRef,
    onPointerEnter: (e: PointerEvent) => {
      own.onPointerEnter?.(e);
      enter(e);
    },
    onPointerLeave: (e: PointerEvent) => {
      own.onPointerLeave?.(e);
      leave();
    },
    onFocus: (e: FocusEvent) => {
      own.onFocus?.(e);
      focusIn(e);
    },
    onBlur: (e: FocusEvent) => {
      own.onBlur?.(e);
      focusOut(e);
    },
    ...(openOnClick
      ? {
          onClick: (e: MouseEvent<HTMLElement>) => {
            own.onClick?.(e);
            if (off) return;
            clear();
            setOpen(true);
          },
        }
      : {}),
  });

  return (
    <>
      {trigger}
      <Popover
        open={shown && ready}
        onOpenChange={(next, details) => {
          if (next) return;
          const { reason, event } = details;
          const target =
            event instanceof globalThis.FocusEvent ? event.relatedTarget : event.target;
          // The focus that opened the card can still reach the document once it is up, and a press on the
          // trigger is its own: neither is "outside".
          if (
            (reason === "focus-out" || reason === "outside-press") &&
            target instanceof Node &&
            anchorEl.current?.contains(target)
          ) {
            return;
          }
          // Escape inside the card: back to the trigger, and that focus must not open it again.
          if (reason === "escape-key" && document.activeElement?.closest("[data-hover-popover]")) {
            escaped.current = true;
            focusedOpen.current = false;
            clear();
            anchorEl.current?.querySelector("button")?.focus();
            escaped.current = false;
          }
          setOpen(false);
        }}
      >
        <PopoverContent
          anchor={anchorEl}
          {...(themed ? { container: themed } : {})}
          side={side}
          align={align}
          sideOffset={6}
          initialFocus={false}
          finalFocus={false}
          aria-label={label}
          data-hover-popover=""
          className={cardClass(false, className)}
          style={{ width }}
          onPointerEnter={clear}
          onPointerLeave={leave}
          onClick={(e) => e.stopPropagation()}
          onBlur={(e) => {
            const to = e.relatedTarget as Element | null;
            if (to && (e.currentTarget.contains(to) || anchorEl.current?.contains(to))) return;
            focusedOpen.current = false;
            setOpen(false);
          }}
          onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}
        >
          {drawn.current}
        </PopoverContent>
      </Popover>
    </>
  );
}

export interface PopoverCardProps {
  children: ReactNode;
  /** The card drawn in place, without the popup: stories and the canvas draw it in place. */
  width?: number;
  /** Limit the height to the room the popup leaves in the viewport and scroll the content inside (the hover host). */
  scrollable?: boolean;
}

/** The surface of a hover card: the same look in the portal and in a story. */
export function PopoverCard({ children, width, scrollable }: PopoverCardProps) {
  return (
    <div className={cardClass(scrollable)} style={width ? { width } : undefined} role="dialog">
      {children}
    </div>
  );
}
