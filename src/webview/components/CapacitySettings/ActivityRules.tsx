import { useId, useRef, useState } from "react";
import type { ActivityRule, ActivityRuleSource } from "../../../core/planner/people/settings.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { PopoverPanel } from "../PopoverPanel/PopoverPanel.tsx";
import { Select } from "../Select/Select.tsx";
import { TextField } from "../TextField/TextField.tsx";
import { KnownValues, type RuleValuesState } from "./KnownValues.tsx";
import s from "./ActivityRules.module.css";

export type { RuleValuesState };

/** The Select value for "no activity": the activity is the value's own name. */
const SAME = "__same__";

export interface ActivityRulesProps {
  rules: readonly ActivityRule[];
  onChange: (rules: ActivityRule[]) => void;
  /** The requirement level's plural name from the process (never "PBIs"). */
  requirementPlural: string;
  /** The allowed Activity values. */
  activities: readonly string[];
  /** How many requirements and bugs no rule gives an activity; none: not known yet. */
  unmatched?: number;
  /** The values read for a source (a Field rule: for the field; no field: the picklist fields); none: not asked. */
  valuesOf?: (source: ActivityRuleSource, field?: string) => RuleValuesState | undefined;
  /** A rule of this source is being edited: ask the host for its values. */
  onNeedValues?: (source: ActivityRuleSource, field?: string) => void;
}

const SOURCES: { source: ActivityRuleSource; label: string }[] = [
  { source: "tag", label: "Tag" },
  { source: "tagPrefix", label: "Tag prefix" },
  { source: "area", label: "Area path" },
  { source: "field", label: "Field" },
  { source: "title", label: "Title pattern" },
];

/** A rule the host would keep: a value, a field for a Field rule, a pattern that compiles. */
export function ruleProblem(rule: ActivityRule): string | undefined {
  if (!rule.value.trim()) return "needs a value";
  if (rule.source === "field" && !rule.field?.trim()) return "needs a field";
  if (rule.source === "title") {
    try {
      new RegExp(rule.value);
    } catch {
      return "is not a valid pattern";
    }
  }
  return undefined;
}

type Target = { index: number; part: "field" | "value" };

/** The ordered activity rules of the project (035/FR-020): where an activity comes from and which Activity it names. */
export function ActivityRules({
  rules,
  onChange,
  requirementPlural,
  activities,
  unmatched,
  valuesOf,
  onNeedValues,
}: ActivityRulesProps) {
  const [open, setOpen] = useState(false);
  // Kept after closing: the popover still shows its values while it leaves.
  const [target, setTarget] = useState<Target | undefined>();
  const anchor = useRef<HTMLElement | null>(null);
  const id = useId();
  const set = (i: number, patch: Partial<ActivityRule>) =>
    onChange(rules.map((r, j) => (j === i ? ({ ...r, ...patch } as ActivityRule) : r)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...rules];
    const [r] = next.splice(i, 1);
    next.splice(i + by, 0, r!);
    onChange(next);
  };
  const query = (
    r: ActivityRule,
    part: "field" | "value",
  ): [ActivityRuleSource, string?] | undefined => {
    if (part === "field") return ["field"];
    if (r.source === "field") return r.field ? ["field", r.field] : undefined;
    return [r.source];
  };
  /** The button of a rule's part: opens its values, or closes them when they are open. */
  const toggle = (button: HTMLElement, index: number, part: "field" | "value") => {
    if (open && target?.index === index && target.part === part) {
      setOpen(false);
      return;
    }
    const r = rules[index]!;
    const q = query(r, part);
    if (!q) return;
    anchor.current = button;
    setTarget({ index, part });
    setOpen(true);
    onNeedValues?.(q[0], q[1]);
  };
  const fields = valuesOf?.("field");
  const known = fields?.status === "ready" ? new Set(fields.values) : undefined;
  const missing = rules.flatMap((r, i) =>
    r.source === "field" && r.field && known && !known.has(r.field) ? [{ i, field: r.field }] : [],
  );
  const targetRule = target && rules[target.index];
  const asked = targetRule && query(targetRule, target.part);
  const bugs = `${requirementPlural} and Bugs`;
  const used = (value: string, except: number) =>
    rules.some((r, j) => j !== except && r.value === value);

  return (
    <div className={s.root}>
      <div className={s.group}>Activities of {bugs}</div>
      <div className={s.sub}>
        For the whole project. Rules run in order: the first that matches gives the activity. A
        value with an activity's name needs no rule.
      </div>
      {rules.length > 0 && (
        <ol className={s.list}>
          <li className={`${s.row} ${s.head}`} aria-hidden="true">
            <span />
            <span />
            <span>Source</span>
            <span>Value or pattern</span>
            <span />
            <span>Activity</span>
            <span />
          </li>
          {rules.map((r, i) => {
            const problem = ruleProblem(r);
            const isField = r.source === "field";
            const fieldBad = isField && (!r.field?.trim() || missing.some((m) => m.i === i));
            const valueBad = problem !== undefined && problem !== "needs a field";
            const activityList =
              r.activity && !activities.includes(r.activity)
                ? [...activities, r.activity]
                : activities;
            const openPart = open && target?.index === i ? target.part : undefined;
            return (
              <li key={i} className={`${s.row} ${isField ? s.twoLines : ""}`}>
                <span className={s.move}>
                  <Button
                    variant="icon"
                    compact
                    icon="chevron-up"
                    label={`Move rule ${i + 1} up`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  />
                  <Button
                    variant="icon"
                    compact
                    icon="chevron-down"
                    label={`Move rule ${i + 1} down`}
                    disabled={i === rules.length - 1}
                    onClick={() => move(i, 1)}
                  />
                </span>
                <span className={s.num}>{i + 1}</span>
                <Select
                  compact
                  hideLabel
                  className={`w-full ${s.source}`}
                  label={`Source of rule ${i + 1}`}
                  value={r.source}
                  options={SOURCES.map((o) => ({ value: o.source, label: o.label }))}
                  onValueChange={(v) => {
                    const source = v as ActivityRuleSource;
                    const { field: _f, ...rest } = r;
                    onChange(rules.map((x, j) => (j === i ? { ...rest, source, value: "" } : x)));
                    setOpen(false);
                  }}
                />
                {isField && (
                  <span className={`${s.fieldLine} ${fieldBad ? s.bad : ""}`}>
                    <TextField
                      compact
                      hideLabel
                      className={s.input}
                      title={r.field ?? ""}
                      label={`Field of rule ${i + 1}`}
                      aria-invalid={fieldBad}
                      placeholder="Field"
                      value={r.field ?? ""}
                      onFocus={() => onNeedValues?.("field")}
                      onChange={(e) => set(i, { field: e.target.value })}
                    />
                    <Button
                      variant="secondary"
                      compact
                      haspopup="dialog"
                      ariaLabel={`Pick field of rule ${i + 1}`}
                      expanded={openPart === "field"}
                      onClick={(e) => toggle(e.currentTarget, i, "field")}
                    >
                      Pick…
                    </Button>
                  </span>
                )}
                <span className={`${s.values} ${valueBad ? s.bad : ""}`}>
                  <TextField
                    compact
                    hideLabel
                    className={s.input}
                    title={r.value}
                    label={`Value of rule ${i + 1}`}
                    aria-invalid={valueBad}
                    placeholder={r.source === "title" ? "Pattern, e.g. ^\\[QA\\]" : "Value"}
                    value={r.value}
                    onChange={(e) => set(i, { value: e.target.value })}
                  />
                  <Button
                    variant="secondary"
                    compact
                    haspopup="dialog"
                    ariaLabel={`Pick value of rule ${i + 1}`}
                    expanded={openPart === "value"}
                    onClick={(e) => toggle(e.currentTarget, i, "value")}
                  >
                    Pick…
                  </Button>
                </span>
                <span className={s.arrow} aria-hidden="true">
                  →
                </span>
                <Select
                  compact
                  hideLabel
                  className={`w-full ${s.activity}`}
                  label={`Activity of rule ${i + 1}`}
                  value={r.activity ?? SAME}
                  options={[
                    { value: SAME, label: "Same name" },
                    ...activityList.map((a) => ({ value: a, label: a })),
                  ]}
                  onValueChange={(v) => {
                    const { activity: _a, ...rest } = r;
                    const activity = v === SAME ? "" : v;
                    onChange(
                      rules.map((x, j) =>
                        j === i ? { ...rest, ...(activity ? { activity } : {}) } : x,
                      ),
                    );
                  }}
                />
                <Button
                  variant="icon"
                  compact
                  icon="x"
                  label={`Remove rule ${i + 1}`}
                  onClick={() => {
                    onChange(rules.filter((_, j) => j !== i));
                    setOpen(false);
                  }}
                />
              </li>
            );
          })}
        </ol>
      )}
      <PopoverPanel
        open={open}
        onOpenChange={setOpen}
        anchor={anchor}
        label="Known values"
        className={s.pop}
      >
        {target && (
          <KnownValues
            key={`${target.index}-${target.part}`}
            state={asked && valuesOf?.(asked[0], asked[1])}
            used={(v) => target.part === "value" && used(v, target.index)}
            onPick={(v) => {
              set(target.index, target.part === "field" ? { field: v } : { value: v });
              setOpen(false);
            }}
            onRetry={() => asked && onNeedValues?.(asked[0], asked[1])}
          />
        )}
      </PopoverPanel>
      {rules.length === 0 && (
        <div className={s.sub}>
          No rules yet: every {requirementPlural} item has no activity until a rule or an activity's
          name gives it one.
        </div>
      )}
      {missing.map((m) => (
        <div key={m.i} className={s.warn} role="status">
          Rule {m.i + 1}: the field <span className={s.mono}>{m.field}</span> is no longer in this
          project, so it matches nothing. Change or remove it.
        </div>
      ))}
      {rules.map((r, i) => {
        const p = ruleProblem(r);
        return p ? (
          <div key={`p${i}`} className={s.warn} role="status">
            Rule {i + 1} {p}.
          </div>
        ) : null;
      })}
      {unmatched !== undefined && (
        <div className={s.sum} id={`${id}-unmatched`}>
          {unmatched > 0 ? (
            <>
              <Badge tone="warning">
                {unmatched} {bugs}
              </Badge>{" "}
              in this release match no rule: they have no activity.
            </>
          ) : (
            <>Every one of the {bugs} in this release has an activity.</>
          )}
        </div>
      )}
      <Button variant="link" onClick={() => onChange([...rules, { source: "tag", value: "" }])}>
        + Add rule
      </Button>
    </div>
  );
}
