import type { ReactNode } from "react";
import s from "./SidebarView.module.css";

export interface SidebarViewProps {
  /** A Banner (optional), then the SprintTree or a ViewState. */
  children?: ReactNode;
}

/** The page of a sidebar webview: background, type and padding. */
export function SidebarView({ children }: SidebarViewProps) {
  return (
    <div className={s.root} data-panel="">
      {children}
    </div>
  );
}
