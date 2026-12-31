import { useId, useRef, useState } from "react";
import type { FindBadge } from "../../../core/find/query.ts";
import { FIND_BADGES } from "../../../core/planner/find.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { CheckboxField } from "../Field/ChoiceFields.tsx";
import { Glyph } from "../icons.tsx";
import { PLAN_BADGE_INFO, PlanBadge } from "../PlanBadge/PlanBadge.tsx";
import { PopoverPanel } from "../PopoverPanel/PopoverPanel.tsx";
import s from "./BadgeFilter.module.css";

export interface BadgeFilterProps {
  /** What the list offers, with how many items each lights (`badgeCounts`): a ticked row stays at 0. */
  rows: readonly { badge: FindBadge; count: number }[];
  ticked: readonly FindBadge[];
  /** Ticks or unticks one (`Find.toggleBadge`); Clear calls it for each ticked badge. */
  onToggle: (badge: FindBadge) => void;
  /** Until the first plan is on the board. */
  disabled?: boolean;
  defaultOpen?: boolean;
}

/** What a row says after its badge: a few words, to fit the list. */
const SHORT: Record<FindBadge, string> = {
  late: PLAN_BADGE_INFO.late.short,
  sprint: PLAN_BADGE_INFO.sprint.short,
  same: "predecessor, same sprint",
  noSprint: "not planned yet",
};

const name = (badge: FindBadge): string => (badge === "noSprint" ? "No sprint" : badge);

function Mark({ badge }: { badge: FindBadge }) {
  return badge === "noSprint" ? (
    <span className={s.noSprint}>No sprint</span>
  ) : (
    <PlanBadge kind={badge} tip={false} />
  );
}

/** The Badges button of a board's header and its list (042/FR-008), on PopoverPanel. */
export function BadgeFilter({ rows, ticked, onToggle, disabled, defaultOpen }: BadgeFilterProps) {
  const [open, setOpen] = useState(defaultOpen === true);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const on = FIND_BADGES.filter((badge) => ticked.includes(badge));
  const [worst, ...others] = on;
  const shown = open && !disabled;
  return (
    <span className={s.root}>
      <Button
        ref={button}
        variant="secondary"
        compact
        // On while the list is open or something is ticked; `aria-expanded` says the list alone.
        expanded={shown || on.length > 0}
        aria-expanded={shown}
        haspopup="dialog"
        {...(shown ? { controls: id } : {})}
        {...(disabled ? { disabled } : {})}
        ariaLabel={worst ? `Badges: ${on.map(name).join(", ")}` : "Badges"}
        onClick={() => setOpen(!open)}
      >
        <Glyph name="filter" size={12} />
        {worst ? <Mark badge={worst} /> : "Badges"}
        {others.length > 0 && <span className={s.more}>+{others.length}</span>}
        <Glyph name="chevron-down" size={12} className={s.caret} />
      </Button>
      <PopoverPanel
        id={id}
        open={shown}
        onOpenChange={setOpen}
        anchor={button}
        label="Filter by badges"
        // The first row, not Clear.
        initialFocus={(panel) => panel?.querySelector<HTMLElement>('[role="checkbox"]')}
        className={s.panel}
        footer={
          rows.length > 0 && (
            <div className={s.footer}>
              <Button
                variant="link"
                compact
                disabled={on.length === 0}
                onClick={() => on.forEach(onToggle)}
              >
                Clear
              </Button>
            </div>
          )
        }
      >
        {rows.length === 0 && <p className={s.empty}>No badges on this board</p>}
        {rows.map(({ badge, count }) => (
          <CheckboxField
            key={badge}
            className={s.row}
            checked={ticked.includes(badge)}
            onCheckedChange={() => onToggle(badge)}
            label={
              <>
                <span className={s.mark}>
                  <Mark badge={badge} />
                </span>
                <span className={s.words}>{SHORT[badge]}</span>
                <span className={cx(s.count, count === 0 && s.zero)}>{count}</span>
              </>
            }
          />
        ))}
      </PopoverPanel>
    </span>
  );
}
