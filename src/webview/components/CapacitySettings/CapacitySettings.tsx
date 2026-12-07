import { useId, useState, type ReactNode } from "react";
import {
  DEFAULT_RATIO,
  DEFAULT_VELOCITY_SPRINTS,
  type CapacityMode,
  type ProjectCapacity,
  type SkillRule,
  type SkillRuleSource,
} from "../../../core/planner/people/settings.ts";
import { Button } from "../Button/Button.tsx";
import { ruleProblem, SkillRules, type SkillValuesState } from "./SkillRules.tsx";
import s from "./CapacitySettings.module.css";

export const CAPACITY_DOCS_URL =
  "https://learn.microsoft.com/azure/devops/boards/sprints/set-capacity";
export const GUIDE_TASK_HOURS_ANCHOR = "why-is-task-hours-unavailable";
export const GUIDE_WHY_HOURS_ANCHOR = "why-estimates-are-compared-with-hours";

export interface EstimateFieldOption {
  /** The field's reference name. */
  ref: string;
  name: string;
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
  /** Numeric fields the estimate can come from; the first is the role's own. */
  estimateFields: readonly EstimateFieldOption[];
  /** The setting's key, shown in the footer. */
  settingKey?: string;
  /** Velocity of each team, one line (e.g. "Team A: 14 a sprint (Sprints 39–41)"). */
  velocitySummary?: string;
  /** The host refused the save: why. */
  refusal?: string;
  /** The save is running. */
  saving?: boolean;
  /** The allowed Activity values of the skill rules. */
  activities?: readonly string[];
  /** How many requirements and bugs no rule gives a skill (035/FR-020). */
  unmatched?: number;
  /** What the host answered to `skillValues`, by source (and field); none: not asked. */
  skillValues?: (source: SkillRuleSource, field?: string) => SkillValuesState | undefined;
  /** A rule of this source is being edited: ask the host for its values. */
  onNeedSkillValues?: (source: SkillRuleSource, field?: string) => void;
  /** The skill rules changed (the complete ones, not saved): the host counts again how many match no rule. */
  onRulesChange?: (rules: SkillRule[]) => void;
  onSave?: (value: ProjectCapacity) => void;
  onCancel?: () => void;
  /** A section of our guide (people-and-capacity.md), by anchor. */
  onOpenGuide?: (anchor: string) => void;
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
    focus: String(c.kind === "ratio" ? c.focus : DEFAULT_RATIO.focus),
    hoursPerDay: String(c.kind === "ratio" ? c.hoursPerDay : DEFAULT_RATIO.hoursPerDay),
    check: value.checkPersonActivities,
    rules: value.skillRules as SkillRule[],
  };
}

const num = (v: string): number => Number(v.replace(",", "."));
const good = (v: string, integer = false): boolean => {
  const n = num(v);
  return v.trim() !== "" && Number.isFinite(n) && n > 0 && (!integer || Number.isInteger(n));
};
const round = (n: number): number => Math.round(n * 100) / 100;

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
  skillValues,
  onNeedSkillValues,
  onRulesChange,
  onSave,
  onCancel,
  onOpenGuide,
}: CapacitySettingsProps) {
  const [start] = useState(() => initial(value));
  const [d, setD] = useState(start);
  const set = (patch: Partial<typeof d>) => setD((prev) => ({ ...prev, ...patch }));
  const titleId = useId();
  const group = useId();

  const valid =
    d.mode !== "pbiEstimates" ||
    ((d.kind === "velocity"
      ? good(d.sprints, true)
      : good(d.unitsPerDay) && good(d.focus) && num(d.focus) <= 1 && good(d.hoursPerDay)) &&
      d.rules.every((r) => ruleProblem(r) === undefined));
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
            focus: num(d.focus),
            hoursPerDay: num(d.hoursPerDay),
          };
    const { mode: _m, estimateField: _e, ...rest } = value;
    onSave?.({
      ...rest,
      ...(d.mode ? { mode: d.mode } : {}),
      ...(d.mode === "pbiEstimates" && d.estimateField ? { estimateField: d.estimateField } : {}),
      conversion,
      checkPersonActivities: d.check,
      skillRules: d.rules,
    });
  };

  const choice = (
    mode: CapacityMode | undefined,
    title: string,
    text: string,
    extra?: ReactNode,
    disabled = false,
  ) => (
    <label className={`${s.card} ${d.mode === mode ? s.on : ""} ${disabled ? s.off : ""}`}>
      <input
        type="radio"
        name={group}
        className={s.radio}
        checked={d.mode === mode}
        disabled={disabled}
        onChange={() => set({ mode })}
      />
      <span className={s.cardText}>
        <b>{title}</b>
        <span className={s.sub}>{text}</span>
        {extra}
      </span>
    </label>
  );

  const hoursPerDay = good(d.hoursPerDay) ? num(d.hoursPerDay) : DEFAULT_RATIO.hoursPerDay;
  const example =
    good(d.unitsPerDay) && good(d.focus)
      ? round((60 / hoursPerDay) * num(d.unitsPerDay) * num(d.focus))
      : undefined;

  return (
    <div className={s.dialog} role="dialog" aria-labelledby={titleId}>
      <h3 id={titleId} className={s.title}>
        Capacity
      </h3>
      <div className={s.sub}>
        How the Capacity planner counts capacity in {project}: meters, skills and warnings.
      </div>

      <fieldset className={s.section}>
        <legend className={s.group}>Count capacity as</legend>
        <div className={s.choices}>
          {choice(undefined, "Off", "No meters, skills or warnings: lanes and cards only.")}
          {choice(
            "taskHours",
            "Task hours",
            "Remaining Work of each person's Tasks against their hours.",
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
                <button
                  type="button"
                  className={`${s.link} ${s.plain}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenGuide?.(GUIDE_TASK_HOURS_ANCHOR);
                  }}
                >
                  Why is Task hours unavailable?
                </button>
              </span>
            ),
            !taskHoursAvailable,
          )}
          {choice(
            "pbiEstimates",
            `${requirementType} estimates`,
            `Estimates of each person's ${requirementPlural} and Bugs against their hours in units.`,
          )}
        </div>
      </fieldset>

      {d.mode === "taskHours" && (
        <div className={s.section}>
          <div className={s.group}>Task hours</div>
          <label className={s.option}>
            <input
              type="checkbox"
              checked={d.check}
              onChange={(e) => set({ check: e.target.checked })}
            />
            <span>
              <b>Check each person's activities</b>
              <span className={s.sub}>
                Also check each person's Tasks of an activity against their own hours in it. Off:
                only each activity's total in the team.
              </span>
            </span>
          </label>
          <div className={s.muted}>
            Skills come from the Activity of each Task: no rules needed.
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
              <select
                id={`${group}-field`}
                className={s.select}
                value={d.estimateField}
                onChange={(e) => set({ estimateField: e.target.value })}
              >
                {estimateFields.map((f, i) => (
                  <option key={f.ref} value={i === 0 ? "" : f.ref}>
                    {f.name}
                  </option>
                ))}
              </select>
              <span className={`${s.sub} ${s.mono}`}>
                {d.estimateField || estimateFields[0]?.ref}
              </span>
            </div>
          </div>

          <fieldset className={s.section}>
            <legend className={s.legendLine}>
              <span className={s.group}>Hours to estimate units</span>
              <button
                type="button"
                className={`${s.link} ${s.plain} ${s.small}`}
                onClick={() => onOpenGuide?.(GUIDE_WHY_HOURS_ANCHOR)}
              >
                Why hours?
              </button>
            </legend>
            <label className={s.option}>
              <input
                type="radio"
                name={`${group}-kind`}
                checked={d.kind === "velocity"}
                onChange={() => set({ kind: "velocity" })}
              />
              <span className={s.grow}>
                <b>Velocity share</b>
                <span className={s.sub}>
                  Each team's average done estimates, shared by each person's hours.
                </span>
                {d.kind === "velocity" && (
                  <>
                    <span className={s.line}>
                      Average of the last
                      <input
                        className={s.number}
                        type="number"
                        min={1}
                        step={1}
                        aria-label="Past sprints"
                        aria-invalid={!good(d.sprints, true)}
                        value={d.sprints}
                        onChange={(e) => set({ sprints: e.target.value })}
                      />
                      past sprints
                    </span>
                    {velocitySummary && <span className={s.muted}>{velocitySummary}</span>}
                  </>
                )}
              </span>
            </label>
            <label className={s.option}>
              <input
                type="radio"
                name={`${group}-kind`}
                checked={d.kind === "ratio"}
                onChange={() => set({ kind: "ratio" })}
              />
              <span className={s.grow}>
                <b>Fixed ratio</b>
                <span className={s.sub}>
                  The same number of units for every hour, in every team.
                </span>
                {d.kind === "ratio" && (
                  <>
                    <span className={s.line}>
                      <input
                        className={s.number}
                        type="number"
                        min={0}
                        step="any"
                        aria-label="Units per ideal day"
                        aria-invalid={!good(d.unitsPerDay)}
                        value={d.unitsPerDay}
                        onChange={(e) => set({ unitsPerDay: e.target.value })}
                      />
                      unit per ideal day ×
                      <input
                        className={s.number}
                        type="number"
                        min={0}
                        max={1}
                        step="any"
                        aria-label="Focus factor"
                        aria-invalid={!(good(d.focus) && num(d.focus) <= 1)}
                        value={d.focus}
                        onChange={(e) => set({ focus: e.target.value })}
                      />
                      focus ÷
                      <input
                        className={s.number}
                        type="number"
                        min={0}
                        step="any"
                        aria-label="Hours in an ideal day"
                        aria-invalid={!good(d.hoursPerDay)}
                        value={d.hoursPerDay}
                        onChange={(e) => set({ hoursPerDay: e.target.value })}
                      />
                      hours in an ideal day
                    </span>
                    {example !== undefined && (
                      <span className={s.muted}>
                        6 h/day for 10 days = 60 h = <em>{example} units</em>.
                      </span>
                    )}
                  </>
                )}
              </span>
            </label>
          </fieldset>
        </>
      )}

      {d.mode === "pbiEstimates" && (
        <SkillRules
          rules={d.rules}
          onChange={(rules) => {
            set({ rules });
            onRulesChange?.(rules.filter((r) => ruleProblem(r) === undefined));
          }}
          requirementPlural={requirementPlural}
          activities={activities}
          {...(unmatched === undefined ? {} : { unmatched })}
          {...(skillValues ? { valuesOf: skillValues } : {})}
          {...(onNeedSkillValues ? { onNeedValues: onNeedSkillValues } : {})}
        />
      )}

      {refusal && (
        <div className={s.refusal} role="alert">
          <b>Couldn't save.</b> {refusal}
        </div>
      )}

      <div className={s.footer}>
        <span className={s.key}>{settingKey}</span>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" disabled={!canSave} onClick={save}>
          Save
        </Button>
      </div>
    </div>
  );
}
