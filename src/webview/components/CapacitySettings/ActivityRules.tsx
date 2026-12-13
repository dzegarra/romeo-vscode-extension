import { useId, useState } from "react";
import type { ActivityRule, ActivityRuleSource } from "../../../core/planner/people/settings.ts";
import { Button } from "../Button/Button.tsx";
import s from "./ActivityRules.module.css";

/** What the host answered to `ruleValues`: loading, the values, or why the read failed. */
export type RuleValuesState =
  | { status: "loading" }
  | { status: "ready"; values: readonly string[] }
  | { status: "error"; error: string };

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
  const [open, setOpen] = useState<Target | undefined>();
  const [filter, setFilter] = useState("");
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
  const show = (index: number, part: "field" | "value") => {
    const r = rules[index]!;
    const q = query(r, part);
    if (!q) return;
    setOpen({ index, part });
    setFilter("");
    onNeedValues?.(q[0], q[1]);
  };
  const fields = valuesOf?.("field");
  const known = fields?.status === "ready" ? new Set(fields.values) : undefined;
  const missing = rules.flatMap((r, i) =>
    r.source === "field" && r.field && known && !known.has(r.field) ? [{ i, field: r.field }] : [],
  );
  const bugs = `${requirementPlural} and Bugs`;
  const used = (value: string, except: number) =>
    rules.some((r, j) => j !== except && r.value === value);

  return (
    <div
      className={s.root}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(undefined);
        }
      }}
    >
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
            const bad = problem !== undefined || missing.some((m) => m.i === i);
            const activityList =
              r.activity && !activities.includes(r.activity)
                ? [...activities, r.activity]
                : activities;
            const popFor = open?.index === i ? open : undefined;
            const q = popFor ? query(r, popFor.part) : undefined;
            const state = q ? valuesOf?.(q[0], q[1]) : undefined;
            return (
              <li key={i} className={s.row}>
                <span className={s.move}>
                  <button
                    type="button"
                    className={s.icon}
                    aria-label={`Move rule ${i + 1} up`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    className={s.icon}
                    aria-label={`Move rule ${i + 1} down`}
                    disabled={i === rules.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    ▼
                  </button>
                </span>
                <span className={s.num}>{i + 1}</span>
                <select
                  className={s.select}
                  aria-label={`Source of rule ${i + 1}`}
                  value={r.source}
                  onChange={(e) => {
                    const source = e.target.value as ActivityRuleSource;
                    const { field: _f, ...rest } = r;
                    onChange(rules.map((x, j) => (j === i ? { ...rest, source, value: "" } : x)));
                    setOpen(undefined);
                  }}
                >
                  {SOURCES.map((o) => (
                    <option key={o.source} value={o.source}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <span className={`${s.values} ${bad ? s.bad : ""}`}>
                  {r.source === "field" && (
                    <input
                      className={`${s.input} ${s.fieldInput}`}
                      title={r.field ?? ""}
                      aria-label={`Field of rule ${i + 1}`}
                      placeholder="Field"
                      value={r.field ?? ""}
                      onFocus={() => onNeedValues?.("field")}
                      onChange={(e) => set(i, { field: e.target.value })}
                    />
                  )}
                  <input
                    className={`${s.input} ${s.valueInput}`}
                    title={r.value}
                    aria-label={`Value of rule ${i + 1}`}
                    aria-invalid={problem !== undefined}
                    placeholder={r.source === "title" ? "Pattern, e.g. ^\\[QA\\]" : "Value"}
                    value={r.value}
                    onChange={(e) => set(i, { value: e.target.value })}
                  />
                  <button
                    type="button"
                    className={`${s.pick} ${popFor?.part === "value" ? s.pickOpen : ""}`}
                    aria-expanded={popFor?.part === "value"}
                    onClick={() =>
                      popFor?.part === "value" ? setOpen(undefined) : show(i, "value")
                    }
                  >
                    Pick…
                  </button>
                  {r.source === "field" && (
                    <button
                      type="button"
                      className={`${s.pick} ${popFor?.part === "field" ? s.pickOpen : ""}`}
                      aria-expanded={popFor?.part === "field"}
                      onClick={() =>
                        popFor?.part === "field" ? setOpen(undefined) : show(i, "field")
                      }
                    >
                      Field…
                    </button>
                  )}
                </span>
                <span className={s.arrow} aria-hidden="true">
                  →
                </span>
                <select
                  className={`${s.select} ${r.activity ? "" : s.none}`}
                  aria-label={`Activity of rule ${i + 1}`}
                  value={r.activity ?? ""}
                  onChange={(e) => {
                    const { activity: _a, ...rest } = r;
                    const activity = e.target.value;
                    onChange(
                      rules.map((x, j) =>
                        j === i ? { ...rest, ...(activity ? { activity } : {}) } : x,
                      ),
                    );
                  }}
                >
                  <option value="">Same name</option>
                  {activityList.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={s.icon}
                  aria-label={`Remove rule ${i + 1}`}
                  onClick={() => {
                    onChange(rules.filter((_, j) => j !== i));
                    setOpen(undefined);
                  }}
                >
                  ×
                </button>
                {popFor && (
                  <div className={s.pop} role="dialog" aria-label="Known values">
                    {state?.status === "error" ? (
                      <>
                        <div className={s.err} role="alert">
                          <b>Couldn't read the values.</b>
                          <span>{state.error}</span>
                          <Button
                            variant="secondary"
                            onClick={() => q && onNeedValues?.(q[0], q[1])}
                          >
                            Retry
                          </Button>
                        </div>
                        <span className={s.sub}>You can still type a value.</span>
                      </>
                    ) : state?.status === "ready" ? (
                      <>
                        <input
                          className={s.input}
                          autoFocus
                          aria-label="Filter values"
                          placeholder="Filter"
                          value={filter}
                          onChange={(e) => setFilter(e.target.value)}
                        />
                        <ul className={s.items}>
                          {state.values
                            .filter((v) => v.toLowerCase().includes(filter.toLowerCase()))
                            .map((v) => (
                              <li key={v}>
                                <button
                                  type="button"
                                  className={s.item}
                                  onClick={() => {
                                    if (popFor.part === "field") set(i, { field: v });
                                    else set(i, { value: v });
                                    setOpen(undefined);
                                  }}
                                >
                                  {v}
                                  {popFor.part === "value" && used(v, i) && <span>used</span>}
                                </button>
                              </li>
                            ))}
                          {state.values.length === 0 && (
                            <li className={s.sub}>Nothing to pick: type a value.</li>
                          )}
                        </ul>
                      </>
                    ) : (
                      <div role="status" aria-label="Reading values">
                        <div className={s.sub}>Reading the known values…</div>
                        <div className={s.skeleton} />
                        <div className={s.skeleton} />
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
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
              <span className={s.pill}>
                {unmatched} {bugs}
              </span>{" "}
              in this release match no rule: they have no activity.
            </>
          ) : (
            <>Every one of the {bugs} in this release has an activity.</>
          )}
        </div>
      )}
      <button
        type="button"
        className={s.add}
        onClick={() => onChange([...rules, { source: "tag", value: "" }])}
      >
        + Add rule
      </button>
    </div>
  );
}
