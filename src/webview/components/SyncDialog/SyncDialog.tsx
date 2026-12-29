import type { SyncRow } from "../../plannerProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { Modal } from "../Modal/Modal.tsx";
import { SyncList } from "../SyncDates/SyncList.tsx";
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
  return (
    <Modal
      title={`Sync the dates of ${items.length} ${items.length === 1 ? "item" : "items"}?`}
      onClose={() => onCancel?.()}
      initialFocus="[data-confirm] button"
      footer={
        <>
          <b className={s.writes}>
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
        </>
      }
    >
      <div className={s.content}>
        {changed && (
          <span className={s.changed} role="status">
            The list changed since you looked. Check it again.
          </span>
        )}
        <span className={s.note}>
          Start and Target become the first and last sprint of their PBIs, in every team. One group
          in Changes, one item at a time; Cancel stops it after the current one.
        </span>
        <SyncList items={items} />
      </div>
    </Modal>
  );
}
