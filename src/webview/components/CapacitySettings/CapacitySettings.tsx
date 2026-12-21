import { useId, useState, type ReactNode, type RefObject } from "react";
import {
  DEFAULT_RATIO,
  DEFAULT_VELOCITY_SPRINTS,
  type CapacityMode,
  type ProjectCapacity,
  type ActivityRule,
  type ActivityRuleSource,
  type TimeUnit,
} from "../../../core/planner/people/settings.ts";
import { defaultEstimateUnit } from "../../../core/planner/people/units.ts";
import { ratioSteps } from "../../../core/planner/people/conversion.ts";
import { Button } from "../Button/Button.tsx";
import { PopoverPanel } from "../PopoverPanel/PopoverPanel.tsx";
import { FieldGroup } from "../Field/Field.tsx";
import { RadioField, type RadioOption } from "../Field/ChoiceFields.tsx";
import { Select } from "../Select/Select.tsx";
import { TextField } from "../TextField/TextField.tsx";
import { ruleProblem, ActivityRules, type RuleValuesState } from "./ActivityRules.tsx";
import s from "./CapacitySettings.module.css";

/** The Select value of an estimate field the host names by its role (the project's own). */
const ROLE = "__role__";
const OFF = "__off__";

export const CAPACITY_DOCS_URL =
  "https://learn.microsoft.com/azure/devops/boards/sprints/set-capacity";
export const GUIDE_TASK_HOURS_ANCHOR = "why-is-task-hours-unavailable";
export const GUIDE_WHY_HOURS_ANCHOR = "why-estimates-are-compared-with-hours";

export interface EstimateFieldOption {
  /** The field's reference name. */
  ref: string;
  name: string;
  /** The Effort role's field: the default, saved as no field. */
  role?: boolean;
}

export interface CapacitySettingsProps {
  /** The project's name, in the sentence under the title. */
  project: string;
  /** The requirement level's own name for its work items (from the process), never "PBI". */
  requirementType: string;
  /** Its plural, as the process says it (default: the name + "s"). */
  requirementPlural?: string;
  /** The process has the Activity and Remaining Work roles (FR-009). */
  taskHoursAvailable: boolean;
  /** The settings as saved now. */
  value: ProjectCapacity;
  /** Numeric fields the estimate can come from; the one marked `role` is the default. */
  estimateFields: readonly EstimateFieldOption[];
  /** The setting's key, shown in the footer. */
  settingKey?: string;
  /** Velocity of each team, one line (e.g. "Team A: 14 a sprint (Sprints 39–41)"). */
  velocitySummary?: string;
  /** The host refused the save: why. */
  refusal?: string;
  /** The save is running. */
  saving?: boolean;
  /** The allowed Activity values of the activity rules. */
  activities?: readonly string[];
  /** How many requirements and bugs no rule gives an activity (035/FR-020). */
  unmatched?: number;
  /** What the host answered to `ruleValues`, by source (and field); none: not asked. */
  ruleValues?: (source: ActivityRuleSource, field?: string) => RuleValuesState | undefined;
  /** A rule of this source is being edited: ask the host for its values. */
  onNeedRuleValues?: (source: ActivityRuleSource, field?: string) => void;
  /** The activity rules changed (the complete ones, not saved): the host counts again how many match no rule. */
  onRulesChange?: (rules: ActivityRule[]) => void;
  onSave?: (value: ProjectCapacity) => void;
  onCancel?: () => void;
  /** A section of our guide (people-and-capacity.md), by anchor. */
  onOpenGuide?: (anchor: string) => void;
  /** The header button the popover hangs from; a press on it does not close it. */
  anchor: RefObject<HTMLElement | null>;
  /** Shown (default); switch it off to let the popover leave with its transition. */
  open?: boolean;
  /** Where the popover mounts (default: the body). */
  container?: RefObject<HTMLElement | null>;
}

type Kind = "velocity" | "ratio";

function initial(value: ProjectCapacity) {
  const c = value.conversion;
  return {
    mode: value.mode,
    estimateField: value.estimateField ?? "",
    kind: c.kind as Kind,
    sprints: String(c.kind === "velocity" ? c.sprints : DEFAULT_VELOCITY_SPRINTS),
    unitsPerDay: String(c.kind === "ratio" ? c.unitsPerDay : DEFAULT_RATIO.unitsPerDay),
    focus: percentOf(c.kind === "ratio" ? c.focus : DEFAULT_RATIO.focus),
    hoursPerDay: String(c.kind === "ratio" ? c.hoursPerDay : DEFAULT_RATIO.hoursPerDay),
    rules: value.activityRules as ActivityRule[],
    timeUnit: (value.timeUnit ?? "hours") as TimeUnit,
    target: value.dailyTarget === undefined ? "" : String(value.dailyTarget),
    plural: value.estimateUnit?.plural ?? "",
    short: value.estimateUnit?.short ?? "",
  };
}

const num = (v: string): number => Number(v.replace(",", "."));
const good = (v: string, integer = false): boolean => {
  const n = num(v);
  return v.trim() !== "" && Number.isFinite(n) && n > 0 && (!integer || Number.isInteger(n));
};
/** The share of the day, as the field shows it (0.7 → "70", no float noise). */
const percentOf = (focus: number): string => String(Math.round(focus * 10000) / 100);
const focusOf = (percent: string): number => Math.round(num(percent) * 100) / 10000;
const percentGood = (v: string): boolean => good(v) && num(v) >= 1 && num(v) <= 100;
const trim = (n: number): string => String(Math.round(n * 10) / 10);
/** Why a field of the Fixed ratio is not valid, in the order of the fields; none: all valid. */
const ratioProblem = (d: {
  hoursPerDay: string;
  unitsPerDay: string;
  focus: string;
  timeUnit: TimeUnit;
}) =>
  // In days a working day is 1 (048/FR-003): the hours field is hidden and not checked.
  d.timeUnit !== "days" && !good(d.hoursPerDay)
    ? "Hours in a working day must be above 0."
    : !good(d.unitsPerDay)
      ? "Type the units for a full day of work."
      : !percentGood(d.focus)
        ? "The share of the day goes from 1 to 100 %."
        : undefined;

const cap = (v: string): string => v.charAt(0).toUpperCase() + v.slice(1);

/** The dialog of the Capacity planner's settings: how capacity is counted in one project (035/FR-020). */
export function CapacitySettings({
  project,
  requirementType,
  requirementPlural = `${requirementType}s`,
  taskHoursAvailable,
  value,
  estimateFields,
  settingKey,
  velocitySummary,
  refusal,
  saving,
  activities = [],
  unmatched,
  ruleValues,
  onNeedRuleValues,
  onRulesChange,
  onSave,
  onCancel,
  onOpenGuide,
  anchor,
  open = true,
  container,
}: CapacitySettingsProps) {
  const [start] = useState(() => initial(value));
  const [d, setD] = useState(start);
  const set = (patch: Partial<typeof d>) => setD((prev) => ({ ...prev, ...patch }));
  const group = useId();

  const days = d.timeUnit === "days";
  const time = days
    ? { short: "d", long: "days", target: "1" }
    : { short: "h", long: "hours", target: "8" };
  // The estimate unit's names: typed, else the default of the field in use (048/FR-004, by its name).
  const fieldName = estimateFields.find((f) =>
    d.estimateField ? f.ref === d.estimateField : f.role,
  )?.name;
  const fallback = defaultEstimateUnit(fieldName);
  const typedPlural = d.plural.trim();
  const typedShort = d.short.trim();
  const plural = typedPlural || fallback.plural;
  const short = typedShort || (typedPlural ? typedPlural : fallback.short);
  const targetOk = d.target.trim() === "" || good(d.target);

  const valid =
    targetOk &&
    (d.mode !== "pbiEstimates" ||
      ((d.kind === "velocity" ? good(d.sprints, true) : ratioProblem(d) === undefined) &&
        d.rules.every((r) => ruleProblem(r) === undefined)));
  const changed = JSON.stringify(d) !== JSON.stringify(start);
  const canSave = changed && valid && !saving;

  const save = () => {
    if (!canSave) return;
    const conversion: ProjectCapacity["conversion"] =
      d.kind === "velocity"
        ? { kind: "velocity", sprints: num(d.sprints) }
        : {
            kind: "ratio",
            unitsPerDay: num(d.unitsPerDay),
            focus: focusOf(d.focus),
            hoursPerDay: num(d.hoursPerDay),
          };
    const {
      mode: _m,
      estimateField: _e,
      timeUnit: _t,
      estimateUnit: _u,
      dailyTarget: _d,
      ...rest
    } = value;
    onSave?.({
      ...rest,
      ...(d.mode ? { mode: d.mode } : {}),
      ...(d.mode === "pbiEstimates" && d.estimateField ? { estimateField: d.estimateField } : {}),
      ...(days ? { timeUnit: "days" as const } : {}),
      ...(d.target.trim() !== "" ? { dailyTarget: num(d.target) } : {}),
      // Names are kept as typed when the mode does not use them; a short form alone keeps the default plural.
      ...(typedPlural || typedShort
        ? {
            estimateUnit: {
              plural: typedPlural || fallback.plural,
              ...(typedShort ? { short: typedShort } : {}),
            },
          }
        : {}),
      conversion,
      activityRules: d.rules,
    });
  };

  const mode = (
    value: string,
    title: string,
    text: string,
    extra?: ReactNode,
    disabled = false,
  ): RadioOption => ({
    value,
    disabled,
    label: (
      <span className={`${s.cardText} ${disabled ? s.off : ""}`}>
        <b>{title}</b>
        <span className={s.sub}>{text}</span>
        {extra}
      </span>
    ),
  });

  const problem = ratioProblem(d);
  const steps =
    problem === undefined
      ? ratioSteps(days ? 7.5 : 60, {
          kind: "ratio",
          unitsPerDay: num(d.unitsPerDay),
          focus: focusOf(d.focus),
          hoursPerDay: days ? 1 : num(d.hoursPerDay),
        })
      : undefined;

  return (
    <PopoverPanel
      open={open}
      anchor={anchor}
      {...(container ? { container } : {})}
      label="Capacity settings"
      align="end"
      className={s.popover}
      // The chosen mode, not the docs link inside its card.
      initialFocus={(panel) =>
        panel?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
      }
      onOpenChange={(next) => !next && onCancel?.()}
      header={
        <div className={s.header}>
          <h3 className={s.title}>Capacity</h3>
          <div className={s.sub}>
            How the Capacity planner counts capacity in {project}: meters, activities and warnings.
          </div>
        </div>
      }
      footer={
        <div className={s.footer}>
          <span className={s.key}>{settingKey}</span>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!canSave} onClick={save}>
            Save
          </Button>
        </div>
      }
    >
      <div className={s.content}>
        <FieldGroup>
          <fieldset className={s.section}>
            <legend className={s.group}>Count capacity as</legend>
            <RadioField
              label="Count capacity as"
              hideLabel
              layout="cards"
              name={group}
              className={s.choices}
              value={d.mode ?? OFF}
              onValueChange={(v) => set({ mode: v === OFF ? undefined : (v as CapacityMode) })}
              options={[
                mode(OFF, "Off", "No meters, activities or warnings: lanes and cards only."),
                mode(
                  "taskHours",
                  "Task hours",
                  "Remaining Work of each person's Tasks against their time.",
                  taskHoursAvailable ? (
                    <a
                      className={s.link}
                      href={CAPACITY_DOCS_URL}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Learn about capacity in Azure DevOps
                    </a>
                  ) : (
                    <span className={s.why}>
                      Needs an Activity and a Remaining Work field on Tasks.{" "}
                      {/* The card is a label: the click must not reach its radio. */}
                      <span onClick={(e) => e.preventDefault()}>
                        <Button
                          variant="link"
                          inline
                          onClick={() => onOpenGuide?.(GUIDE_TASK_HOURS_ANCHOR)}
                        >
                          Why is Task hours unavailable?
                        </Button>
                      </span>
                    </span>
                  ),
                  !taskHoursAvailable,
                ),
                mode(
                  "pbiEstimates",
                  `${requirementType} estimates`,
                  `Estimates of each person's ${requirementPlural} and Bugs against their time.`,
                ),
              ]}
            />
          </fieldset>

          {d.mode && (
            <div className={s.section}>
              <div className={s.group}>Time</div>
              <div className={s.line}>
                <span className={s.label}>Time unit</span>
                <RadioField
                  label="Time unit"
                  hideLabel
                  layout="row"
                  name={`${group}-time`}
                  value={d.timeUnit}
                  onValueChange={(v) => set({ timeUnit: v as typeof d.timeUnit })}
                  options={[
                    { value: "hours", label: "Hours" },
                    { value: "days", label: "Days" },
                  ]}
                />
              </div>
              <p className={s.hint}>
                As your teams enter capacity and Remaining Work: numbers are not converted.
              </p>
              <div className={s.line}>
                <label className={s.label} htmlFor={`${group}-target`}>
                  Daily target
                </label>
                <TextField
                  id={`${group}-target`}
                  label="Daily target"
                  hideLabel
                  compact
                  className={s.number}
                  type="number"
                  min={0}
                  step="any"
                  placeholder={time.target}
                  aria-invalid={!targetOk}
                  value={d.target}
                  onChange={(e) => set({ target: e.target.value })}
                />
                <span>{time.short} a day</span>
              </div>
              <p className={s.hint}>
                The target line of the Members view, per person. Empty: {time.target} {time.short}.
              </p>
              {!targetOk && (
                <p className={`${s.example} ${s.exampleBad}`} role="alert">
                  The daily target must be above 0.
                </p>
              )}
            </div>
          )}

          {d.mode === "taskHours" && (
            <div className={s.section}>
              <div className={s.group}>Task hours</div>
              <div className={s.muted}>
                Activities come from the Activity of each Task: no rules needed.
              </div>
            </div>
          )}

          {d.mode === "pbiEstimates" && (
            <>
              <div className={s.section}>
                <div className={s.group}>Estimates</div>
                <div className={s.line}>
                  <label className={s.label} htmlFor={`${group}-field`}>
                    Estimate field
                  </label>
                  <Select
                    id={`${group}-field`}
                    compact
                    hideLabel
                    label="Estimate field"
                    placeholder="Choose a field"
                    value={
                      d.estimateField || (estimateFields.some((f) => f.role) ? ROLE : undefined)
                    }
                    options={estimateFields.map((f) => ({
                      value: f.role ? ROLE : f.ref,
                      label: f.name,
                    }))}
                    onValueChange={(v) => set({ estimateField: v === ROLE ? "" : v })}
                  />
                  <span className={`${s.sub} ${s.mono}`}>
                    {d.estimateField || estimateFields.find((f) => f.role)?.ref}
                  </span>
                </div>
                <div className={s.names}>
                  <span className={s.field}>
                    <TextField
                      id={`${group}-plural`}
                      label="Unit name"
                      compact
                      type="text"
                      maxLength={20}
                      placeholder={fallback.plural}
                      value={d.plural}
                      onChange={(e) => set({ plural: e.target.value })}
                    />
                  </span>
                  <span className={s.field}>
                    <TextField
                      id={`${group}-short`}
                      label="Short"
                      compact
                      type="text"
                      maxLength={6}
                      placeholder={fallback.short}
                      value={d.short}
                      onChange={(e) => set({ short: e.target.value })}
                    />
                  </span>
                </div>
                <p className={s.hint}>
                  Shown as <em>5 {short}</em> next to numbers and <em>5 {plural}</em> in sentences.
                </p>
              </div>

              <fieldset className={s.section}>
                <legend className={s.legendLine}>
                  <span className={s.group}>
                    {cap(time.long)} to {plural}
                  </span>
                  <Button
                    variant="link"
                    compact
                    onClick={() => onOpenGuide?.(GUIDE_WHY_HOURS_ANCHOR)}
                  >
                    Why {time.long}?
                  </Button>
                </legend>
                <RadioField
                  label={`${cap(time.long)} to ${plural}`}
                  hideLabel
                  name={`${group}-kind`}
                  className={s.option}
                  value={d.kind}
                  onValueChange={(v) => set({ kind: v as typeof d.kind })}
                  options={[
                    {
                      value: "velocity",
                      label: (
                        <span className={s.grow}>
                          <b>Velocity share</b>
                          <span className={s.sub}>
                            Each team's average done estimates, shared by each person's {time.long}.
                          </span>
                          {d.kind === "velocity" && (
                            <>
                              <span className={s.line}>
                                Average of the last
                                <TextField
                                  compact
                                  hideLabel
                                  className={s.number}
                                  type="number"
                                  min={1}
                                  step={1}
                                  label="Past sprints"
                                  aria-invalid={!good(d.sprints, true)}
                                  value={d.sprints}
                                  onChange={(e) => set({ sprints: e.target.value })}
                                />
                                past sprints
                              </span>
                              {velocitySummary && (
                                <span className={s.muted}>{velocitySummary}</span>
                              )}
                            </>
                          )}
                        </span>
                      ),
                    },
                    {
                      value: "ratio",
                      label: (
                        <span className={s.grow}>
                          <b>Fixed ratio</b>
                          <span className={s.sub}>
                            The same number of {plural} for every {days ? "day" : "hour"}, in every
                            team.
                          </span>
                          {d.kind === "ratio" && (
                            <>
                              <span className={s.ratio}>
                                <span className={s.ratioLead}>
                                  {cap(plural)} = {time.long}
                                </span>
                                {!days && (
                                  <>
                                    <i>÷</i>
                                    <TextField
                                      compact
                                      hideLabel
                                      className={s.number}
                                      type="number"
                                      min={0}
                                      step="any"
                                      label="Hours in a working day"
                                      aria-invalid={!good(d.hoursPerDay)}
                                      value={d.hoursPerDay}
                                      onChange={(e) => set({ hoursPerDay: e.target.value })}
                                    />
                                    <span>h in a working day</span>
                                  </>
                                )}
                                <i>×</i>
                                <TextField
                                  compact
                                  hideLabel
                                  className={s.number}
                                  type="number"
                                  min={0}
                                  step="any"
                                  label="Units per full day of work"
                                  aria-invalid={!good(d.unitsPerDay)}
                                  value={d.unitsPerDay}
                                  onChange={(e) => set({ unitsPerDay: e.target.value })}
                                />
                                <span>{short} per full day of work</span>
                                <i>×</i>
                                <TextField
                                  compact
                                  hideLabel
                                  className={s.number}
                                  type="number"
                                  min={1}
                                  max={100}
                                  step="any"
                                  label="Share of the day spent on planned work, in percent"
                                  aria-invalid={!percentGood(d.focus)}
                                  value={d.focus}
                                  onChange={(e) => set({ focus: e.target.value })}
                                />
                                <span>% of the day spent on planned work</span>
                              </span>
                              {steps ? (
                                <span className={s.example}>
                                  For example, someone available {days ? "0.75 d" : "6 h"} a day in
                                  a 10-day sprint:
                                  <span className={s.calc}>
                                    {days ? (
                                      <span>7.5 d</span>
                                    ) : (
                                      <>
                                        <span>
                                          60 h ÷ <b>{String(num(d.hoursPerDay))} h</b>
                                        </span>{" "}
                                        <span>= {trim(steps.days)} days</span>
                                      </>
                                    )}{" "}
                                    <span>
                                      ×{" "}
                                      <b>
                                        {String(num(d.unitsPerDay))} {short}
                                      </b>
                                    </span>{" "}
                                    <span>
                                      × <b>{String(num(d.focus))} %</b>
                                    </span>{" "}
                                    <span>
                                      ={" "}
                                      <em>
                                        {steps.unitsRounded} {short}
                                      </em>
                                    </span>
                                  </span>
                                </span>
                              ) : (
                                <span className={`${s.example} ${s.exampleBad}`} role="alert">
                                  {problem}
                                </span>
                              )}
                            </>
                          )}
                        </span>
                      ),
                    },
                  ]}
                />
              </fieldset>
            </>
          )}

          {d.mode === "pbiEstimates" && (
            <ActivityRules
              rules={d.rules}
              onChange={(rules) => {
                set({ rules });
                onRulesChange?.(rules.filter((r) => ruleProblem(r) === undefined));
              }}
              requirementPlural={requirementPlural}
              activities={activities}
              {...(unmatched === undefined ? {} : { unmatched })}
              {...(ruleValues ? { valuesOf: ruleValues } : {})}
              {...(onNeedRuleValues ? { onNeedValues: onNeedRuleValues } : {})}
            />
          )}

          {refusal && (
            <div className={s.refusal} role="alert">
              <b>Couldn't save.</b> {refusal}
            </div>
          )}
        </FieldGroup>
      </div>
    </PopoverPanel>
  );
}
