import { Tabs as KitTabs, TabsList, TabsTrigger } from "../ui/tabs/tabs.tsx";
import { Badge } from "../Badge/Badge.tsx";

export interface TabItem {
  value: string;
  label: string;
  /** A number or a capped "9+". 0, "" or absent: no count. */
  count?: number | string;
  /** Something needs the user: the count is solid accent. */
  highlight?: boolean;
  /** The accessible name when it differs from the label. */
  ariaLabel?: string;
  disabled?: boolean;
  /** The element id of the tab and of the panel it controls. */
  id?: string;
  controls?: string;
}

export interface TabsProps {
  tabs: readonly TabItem[];
  value: string;
  onValueChange?: (value: string) => void;
  /** The tab list's accessible name. */
  label?: string;
}

// 32 px tabs plus the 1 px rule, as before.
const LIST = "h-[calc(var(--spacing)*8+1px)] w-full gap-0.5"; // style-ok: the rule's 1 px

/** Underline tabs over baby-ui `tabs`: the list is 32 px, the tabs share the width, the underline slides. */
export function Tabs({ tabs, value, onValueChange, label }: TabsProps) {
  return (
    <KitTabs variant="underline" size="sm" value={value} onValueChange={onValueChange}>
      <TabsList aria-label={label} className={LIST}>
        {tabs.map((t) => {
          const count =
            t.count === 0 || t.count === undefined || t.count === "" ? undefined : t.count;
          return (
            <TabsTrigger
              key={t.value}
              value={t.value}
              id={t.id}
              aria-controls={t.controls}
              aria-label={t.ariaLabel}
              disabled={t.disabled}
              className="min-w-0 flex-1 rounded-t-sm rounded-b-none font-display data-[disabled]:opacity-50"
            >
              <span className="min-w-0 truncate">{t.label}</span>
              {count === undefined ? null : (
                <Badge tone="count" size="sm" solid={t.highlight} aria-hidden="true">
                  {count}
                </Badge>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>
    </KitTabs>
  );
}
