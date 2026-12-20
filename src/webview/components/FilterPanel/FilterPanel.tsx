import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react-sync";
import { useId, type ReactNode } from "react";
import { FOLD } from "../../motion.tsx";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { FilterChip, type FilterChipMarker } from "../FilterChip/FilterChip.tsx";
import { Fold } from "../Fold/Fold.tsx";
import { Glyph, type GlyphName } from "../icons.tsx";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
import { groupSummary, nextChoice, shownGroup, type OpenGroupChoice } from "./openGroup.ts";
import s from "./FilterPanel.module.css";

export type FilterGroupId = "type" | "state" | "prStatus" | "priority" | "waiting" | "duplicates";

export interface FilterValue {
  value: string;
  label: string;
  hidden: boolean;
  /** A process colour `#rrggbb`, or a colour token such as `var(--danger)`. */
  color?: string;
  /** The cards that have the value. */
  count?: number;
  /** A type's process icon id: the chip carries the type tile. */
  icon?: string;
  /** A pull request status: the glyph of its chip on the card. */
  glyph?: GlyphName;
  /** The marker is an empty outline: "No PR", "None" priority. */
  hollow?: boolean;
  /** A state the process no longer lists: drawn after a "Not in the process" line. */
  notInProcess?: boolean;
}

export type { OpenGroupChoice } from "./openGroup.ts";

export interface FilterGroup {
  id: FilterGroupId;
  values: FilterValue[];
}

const TITLES: Record<FilterGroupId, string> = {
  type: "Type",
  state: "State",
  prStatus: "PR",
  priority: "Priority",
  waiting: "Waiting",
  duplicates: "Duplicates",
};

function markerOf(id: FilterGroupId, v: FilterValue): FilterChipMarker {
  const hollow = v.hollow ? { hollow: true } : {};
  switch (id) {
    case "type":
      return v.icon
        ? {
            node: (
              <TypeMarker type={{ name: v.label, color: v.color ?? "", icon: v.icon }} size="sm" />
            ),
          }
        : { kind: "swatch" };
    case "prStatus":
      return v.glyph ? { glyph: v.glyph } : { kind: "dot", ...hollow };
    case "priority":
      return { kind: "swatch", ...hollow };
    case "duplicates":
      return { glyph: v.glyph ?? "copy" };
    default:
      return { kind: "dot", ...hollow };
  }
}

export interface FilterPanelProps {
  open: boolean;
  /** Only the values some card has (FR-020). An empty group is not drawn. */
  groups: FilterGroup[];
  /** Hidden values that some card has: the funnel's badge (FR-009). */
  hiddenInUse: number;
  /** The group the user opened (`none`: they closed it); without it Type is open. Kept by the page. */
  openGroup?: OpenGroupChoice;
  onOpenGroup?: (choice: OpenGroupChoice) => void;
  onToggleOpen?: () => void;
  onToggleValue?: (group: FilterGroupId, value: string) => void;
  /** Clears every filter and the search. */
  onShowAll?: () => void;
  /** Puts back the default filters (nothing hidden); the search stays. */
  onReset?: () => void;
}

/** The chips of one group. Not a Tab stop (inert) while its fold is closing. */
function ChipsRegion({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const present = useIsPresent();
  return (
    <div id={id} className={s.chips} role="group" aria-label={label} inert={!present}>
      {children}
    </div>
  );
}

/** The funnel button of the Work tab and, when open, its filters (010 story 4). */
export function FilterPanel(p: FilterPanelProps) {
  const panel = useId();
  const reduce = useReducedMotion() ?? false;
  const groups = p.groups.filter((g) => g.values.length > 0);
  const shown = shownGroup(
    p.openGroup,
    groups.map((g) => g.id),
  );
  const badge = p.hiddenInUse > 0 ? p.hiddenInUse : undefined;
  const content = (
    <div className={s.inner}>
      <ul className={s.groups}>
        {groups.map((g) => {
          const chip = (v: FilterValue) => (
            <FilterChip
              key={v.value}
              label={v.label}
              hidden={v.hidden}
              marker={markerOf(g.id, v)}
              {...(v.color ? { color: v.color } : {})}
              {...(v.count === undefined ? {} : { count: v.count })}
              onToggle={() => p.onToggleValue?.(g.id, v.value)}
            />
          );
          const listed = g.values.filter((v) => !v.notInProcess);
          const gone = g.values.filter((v) => v.notInProcess);
          const isOpen = g.id === shown;
          const summary = groupSummary(g.values);
          const regionId = `${panel}-${g.id}`;
          return (
            <li key={g.id}>
              <Button
                variant="raw"
                block
                folds={isOpen ? "open" : "closed"}
                controls={regionId}
                onClick={() => p.onOpenGroup?.(nextChoice(g.id, shown))}
              >
                <span className={cx(s.line, isOpen && s.lineOpen)} data-line="">
                  <span className={s.chevron} aria-hidden="true">
                    <Glyph name="chevron-down" size={14} />
                  </span>
                  <span className={s.name}>{TITLES[g.id]}</span>
                  <span className={cx(s.count, summary.bold && s.countHidden)}>{summary.text}</span>
                </span>
              </Button>
              <Fold open={isOpen} instantWhenReduced together>
                <ChipsRegion id={regionId} label={TITLES[g.id]}>
                  {listed.map(chip)}
                  {gone.length > 0 ? <div className={s.sub}>Not in the process</div> : null}
                  {gone.map(chip)}
                </ChipsRegion>
              </Fold>
            </li>
          );
        })}
      </ul>
      <div className={s.footer}>
        <span className={s.summary}>
          {badge === undefined
            ? "Nothing hidden"
            : `${badge} ${badge === 1 ? "value" : "values"} hidden`}
        </span>
        <Button variant="ghost" onClick={p.onReset}>
          Reset to default
        </Button>
        <Button variant="secondary" onClick={p.onShowAll}>
          Show all
        </Button>
      </div>
    </div>
  );
  return (
    <div className={s.root}>
      <span className={s.funnel}>
        <Button
          variant="icon"
          icon="filter"
          compact
          expanded={p.open}
          controls={panel}
          label={
            badge === undefined
              ? "Filters"
              : `Filters, ${badge} ${badge === 1 ? "value" : "values"} hidden`
          }
          onClick={p.onToggleOpen}
        />
        {badge === undefined ? null : (
          <span className={s.badge} aria-hidden="true">
            <Badge tone="count" size="sm" solid>
              {badge}
            </Badge>
          </span>
        )}
      </span>
      {reduce ? (
        // Reduced motion: the panel opens and closes at once, no fade and no fold.
        p.open ? (
          <div id={panel} role="group" aria-label="Filters" className={s.panel}>
            {content}
          </div>
        ) : null
      ) : (
        <AnimatePresence presenceAffectsLayout={false} initial={false}>
          {p.open ? (
            <motion.div
              key="panel"
              id={panel}
              role="group"
              aria-label="Filters"
              className={s.panel}
              {...FOLD}
            >
              {content}
            </motion.div>
          ) : null}
        </AnimatePresence>
      )}
    </div>
  );
}
