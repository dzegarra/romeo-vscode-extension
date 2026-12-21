import { FieldGroup } from "../Field/Field.tsx";
import { SwitchField } from "../Field/ChoiceFields.tsx";
import s from "./TimelineOptions.module.css";

export interface ViewOptions {
  /** `romeo-azdo.timeline.showReviews` (022): unset reads as on. */
  showReviews?: boolean;
  groupCompleted: boolean;
  eventsAlwaysVisible: boolean;
  showWeekends: boolean;
}

export type ViewOptionName = keyof ViewOptions;

export interface TimelineOptionsProps {
  value: ViewOptions;
  onChange?: (name: ViewOptionName, value: boolean) => void;
}

const OPTIONS: { name: ViewOptionName; title: string; text: string }[] = [
  {
    name: "showReviews",
    title: "Display your PRs to review",
    text: "The PRs of others you already voted on, under the ones waiting for your review.",
  },
  {
    name: "groupCompleted",
    title: "Group completed work items",
    text: "In their own section. Off: each stays in its place.",
  },
  {
    name: "eventsAlwaysVisible",
    title: "PR events always visible",
    text: "Pushes, CI runs, reviewers, votes and comments on every PR row, without hovering it.",
  },
  {
    name: "showWeekends",
    title: "Show weekends",
    text: "The days off become shaded columns. Off: only the team's working days.",
  },
];

/** What an option reads as when the setting is unset. */
const DEFAULTS: Partial<Record<(typeof OPTIONS)[number]["name"], boolean>> = { showReviews: true };

/** The view options of the Sprint timeline (014): five switches. The parent owns the values and places the panel. */
export function TimelineOptions({ value, onChange }: TimelineOptionsProps) {
  const isOn = (name: (typeof OPTIONS)[number]["name"]) => value[name] ?? DEFAULTS[name] ?? false;
  return (
    <div className={s.root} role="dialog" aria-label="View options">
      <FieldGroup size="sm">
        <span className={s.head}>View options</span>
        {OPTIONS.map((o) => (
          <SwitchField
            size="sm"
            key={o.name}
            label={o.title}
            hint={o.text}
            checked={isOn(o.name)}
            onCheckedChange={(on) => onChange?.(o.name, on)}
          />
        ))}
        <span className={s.note}>
          Forgotten work (zZ) is set with &ldquo;Mark items asleep after&rdquo; in Settings.
        </span>
      </FieldGroup>
    </div>
  );
}

/** The name the page's code uses for it. */
export const OptionsPanel = TimelineOptions;
