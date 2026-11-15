import type { ReactNode } from "react";
import s from "./SprintTree.module.css";

export interface SprintTreeProps {
  label?: string;
  /** SprintGroups (level 1). */
  children?: ReactNode;
}

/** The list of the sidebar: one ARIA tree with a single tab stop (004/FR-014). */
export function SprintTree({ label = "My sprint work", children }: SprintTreeProps) {
  return (
    <ul className={s.root} role="tree" aria-label={label}>
      {children}
    </ul>
  );
}
