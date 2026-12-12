import { useEffect, useId, useRef } from "react";
import { Button } from "../Button/Button.tsx";
import s from "./ConfirmDialog.module.css";

export interface ConfirmDialogProps {
  title: string;
  /** What the action does, one or two sentences. */
  text: string;
  /** The action's label, e.g. "Discard edits". */
  confirmLabel: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

/** A yes/no question before an action that cannot be undone. Cancel has the focus: the safe choice is the default. */
export function ConfirmDialog({
  title,
  text,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const textId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[data-cancel] button")?.focus();
  }, []);
  return (
    <div className={s.overlay} onClick={onCancel}>
      <div
        ref={ref}
        className={s.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel?.();
        }}
      >
        <h2 id={titleId} className={s.title}>
          {title}
        </h2>
        <p id={textId} className={s.text}>
          {text}
        </p>
        <div className={s.actions}>
          <span data-cancel>
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          </span>
          <Button variant="primary" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
