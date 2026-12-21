import type { Levels, PlannerOption } from "../../plannerProtocol.ts";
import { Button } from "../Button/Button.tsx";
import { FieldGroup } from "../Field/Field.tsx";
import { SwitchField } from "../Field/ChoiceFields.tsx";
import { Select } from "../Select/Select.tsx";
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

function Pick({
  label,
  value,
  disabled,
  options,
  hint,
  onChange,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  options: readonly { value: string; label: string }[];
  hint?: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select
      label={label}
      options={options}
      value={value}
      disabled={disabled}
      compact
      size="sm"
      hint={hint}
      onValueChange={onChange}
    />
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
      <FieldGroup size="sm">
        <span className={s.head}>View options</span>
        <span className={s.title}>Levels</span>
        <Pick
          label="Cards"
          value={value.levels.cardId}
          disabled={!choosable}
          options={portfolio.map((l) => ({ value: l.id, label: l.name }))}
          onChange={(cardId) => {
            const at = portfolio.findIndex((l) => l.id === cardId);
            // Keep the group level when it is still above the new card level; else the one just above.
            const group = portfolio.findIndex((l) => l.id === value.levels.groupId);
            setLevels(
              cardId,
              group >= 0 && group < at ? value.levels.groupId : (portfolio[at - 1]?.id ?? null),
            );
          }}
        />
        <Pick
          label="Grouped in"
          value={value.levels.groupId ?? ""}
          disabled={above.length === 0}
          options={[
            { value: "", label: "None" },
            ...above.map((l) => ({ value: l.id, label: l.name })),
          ]}
          hint={
            choosable
              ? `${levels.requirement.name} sit inside the cards. Levels above the group are not drawn.`
              : "This process has one portfolio level: nothing to choose."
          }
          onChange={(groupId) => setLevels(value.levels.cardId, groupId === "" ? null : groupId)}
        />
        {SWITCHES.map((o) => (
          <SwitchField
            size="sm"
            key={o.name}
            label={o.name === "colourByEpic" ? `${o.title} ${groupName}` : o.title}
            hint={o.text}
            checked={value[o.name]}
            onCheckedChange={(on) => onChange?.({ name: o.name, value: on })}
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
            <Button variant="secondary" compact onClick={onCapacitySettings}>
              Settings…
            </Button>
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
      </FieldGroup>
    </div>
  );
}
