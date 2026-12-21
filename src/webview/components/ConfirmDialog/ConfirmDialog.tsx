import { Button } from "../Button/Button.tsx";
import { Modal } from "../Modal/Modal.tsx";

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
  return (
    <Modal
      title={title}
      description={text}
      onClose={() => onCancel?.()}
      initialFocus="[data-cancel] button"
      footer={
        <>
          <span data-cancel>
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          </span>
          <Button variant="primary" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
