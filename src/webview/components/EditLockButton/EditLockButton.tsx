import { useEffect, useRef, useState } from "react";
import { Button } from "../Button/Button.tsx";
import { cn } from "../../lib/cn.ts";
import { Glyph } from "../icons.tsx";
import styles from "./EditLockButton.module.css";

export interface EditLockButtonProps {
  locked: boolean;
  onLock?: (locked: boolean) => void;
}

/**
 * The edit lock of the planners: "Edit plan" while locked, the amber "Done" while editing. One
 * button, so focus stays; both faces share one cell, so the width is the longer one's (059 FR-003).
 */
export function EditLockButton({ locked, onLock }: EditLockButtonProps) {
  // Said only when the mode changes, not on mount.
  const [announced, setAnnounced] = useState("");
  const last = useRef(locked);
  useEffect(() => {
    if (last.current === locked) return;
    last.current = locked;
    setAnnounced(
      locked ? "The plan is locked" : "Editing the plan: changes are saved to Azure DevOps",
    );
  }, [locked]);
  return (
    <span className={styles.slot} data-mode={locked ? "locked" : "editing"}>
      <Button
        variant={locked ? "secondary" : "warning"}
        compact
        block
        testId="edit-lock"
        title={
          locked
            ? "Locked: nothing can be moved by mistake. Click to edit the plan"
            : "Moves write to Azure DevOps. Click to lock now; it locks itself when idle and when the tab closes"
        }
        onClick={() => onLock?.(!locked)}
      >
        <span className={styles.faces}>
          <span className={cn(styles.face, styles.locked)} aria-hidden={!locked}>
            <Glyph name="lock" size={12} />
            Edit plan
          </span>
          <span className={cn(styles.face, styles.editing)} aria-hidden={locked}>
            <Glyph name="check" size={12} />
            Done
          </span>
        </span>
      </Button>
      <span className="sr-only" role="status">
        {announced}
      </span>
    </span>
  );
}
