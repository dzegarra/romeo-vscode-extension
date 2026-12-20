import * as RadixTooltip from "@radix-ui/react-tooltip";
import { useEffect, useRef, useState } from "react";
import type { StateBarModel, StateOption } from "../../detailsProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { Tooltip } from "../Tooltip/Tooltip.tsx";
import type { Category, StateInfo } from "../types.ts";
import s from "./StateBar.module.css";

const TOOLTIP_DELAY_MS = 250;
const CATEGORIES: readonly string[] = [
  "Proposed",
  "InProgress",
  "Resolved",
  "Completed",
  "Removed",
];

/** A category the ring does not know, or a state with no colour, is drawn as unknown. */
export function toInfo(o: StateOption): StateInfo {
  const known = CATEGORIES.includes(o.category) && o.color !== undefined;
  const category: Category = known ? (o.category as Category) : "Unknown";
  return o.color === undefined || !known
    ? { name: o.name, category }
    : { name: o.name, category, color: o.color };
}

/** The arc spinner of the board (stroke 2, round caps); the stroke is `--spin-stroke`, the accent by default. Shared with ActionBar. */
export function Spinner() {
  return (
    <svg
      className={s.spin}
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path d="M8 2a6 6 0 1 1-6 6" />
    </svg>
  );
}

export interface StateBarProps extends Pick<
  StateBarModel,
  "states" | "writing" | "refused" | "refusedTo" | "conflict"
> {
  /** The item's id, for "Move #<id> to <state>?". */
  id?: number;
  /** A click on a state other than the current one (after the confirmation, if it asks for one). */
  onMove?: (state: string) => void;
  /** The conflict's Reload. */
  onReload?: () => void;
  /** Draws this state as hovered, with its tooltip open (stories, canvas). */
  hovered?: string;
  /** Draws the confirmation of a move to this state (stories, canvas). */
  confirming?: string;
}

export function StateBar({
  states,
  id,
  writing,
  refused,
  refusedTo,
  conflict,
  onMove,
  onReload,
  hovered,
  confirming,
}: StateBarProps) {
  // The bubble is portalled; its tokens come from the nearest themed ancestor.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  const [pending, setPending] = useState<string | undefined>(undefined);
  const [dismissed, setDismissed] = useState<string | undefined>(undefined);
  const rail = useRef<HTMLDivElement | null>(null);
  const strip = useRef<HTMLDivElement | null>(null);
  const asking = confirming ?? pending;
  const busy = writing !== undefined;

  // The confirmation takes the focus (Confirm first); closing it gives it back to its segment.
  useEffect(() => {
    if (asking !== undefined && pending !== undefined) {
      strip.current?.querySelector<HTMLElement>("button")?.focus();
    }
  }, [asking, pending]);
  // A new refusal shows again after the last was dismissed.
  useEffect(() => setDismissed(undefined), [refused]);
  // Nothing is asked while a write is in flight.
  useEffect(() => {
    if (busy) setPending(undefined);
  }, [busy]);

  const close = () => {
    const was = pending;
    setPending(undefined);
    if (was !== undefined) {
      const seg = [
        ...(rail.current?.querySelectorAll<HTMLElement>("button[data-state]") ?? []),
      ].find((b) => b.dataset["state"] === was);
      seg?.focus();
    }
  };
  const click = (o: StateOption) => {
    if (o.confirm) setPending(o.name);
    else onMove?.(o.name);
  };
  const showRefused = !conflict && refused !== undefined && refused !== dismissed;
  const ref = id === undefined ? "this item" : `#${id}`;

  return (
    <RadixTooltip.Provider delayDuration={TOOLTIP_DELAY_MS} disableHoverableContent>
      <div
        className={s.root}
        onKeyDown={(e) => {
          if (e.key === "Escape" && pending !== undefined) {
            e.stopPropagation();
            close();
          }
        }}
      >
        <div
          className={s.rail}
          role="group"
          aria-label="State"
          aria-busy={busy || undefined}
          ref={(el) => {
            rail.current = el;
            setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null);
          }}
        >
          {states.map((o) => {
            const isWriting = writing === o.name;
            return (
              <RadixTooltip.Root key={o.name} {...(hovered === o.name ? { open: true } : {})}>
                <RadixTooltip.Trigger asChild>
                  <Button
                    variant="raw"
                    data-state={o.name}
                    aria-current={o.current ? "true" : undefined}
                    aria-busy={isWriting || undefined}
                    disabled={busy && !isWriting}
                    onClick={o.current || isWriting ? undefined : () => click(o)}
                  >
                    <span
                      className={cx(
                        s.seg,
                        (isWriting || (o.current && !writing)) && s.cur,
                        (hovered === o.name || asking === o.name) && s.hov,
                        asking === o.name && s.pend,
                        busy && !isWriting && !o.current && s.dim,
                      )}
                    >
                      {isWriting ? (
                        <Spinner />
                      ) : (
                        <StateMarker state={toInfo(o)} ringOnly size="sm" />
                      )}
                      {o.name}
                    </span>
                  </Button>
                </RadixTooltip.Trigger>
                <RadixTooltip.Portal {...(themed ? { container: themed } : {})}>
                  <RadixTooltip.Content
                    side="bottom"
                    align="center"
                    sideOffset={4}
                    collisionPadding={8}
                  >
                    <Tooltip>{o.tooltip}</Tooltip>
                  </RadixTooltip.Content>
                </RadixTooltip.Portal>
              </RadixTooltip.Root>
            );
          })}
        </div>
        {asking !== undefined && !busy ? (
          <div
            className={cx(s.strip, s.plain)}
            role="alertdialog"
            aria-label="Confirm the move"
            ref={strip}
          >
            <span className={s.msg}>
              Move {ref} to <b>{asking}</b>?
            </span>
            <Button
              variant="primary"
              onClick={() => {
                const to = pending ?? asking;
                setPending(undefined);
                onMove?.(to);
              }}
            >
              Move
            </Button>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
          </div>
        ) : null}
        {conflict ? (
          <div className={cx(s.strip, s.warn)} role="alert">
            <span className={cx(s.glyph, s.warnGlyph)}>
              <Glyph name="refresh" size={14} />
            </span>
            <span className={s.msg}>
              {ref === "this item" ? "This item" : ref} changed in Azure DevOps since you opened it.
              Nothing was moved.
            </span>
            <Button variant="secondary" onClick={onReload}>
              Reload
            </Button>
          </div>
        ) : null}
        {showRefused ? (
          <div className={cx(s.strip, s.plain)} role="alert">
            <span className={cx(s.glyph, s.errGlyph)}>
              <Glyph name="alert" size={14} />
            </span>
            <span className={s.msg}>
              Azure DevOps refused the move
              {refusedTo === undefined ? "" : ` to ${refusedTo}`}: “{refused}”
            </span>
            <span className={s.dismiss}>
              <Button
                variant="icon"
                compact
                icon="x"
                label="Dismiss"
                onClick={() => setDismissed(refused)}
              />
            </span>
          </div>
        ) : null}
      </div>
    </RadixTooltip.Provider>
  );
}
