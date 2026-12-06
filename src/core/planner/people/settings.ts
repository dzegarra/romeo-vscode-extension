// `romeo-azdo.planner.capacity`: the capacity settings of the planner, one entry per project (035/FR-005, FR-009).
// Hand edits are cleaned, never trusted: a bad value falls back to its default. Pure (constitution I, VI).

export type CapacityMode = "taskHours" | "pbiEstimates";

export type Conversion =
  | { kind: "velocity"; sprints: number }
  | { kind: "ratio"; unitsPerDay: number; focus: number; hoursPerDay: number };

export type SkillSource =
  | { kind: "tags"; tags?: string[]; prefix?: string }
  | { kind: "area" }
  | { kind: "field"; field: string }
  | { kind: "title"; pattern: string };

export interface TeamCapacitySettings {
  source?: SkillSource;
  /** Source value (a tag, an area, a field value, a match) → Activity value. */
  map: Record<string, string>;
}

export interface ProjectCapacity {
  /** None: the capacity features are off and nothing extra is read. */
  mode?: CapacityMode;
  /** Override of the Effort role's field (PBI estimates). */
  estimateField?: string;
  conversion: Conversion;
  checkPersonActivities: boolean;
  teams: Record<string, TeamCapacitySettings>;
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

export function cleanSource(raw: unknown): SkillSource | undefined {
  if (!isObject(raw)) return undefined;
  switch (raw.kind) {
    case "tags": {
      const tags = Array.isArray(raw.tags)
        ? raw.tags.map(text).filter((t): t is string => t !== undefined)
        : undefined;
      const prefix = text(raw.prefix);
      return {
        kind: "tags",
        ...(tags && tags.length ? { tags } : {}),
        ...(prefix ? { prefix } : {}),
      };
    }
    case "area":
      return { kind: "area" };
    case "field": {
      const field = text(raw.field);
      return field ? { kind: "field", field } : undefined;
    }
    case "title": {
      const pattern = text(raw.pattern);
      return pattern ? { kind: "title", pattern } : undefined;
    }
    default:
      return undefined;
  }
}

function cleanTeam(raw: unknown): TeamCapacitySettings {
  const o = isObject(raw) ? raw : {};
  const map: Record<string, string> = {};
  if (isObject(o.map)) {
    for (const [key, value] of Object.entries(o.map)) {
      const activity = text(value);
      if (activity) map[key] = activity;
    }
  }
  const source = cleanSource(o.source);
  return { ...(source ? { source } : {}), map };
}

/** The settings of one project (`<org>/<project>`) from the raw value of the setting. */
export function readCapacitySettings(raw: unknown, projectKey: string): ProjectCapacity {
  const entry = isObject(raw) && isObject(raw[projectKey]) ? raw[projectKey] : {};
  const mode = entry.mode === "taskHours" || entry.mode === "pbiEstimates" ? entry.mode : undefined;
  const teams: Record<string, TeamCapacitySettings> = {};
  if (isObject(entry.teams)) {
    for (const [name, value] of Object.entries(entry.teams)) teams[name] = cleanTeam(value);
  }
  const estimateField = text(entry.estimateField);
  return {
    ...(mode ? { mode } : {}),
    ...(estimateField ? { estimateField } : {}),
    conversion: cleanConversion(entry.conversion),
    checkPersonActivities: entry.checkPersonActivities === true,
    teams,
  };
}
