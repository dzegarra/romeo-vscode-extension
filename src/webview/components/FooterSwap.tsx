// The footers' line slot (059/FR-004, FR-017): not exported from index.ts.
import type { ReactNode } from "react";
import s from "./FooterSwap.module.css";

/**
 * A footer's usual content and its edit line in one grid cell, crossfaded: the cell is always as
 * large as the larger one, so the footer never changes size. The hidden one is inert.
 */
export function FooterSwap({
  showLine,
  line,
  children,
}: {
  showLine: boolean;
  line: ReactNode;
  children: ReactNode;
}) {
  return (
    <span className={s.root}>
      <span className={s.layer} data-shown={!showLine} inert={showLine}>
        {children}
      </span>
      <span className={s.layer} data-shown={showLine} inert={!showLine}>
        {line}
      </span>
    </span>
  );
}
