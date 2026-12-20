import { useEffect, useId, useRef, useState } from "react";
import { cx } from "../cx.ts";
import { CheckboxField } from "../Field/ChoiceFields.tsx";
import { Button } from "../Button/Button.tsx";
import s from "./MoveDialog.module.css";

/** One write or warning of the move; `tone` colours it (error: a conflict, warn: a side effect to look at). */
export interface MoveDialogLine {
  label: string;
  text: string;
  tone: "plain" | "warn" | "error" | "ok";
}

export interface MoveDialogProps {
  title: string;
  /** What the host planned: every write, listed. */
  lines: readonly MoveDialogLine[];
  /** "Don't ask for moves with no side effects" as it is now. */
  dontAsk: boolean;
  /** "Move": the checkbox as it was left. */
  onConfirm?: (dontAsk: boolean) => void;
  onCancel?: () => void;
}

/** The dialog of a move: every write listed, the warnings and "Don't ask for moves with no side effects". */
export function MoveDialog({ title, lines, dontAsk, onConfirm, onCancel }: MoveDialogProps) {
  const [ask, setAsk] = useState(dontAsk);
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
          {title}
        </h2>
        <div className={s.lines}>
          {lines.map((line, index) => (
            <div key={`${line.label}|${line.text}|${index}`} className={cx(s.line, s[line.tone])}>
              <span className={s.label}>{line.label}</span>
              <span>{line.text}</span>
            </div>
          ))}
        </div>
        <div className={s.actions}>
          <CheckboxField
            label="Don't ask for moves with no side effects"
            checked={ask}
            onCheckedChange={setAsk}
          />
          <span className={s.spacer} />
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <span data-confirm>
            <Button variant="primary" onClick={() => onConfirm?.(ask)}>
              Move
            </Button>
          </span>
        </div>
      </div>
    </div>
  );
}
