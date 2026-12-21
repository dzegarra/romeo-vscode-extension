import { useEffect, useRef, useState } from "react";
import type { StateBarModel, StateOption } from "../../detailsProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { Hint } from "../Hint/Hint.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import { Alert } from "../ui/alert/alert.tsx";
import type { Category, StateInfo } from "../types.ts";
import s from "./StateBar.module.css";

/** A strip under the row (baby-ui `alert`): one line, icon, message, buttons. */
const STRIP =
  "flex items-center gap-2 px-3 py-2 text-xs text-foreground has-[>svg]:gap-x-2 [&>svg]:translate-y-0";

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
        ref={rail}
      >
        {states.map((o) => {
          const isWriting = writing === o.name;
          return (
            <Hint
              key={o.name}
              align="center"
              text={o.tooltip}
              {...(hovered === o.name ? { open: true } : {})}
            >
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
                  {isWriting ? <Spinner /> : <StateMarker state={toInfo(o)} ringOnly size="sm" />}
                  {o.name}
                </span>
              </Button>
            </Hint>
          );
        })}
      </div>
      {asking !== undefined && !busy ? (
        <Alert
          role="alertdialog"
          aria-label="Confirm the move"
          ref={strip}
          variant="info"
          className={cx(STRIP, "bg-raised")}
        >
          <span className="min-w-0 flex-1">
            Move {ref} to <b className="font-semibold">{asking}</b>?
          </span>
          <Button
            variant="primary"
            compact
            onClick={() => {
              const to = pending ?? asking;
              setPending(undefined);
              onMove?.(to);
            }}
          >
            Move
          </Button>
          <Button variant="secondary" compact onClick={close}>
            Cancel
          </Button>
        </Alert>
      ) : null}
      {conflict ? (
        <Alert role="alert" variant="warning" className={cx(STRIP, "[&>svg]:text-warning")}>
          <Glyph name="refresh" size={16} />
          <span className="min-w-0 flex-1">
            {ref === "this item" ? "This item" : ref} changed in Azure DevOps since you opened it.
            Nothing was moved.
          </span>
          <Button variant="secondary" compact onClick={onReload}>
            Reload
          </Button>
        </Alert>
      ) : null}
      {showRefused ? (
        <Alert role="alert" variant="destructive" className={cx(STRIP, "[&>svg]:text-destructive")}>
          <Glyph name="alert" size={16} />
          <span className="min-w-0 flex-1">
            Azure DevOps refused the move
            {refusedTo === undefined ? "" : ` to ${refusedTo}`}: “{refused}”
          </span>
          <span className="-mr-1 shrink-0">
            <Button
              variant="icon"
              compact
              icon="x"
              label="Dismiss"
              onClick={() => setDismissed(refused)}
            />
          </span>
        </Alert>
      ) : null}
    </div>
  );
}
