import { useEffect, useId, useRef } from "react";
import type { SyncRow } from "../../plannerProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { SyncList } from "../SyncBar/SyncBar.tsx";
import s from "./SyncDialog.module.css";

export interface SyncDialogProps {
  items: readonly SyncRow[];
  /** The list changed since the person looked: the host planned again and this is the new list. */
  changed?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}

/** The confirmation of Sync dates: every item and old to new, with the count; nothing is written before it. */
export function SyncDialog({ items, changed, onConfirm, onCancel }: SyncDialogProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[data-confirm] button")?.focus();
  }, []);
  return (
    <div className={s.overlay} onClick={onCancel}>
      <div
        ref={ref}
        className={s.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel?.();
        }}
      >
        <h2 id={titleId} className={s.title}>
          Sync the dates of {items.length} {items.length === 1 ? "item" : "items"}?
        </h2>
        {changed && (
          <span className={s.changed} role="status">
            The list changed since you looked. Check it again.
          </span>
        )}
        <span className={s.note}>
          Start and Target become the first and last sprint of their PBIs, in every team. One group
          in Changes, one item at a time; Cancel stops it after the current one.
        </span>
        <div className={s.scroll}>
          <SyncList items={items} />
        </div>
        <div className={s.actions}>
          <b>
            Writes {items.length} {items.length === 1 ? "item" : "items"}
          </b>
          <span className={s.spacer} />
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <span data-confirm>
            <Button variant="primary" onClick={onConfirm}>
              Sync dates
            </Button>
          </span>
        </div>
      </div>
    </div>
  );
}
