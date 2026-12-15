import * as RadixPopover from "@radix-ui/react-popover";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { DEFAULT_POPOVER_DELAY } from "../../popover/popoverDelay.ts";
import { POPOVER_WIDTH, PopoverCard } from "../Popover/Popover.tsx";

export type HoverTargetKind = "item" | "feature" | "epic" | "capacity" | "structure";

/** What the pointer rests on: an element marked `data-tip`, `data-id` (and `data-lane` for an Epic). */
export interface HoverTarget {
  kind: HoverTargetKind;
  id: number;
  /** The lane of an Epic line (an Epic has a group in each lane). */
  lane?: string;
  /** A `capacity` or `structure` target (a load meter, a cell of the structure matrix): the key the page resolves to the card (`person|team|sprint`); `id` is 0. */
  key?: string;
  rect: DOMRect;
}

export interface HoverCardHostProps {
  /** The board's scroll area: the element the pointer and the keyboard act in. */
  area: RefObject<HTMLElement | null>;
  /** The content of the card (`WorkItemHoverCard` and its rows); none: no card for that target. */
  render: (
    target: HoverTarget,
  ) => { content: ReactNode; label: string; wide?: boolean } | undefined;
  /** Options > hover cards: off, no card at all. */
  enabled?: boolean;
  /** Milliseconds the pointer rests before the card shows. */
  delay?: number;
  /** How long the card stays once the pointer leaves, so it can reach the card across the gap. */
  grace?: number;
}

/** How long the card stays after the pointer leaves the element or the card (ms). */
export const HOVER_GRACE_MS = 250;
const WIDE_WIDTH = 400;
const VIEW_MARGIN = 8;

/**
 * One hover card for the whole planner (a card per bar would be thousands of popovers): the pointer
 * resting on an element marked `data-tip="item|feature|epic"` and `data-id` (or `data-tip="capacity"` and `data-key`, a load meter) shows it on the 018
 * `PopoverCard` surface, keyboard focus shows it at once (not the focus of a click), scrolling and a
 * press hide it; leaving hides it unless the pointer reaches the card within the grace time, and it
 * stays while the pointer is on it (its chain lines are buttons). No card while a drag runs
 * (`data-dragging` on the area).
 */
export function HoverCardHost({
  area,
  render,
  enabled = true,
  delay = DEFAULT_POPOVER_DELAY,
  grace = HOVER_GRACE_MS,
}: HoverCardHostProps) {
  const [target, setTarget] = useState<HoverTarget | undefined>(undefined);
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const shown = useRef<HTMLElement | undefined>(undefined);
  const card = useRef<HTMLDivElement>(null);
  const anchor = useRef({ getBoundingClientRect: () => new DOMRect() });
  anchor.current.getBoundingClientRect = () => target?.rect ?? new DOMRect();

  const keep = useCallback(() => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = undefined;
  }, []);
  const hideSoon = useCallback(() => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      hideTimer.current = undefined;
      shown.current = undefined;
      setTarget(undefined);
    }, grace);
  }, [grace]);

  useEffect(() => {
    const element = area.current;
    if (!element || !enabled) return undefined;
    setThemed(element.closest<HTMLElement>('[class*="bu-theme-"]'));
    let timer: number | undefined;
    const find = (node: EventTarget | null): HTMLElement | undefined =>
      node instanceof Element ? (node.closest<HTMLElement>("[data-tip]") ?? undefined) : undefined;
    const targetOf = (found: HTMLElement): HoverTarget | undefined => {
      const key = found.dataset["key"];
      const keyed = (["capacity", "structure"] as const).find((k) => k === found.dataset["tip"]);
      if (keyed)
        return key ? { kind: keyed, id: 0, key, rect: found.getBoundingClientRect() } : undefined;
      const id = Number(found.dataset["id"]);
      const kind = (["item", "feature", "epic"] as const).find((k) => k === found.dataset["tip"]);
      const lane = found.dataset["lane"];
      return kind && Number.isFinite(id)
        ? { kind, id, rect: found.getBoundingClientRect(), ...(lane ? { lane } : {}) }
        : undefined;
    };
    const dragging = () => element.dataset["dragging"] !== undefined;
    const hide = () => {
      window.clearTimeout(timer);
      timer = undefined;
      keep();
      shown.current = undefined;
      setTarget(undefined);
    };
    const onBlur = (e: FocusEvent) => {
      if (!(e.relatedTarget instanceof Node && card.current?.contains(e.relatedTarget))) hide();
    };
    const onOver = (e: PointerEvent) => {
      if (dragging() || e.pointerType === "touch") return;
      const found = find(e.target);
      if (!found || found === find(e.relatedTarget)) return;
      if (found === shown.current) {
        keep();
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (dragging()) return;
        keep();
        shown.current = found;
        setTarget(targetOf(found));
      }, delay);
    };
    const onOut = (e: PointerEvent) => {
      const from = find(e.target);
      if (from && from !== find(e.relatedTarget)) {
        window.clearTimeout(timer);
        timer = undefined;
        hideSoon();
      }
    };
    // A press focuses what it lands on: that focus is the pointer's and must not open a card.
    let pressed = false;
    const onPress = () => {
      hide();
      pressed = true;
      window.setTimeout(() => (pressed = false), 0);
    };
    const onFocus = (e: FocusEvent) => {
      const found = find(e.target);
      const byPointer = pressed;
      pressed = false;
      if (found && !byPointer) {
        keep();
        shown.current = found;
        setTarget(targetOf(found));
      }
    };
    const watch = new MutationObserver(() => dragging() && hide());
    watch.observe(element, { attributes: true, attributeFilter: ["data-dragging"] });
    element.addEventListener("pointerover", onOver);
    element.addEventListener("pointerout", onOut);
    element.addEventListener("focusin", onFocus);
    element.addEventListener("focusout", onBlur);
    element.addEventListener("scroll", hide, { passive: true });
    element.addEventListener("pointerdown", onPress);
    return () => {
      watch.disconnect();
      window.clearTimeout(timer);
      keep();
      shown.current = undefined;
      setTarget(undefined);
      element.removeEventListener("pointerover", onOver);
      element.removeEventListener("pointerout", onOut);
      element.removeEventListener("focusin", onFocus);
      element.removeEventListener("focusout", onBlur);
      element.removeEventListener("scroll", hide);
      element.removeEventListener("pointerdown", onPress);
    };
  }, [area, enabled, delay, keep, hideSoon]);

  const drawn = enabled && target ? render(target) : undefined;
  if (!target || !drawn) return null;
  const view = document.documentElement.clientWidth || POPOVER_WIDTH;
  const width = Math.min(drawn.wide ? WIDE_WIDTH : POPOVER_WIDTH, view - 2 * VIEW_MARGIN);
  return (
    <RadixPopover.Root open>
      <RadixPopover.Anchor virtualRef={anchor} />
      <RadixPopover.Portal {...(themed ? { container: themed } : {})}>
        <RadixPopover.Content
          ref={card}
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={VIEW_MARGIN}
          avoidCollisions
          aria-label={drawn.label}
          data-hover-popover=""
          // Radix lifts its wrapper to the Content's z-index; the card's own layer (Popover's 50)
          // is on the inner PopoverCard, so without this the board's stacked parts paint over it.
          style={{ zIndex: 50 }}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={() => {
            shown.current = undefined;
            keep();
            setTarget(undefined);
          }}
          onPointerEnter={keep}
          onPointerLeave={hideSoon}
          onClick={(e) => e.stopPropagation()}
        >
          <PopoverCard width={width} scrollable>
            {drawn.content}
          </PopoverCard>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
