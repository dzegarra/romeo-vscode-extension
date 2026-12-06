import { useId, type ReactNode } from "react";
import type { Levels, PlannerOption } from "../../plannerProtocol.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./PlannerOptions.module.css";

/** The choices of the panel (kept between openings, PLANNER-185). */
export interface PlannerOptionValues {
  /** The card level and the group level above it (null: none). */
  levels: { cardId: string; groupId: string | null };
  colourByEpic: boolean;
  hideTitlePrefixes: boolean;
  refreshOnReturn: boolean;
  /** Draw the dotted Related lines between cards (034). */
  genericLinks: boolean;
}

export interface PlannerOptionsProps {
  levels: Levels;
  value: PlannerOptionValues;
  /** The process's singular name of the group level, "group" when left out. */
  groupName?: string;
  /** Lines "<Type> has no <field>": the types that lack the date field the setting names (033). */
  dateFieldProblems?: string[];
  /** The page sends it as `setOptions` with this one option. */
  onChange?: (option: PlannerOption) => void;
  /** Opens the Capacity settings of the project (035); the row shows when this is given. */
  onCapacitySettings?: () => void;
}

const SWITCHES: {
  name: "colourByEpic" | "hideTitlePrefixes" | "refreshOnReturn" | "genericLinks";
  title: string;
  text: string;
}[] = [
  {
    name: "colourByEpic",
    title: "Colours by",
    text: "Every group gets a hue and the cards inside it share it. Off: one neutral hue.",
  },
  {
    name: "hideTitlePrefixes",
    title: "Hide title prefixes",
    text: 'Items hide prefixes such as "[Platform UI]"; hover cards keep the whole title.',
  },
  {
    name: "refreshOnReturn",
    title: "Refresh on return",
    text: "Read the plan again when you come back to this tab.",
  },
  {
    name: "genericLinks",
    title: "Generic links",
    text: "Draw the Related links between cards as dotted lines.",
  },
];

function Switch({
  title,
  text,
  on,
  onToggle,
}: {
  title: string;
  text: string;
  on: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <div className={s.opt}>
      <label className={s.text} htmlFor={id}>
        <span className={s.title}>{title}</span>
        <span className={s.desc}>{text}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={on}
        className={cx(s.switch, on && s.on)}
        onClick={onToggle}
      >
        <span className={s.thumb} />
      </button>
    </div>
  );
}

function Pick({
  label,
  value,
  disabled,
  children,
  onChange,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  children: ReactNode;
  onChange: (value: string) => void;
}) {
  return (
    <label className={s.pick}>
      <span className={s.pickLabel}>{label}</span>
      <span className={s.wrap}>
        <select
          className={s.select}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        >
          {children}
        </select>
        <Glyph name="chevron-down" size={12} className={s.chevron} />
      </span>
    </label>
  );
}

/**
 * The options of the Release planner (032 FR-006, FR-017): Levels (the card level and the group
 * level above it), colours by Epic, title prefixes and refresh on return. The parent places the
 * panel under the header button and owns the values.
 */
export function PlannerOptions({
  levels,
  value,
  groupName = "group",
  dateFieldProblems,
  onChange,
  onCapacitySettings,
}: PlannerOptionsProps) {
  const portfolio = levels.portfolio;
  const cardIndex = Math.max(
    0,
    portfolio.findIndex((l) => l.id === value.levels.cardId),
  );
  const above = portfolio.slice(0, cardIndex);
  const choosable = portfolio.length > 1;
  const setLevels = (cardId: string, groupId: string | null) =>
    onChange?.({ name: "levels", value: { cardId, groupId } });
  return (
    <div className={s.root} role="dialog" aria-label="View options">
      <span className={s.head}>View options</span>
      <div className={s.levels}>
        <span className={s.title}>Levels</span>
        <Pick
          label="Cards"
          value={value.levels.cardId}
          disabled={!choosable}
          onChange={(cardId) => {
            const at = portfolio.findIndex((l) => l.id === cardId);
            // Keep the group level when it is still above the new card level; else the one just above.
            const group = portfolio.findIndex((l) => l.id === value.levels.groupId);
            setLevels(
              cardId,
              group >= 0 && group < at ? value.levels.groupId : (portfolio[at - 1]?.id ?? null),
            );
          }}
        >
          {portfolio.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </Pick>
        <Pick
          label="Grouped in"
          value={value.levels.groupId ?? ""}
          disabled={above.length === 0}
          onChange={(groupId) => setLevels(value.levels.cardId, groupId === "" ? null : groupId)}
        >
          <option value="">None</option>
          {above.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </Pick>
        <span className={s.desc}>
          {choosable
            ? `${levels.requirement.name} sit inside the cards. Levels above the group are not drawn.`
            : "This process has one portfolio level: nothing to choose."}
        </span>
      </div>
      {SWITCHES.map((o) => (
        <Switch
          key={o.name}
          title={o.name === "colourByEpic" ? `${o.title} ${groupName}` : o.title}
          text={o.text}
          on={value[o.name]}
          onToggle={() => onChange?.({ name: o.name, value: !value[o.name] })}
        />
      ))}
      {onCapacitySettings && (
        <div className={s.opt}>
          <span className={s.text}>
            <span className={s.title}>Capacity</span>
            <span className={s.desc}>
              How this project counts capacity in the Capacity planner.
            </span>
          </span>
          <button type="button" className={s.action} onClick={onCapacitySettings}>
            Settings…
          </button>
        </div>
      )}
      {dateFieldProblems && dateFieldProblems.length > 0 && (
        <ul className={s.problems} aria-label="Date field problems">
          {dateFieldProblems.map((line) => (
            <li key={line} className={s.problem}>
              {line}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
