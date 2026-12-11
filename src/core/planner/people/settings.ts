// `romeo-azdo.planner.capacity`: the capacity settings of the planner, one entry per project (035/FR-005, FR-009).
// Hand edits are cleaned, never trusted: a bad value falls back to its default. Pure (constitution I, VI).

export type CapacityMode = "taskHours" | "pbiEstimates";

export type Conversion =
  | { kind: "velocity"; sprints: number }
  | { kind: "ratio"; unitsPerDay: number; focus: number; hoursPerDay: number };

export type SkillRuleSource = "tag" | "tagPrefix" | "area" | "field" | "title";

/** One project-wide rule, in order: where a skill comes from and which Activity it names. */
export interface SkillRule {
  source: SkillRuleSource;
  /** The field reference, for `source: "field"`. */
  field?: string;
  /** A tag, prefix, area path, field value or pattern. */
  value: string;
  /** None: the value (or the capture) names the Activity. */
  activity?: string;
}

export interface ProjectCapacity {
  /** None: the capacity features are off and nothing extra is read. */
  mode?: CapacityMode;
  /** Override of the Effort role's field (PBI estimates). */
  estimateField?: string;
  conversion: Conversion;
  checkPersonActivities: boolean;
  skillRules: SkillRule[];
  /** Person keys (as the capacity people and assignee keys) the managers left out of the board; none when empty. */
  hiddenPeople?: string[];
}

export const DEFAULT_VELOCITY_SPRINTS = 3;
export const DEFAULT_RATIO = { unitsPerDay: 1, focus: 1, hoursPerDay: 8 } as const;

export const DEFAULT_CONVERSION: Conversion = {
  kind: "velocity",
  sprints: DEFAULT_VELOCITY_SPRINTS,
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const positive = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback;

const text = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;

export function cleanConversion(raw: unknown): Conversion {
  if (!isObject(raw)) return DEFAULT_CONVERSION;
  if (raw.kind === "ratio") {
    return {
      kind: "ratio",
      unitsPerDay: positive(raw.unitsPerDay, DEFAULT_RATIO.unitsPerDay),
      focus: positive(raw.focus, DEFAULT_RATIO.focus),
      hoursPerDay: positive(raw.hoursPerDay, DEFAULT_RATIO.hoursPerDay),
    };
  }
  const sprints = positive(raw.sprints, DEFAULT_VELOCITY_SPRINTS);
  return { kind: "velocity", sprints: Math.max(1, Math.floor(sprints)) };
}

const SOURCES: readonly SkillRuleSource[] = ["tag", "tagPrefix", "area", "field", "title"];

export function cleanSkillRule(raw: unknown): SkillRule | undefined {
  if (!isObject(raw)) return undefined;
  const source = SOURCES.find((x) => x === raw.source);
  const value = text(raw.value);
  if (!source || !value) return undefined;
  const field = text(raw.field);
  if (source === "field" && !field) return undefined;
  if (source === "title") {
    try {
      new RegExp(value);
    } catch {
      return undefined;
    }
  }
  const activity = text(raw.activity);
  return {
    source,
    ...(source === "field" && field ? { field } : {}),
    value,
    ...(activity ? { activity } : {}),
  };
}

const MAX_HIDDEN = 500;
const MAX_KEY = 256;

/** The hidden people: text keys, trimmed, once each, in order; anything else is dropped. */
export function cleanHiddenPeople(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    const key = text(v);
    if (key && key.length <= MAX_KEY && !out.includes(key)) out.push(key);
    if (out.length >= MAX_HIDDEN) break;
  }
  return out;
}

/** The settings of one project (`<org>/<project>`) from the raw value of the setting. */
export function readCapacitySettings(raw: unknown, projectKey: string): ProjectCapacity {
  const entry = isObject(raw) && isObject(raw[projectKey]) ? raw[projectKey] : {};
  const mode = entry.mode === "taskHours" || entry.mode === "pbiEstimates" ? entry.mode : undefined;
  const skillRules = Array.isArray(entry.skillRules)
    ? entry.skillRules.map(cleanSkillRule).filter((r): r is SkillRule => r !== undefined)
    : [];
  const estimateField = text(entry.estimateField);
  const hiddenPeople = cleanHiddenPeople(entry.hiddenPeople);
  return {
    ...(mode ? { mode } : {}),
    ...(estimateField ? { estimateField } : {}),
    conversion: cleanConversion(entry.conversion),
    checkPersonActivities: entry.checkPersonActivities === true,
    skillRules,
    ...(hiddenPeople.length ? { hiddenPeople } : {}),
  };
}

// ---- The two settings of the Members capacity view (045/FR-021): project-wide, no personal data.

export type RepeatModifier = "ctrl" | "alt" | "shift";

export interface SharedSettings {
  /** Hours per day a person is expected to be planned (> 0). */
  dailyTarget: number;
  repeatModifier: RepeatModifier;
}

export const DEFAULT_DAILY_TARGET = 8;

/** The raw values of `planner.dailyTarget` and `planner.repeatModifier`; a bad value falls back to its default. */
export function cleanSharedSettings(target: unknown, modifier: unknown): SharedSettings {
  return {
    dailyTarget: positive(target, DEFAULT_DAILY_TARGET),
    repeatModifier: modifier === "alt" || modifier === "shift" ? modifier : "ctrl",
  };
}
