import { Button } from "../Button/Button.tsx";

export interface EditLockButtonProps {
  locked: boolean;
  /** Minutes before it locks itself, while editing. */
  minutesLeft?: number;
  onLock?: (locked: boolean) => void;
}

/** The edit lock of the planners: "Edit plan" while locked, the one filled amber button "Editing · locks in N min" while not. */
export function EditLockButton({ locked, minutesLeft, onLock }: EditLockButtonProps) {
  return (
    <Button
      variant="secondary"
      compact
      icon={locked ? "lock" : "unlock"}
      pressed={!locked}
      title={
        locked
          ? "Locked: nothing can be moved by mistake. Click to edit the plan"
          : "Moves write to Azure DevOps. Click to lock now; it locks itself when idle and when the tab closes"
      }
      onClick={() => onLock?.(!locked)}
    >
      {locked ? "Edit plan" : `Editing · locks in ${String(minutesLeft ?? 0)} min`}
    </Button>
  );
}
