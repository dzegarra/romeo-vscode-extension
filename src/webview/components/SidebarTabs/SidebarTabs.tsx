import { Tabs, type TabItem } from "../Tabs/Tabs.tsx";

export interface SidebarTab {
  id: string;
  label: string;
  /** A number or a capped "9+". 0 or absent: no count (FR-003). */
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
 * The sidebar's tabs (Now, Work, PRs) on the catalogue's `Tabs` (baby-ui `tabs`, underline): one tab
 * stop, arrows wrap, Home/End, moving the focus selects, and the underline slides on the kit's 200 ms
 * measured slide.
 */
export function SidebarTabs({ tabs, selected, onSelect, idPrefix = "sidebar" }: SidebarTabsProps) {
  const current = tabs.some((t) => t.id === selected) ? selected : (tabs[0]?.id ?? "");
  const items: TabItem[] = tabs.map((t) => ({
    value: t.id,
    label: t.label,
    count: t.count,
    highlight: t.highlight,
    ariaLabel: t.accessibleLabel,
    id: tabElementId(idPrefix, t.id),
    controls: panelElementId(idPrefix, t.id),
  }));
  return <Tabs tabs={items} value={current} onValueChange={onSelect} />;
}
