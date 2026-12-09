import { motion } from "motion/react-sync";
import { useId, useRef, type KeyboardEvent } from "react";
import { SPRING } from "../../motion.tsx";
import { cx } from "../cx.ts";
import s from "./SidebarTabs.module.css";

export interface SidebarTab {
  id: string;
  label: string;
  /** A number, or a composed count ("2 · 1" for reviews · mine). 0 or absent: no count (FR-003). */
  count?: number | string;
  /** Something needs the user: the count is drawn in the accent. */
  highlight: boolean;
  /** The tab's accessible name in words ("Now, 3 need you"), FR-014. */
  accessibleLabel: string;
}

export interface SidebarTabsProps {
  tabs: SidebarTab[];
  selected: string;
  onSelect?: (id: string) => void;
  /** Prefix of the ids that tie each tab to its panel (`<idPrefix>-tab-<id>`, `<idPrefix>-panel-<id>`). */
  idPrefix?: string;
}

export const tabElementId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
export const panelElementId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

/**
 * WAI-ARIA tabs (research R6): one tab stop (roving tabindex), ←/→ wrap, Home/End, and automatic
 * activation: moving the focus selects the tab.
 */
export function SidebarTabs({ tabs, selected, onSelect, idPrefix = "sidebar" }: SidebarTabsProps) {
  const layoutId = `${useId()}-tab-indicator`;
  const list = useRef<HTMLDivElement>(null);
  const current = tabs.some((t) => t.id === selected) ? selected : tabs[0]?.id;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((t) => t.id === current);
    let next: number;
    switch (e.key) {
      case "ArrowRight":
        next = (index + 1) % tabs.length;
        break;
      case "ArrowLeft":
        next = (index - 1 + tabs.length) % tabs.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = tabs.length - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    onSelect?.(tab.id);
    list.current
      ?.querySelector<HTMLElement>(`#${CSS.escape(tabElementId(idPrefix, tab.id))}`)
      ?.focus();
  };

  return (
    <div
      ref={list}
      className={s.root}
      role="tablist"
      aria-orientation="horizontal"
      onKeyDown={onKeyDown}
    >
      {tabs.map((t) => {
        const on = t.id === current;
        const count =
          t.count === 0 || t.count === undefined || t.count === "" ? undefined : t.count;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={tabElementId(idPrefix, t.id)}
            aria-controls={panelElementId(idPrefix, t.id)}
            aria-selected={on}
            aria-label={t.accessibleLabel}
            tabIndex={on ? 0 : -1}
            className={cx(s.tab, on && s.selected)}
            onClick={() => onSelect?.(t.id)}
          >
            <span className={s.label}>{t.label}</span>
            {count === undefined ? null : (
              <span className={cx(s.count, t.highlight && s.highlight)} aria-hidden="true">
                {count}
              </span>
            )}
            {on ? (
              <motion.span
                layoutId={layoutId}
                className={s.indicator}
                data-tab-indicator=""
                transition={SPRING}
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
