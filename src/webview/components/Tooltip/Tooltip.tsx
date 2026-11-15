import type { ReactNode } from "react";
import s from "./Tooltip.module.css";

export interface TooltipProps {
  children?: ReactNode;
}

/** The tooltip bubble. The webview wraps it in a Radix tooltip that opens on hover and focus. */
export function Tooltip({ children }: TooltipProps) {
  return (
    <span className={s.root} role="tooltip">
      {children}
    </span>
  );
}
