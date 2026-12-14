// Convert team capacity between hours and days (048/FR-011): every person's capacity per day on each Activity of the
// current and future sprints, the Remaining Work of their Tasks, and the project's time unit after. Pure.
import type { CapacityDiff, CapacityPerson } from "./memberEdits";
import { takesPartIn, type SprintPeople } from "./participation";
import type { ProjectCapacity } from "./settings";

export type ConvertDirection = "toDays" | "toHours";

/** The highest working hours per day the command takes. */
export const MAX_HOURS_PER_DAY = 24;

/** The step of each unit, as the Members view edits it (048/FR-007): 0.5 h, 0.1 d. */
export const UNIT_STEP = { hours: 0.5, days: 0.1 } as const;

/** `n` without the float noise of a division (0.75 / 0.1 = 7.4999…). */
const clean = (n: number): number => Math.round(n * 1e6) / 1e6;

/** One value in the other unit, rounded to the nearest step of that unit (2.4 h → 2.5 h, 0.75 d → 0.8 d). */
export function convertValue(v: number, direction: ConvertDirection, hoursPerDay: number): number {
  const raw = direction === "toDays" ? v / hoursPerDay : v * hoursPerDay;
  const step = direction === "toDays" ? UNIT_STEP.days : UNIT_STEP.hours;
  return clean(Math.round(clean(raw / step)) * step);
}

/** The typed working hours per day, or undefined when it is not a number in (0, 24]. */
export function parseHoursPerDay(text: string): number | undefined {
  const n = Number(text.trim().replace(",", "."));
  return text.trim() !== "" && Number.isFinite(n) && n > 0 && n <= MAX_HOURS_PER_DAY
    ? n
    : undefined;
}

/** The prefill of the hours per day: the daily target when the project counts in hours, else 8. */
export function defaultHoursPerDay(cfg: ProjectCapacity | undefined): number {
  return cfg?.timeUnit !== "days" && cfg?.dailyTarget ? cfg.dailyTarget : 8;
}

/** The direction offered first: away from the project's time unit. */
export const suggestedDirection = (cfg: ProjectCapacity | undefined): ConvertDirection =>
  cfg?.timeUnit === "days" ? "toHours" : "toDays";

export interface ConvertPage {
  teamId: string;
  sprintId: string;
  people: SprintPeople;
}

/**
 * One diff per person taking part whose values change: every activity converted (the unassigned one "" too), the
 * days off as read. A person at 0 everywhere gives no diff.
 */
export function conversionDiffs(
  pages: readonly ConvertPage[],
  direction: ConvertDirection,
  hoursPerDay: number,
): CapacityDiff[] {
  const out: CapacityDiff[] = [];
  for (const page of pages) {
    for (const [personId, entry] of Object.entries(page.people)) {
      if (!takesPartIn(page.people, personId)) continue;
      const activities = Object.fromEntries(
        Object.entries(entry.activities).map(([a, v]) => [
          a,
          convertValue(v, direction, hoursPerDay),
        ]),
      );
      const changed = Object.entries(activities).some(([a, v]) => v !== entry.activities[a]);
      if (!changed) continue;
      const old: CapacityPerson = {
        activities: { ...entry.activities },
        daysOff: entry.daysOff.map((d) => ({ ...d })),
      };
      out.push({
        teamId: page.teamId,
        sprintId: page.sprintId,
        personId,
        old,
        new: { activities, daysOff: entry.daysOff.map((d) => ({ ...d })) },
      });
    }
  }
  return out;
}

export interface TaskRead {
  id: number;
  rev: number;
  title?: string;
  /** None: the field is empty. */
  remaining?: number;
}

export interface TaskConversion {
  id: number;
  rev: number;
  title: string;
  from: number;
  to: number;
}

/** The Tasks to write: each id once, an empty or 0 Remaining Work left out. */
export function taskConversions(
  tasks: readonly TaskRead[],
  direction: ConvertDirection,
  hoursPerDay: number,
): TaskConversion[] {
  const seen = new Set<number>();
  const out: TaskConversion[] = [];
  for (const t of tasks) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    if (t.remaining === undefined || t.remaining === 0) continue;
    const to = convertValue(t.remaining, direction, hoursPerDay);
    if (to === t.remaining) continue;
    out.push({ id: t.id, rev: t.rev, title: t.title ?? "", from: t.remaining, to });
  }
  return out;
}

/** The project's settings after a clean run: the new time unit, and the daily target (when set) converted. */
export function settingsAfter(
  cfg: ProjectCapacity,
  direction: ConvertDirection,
  hoursPerDay: number,
): ProjectCapacity {
  const { timeUnit: _unit, dailyTarget, ...rest } = cfg;
  const target =
    dailyTarget === undefined ? undefined : convertValue(dailyTarget, direction, hoursPerDay);
  return {
    ...rest,
    ...(direction === "toDays" ? { timeUnit: "days" as const } : {}),
    ...(target && target > 0 ? { dailyTarget: target } : {}),
  };
}

const unit = (direction: ConvertDirection, before: boolean): string =>
  (direction === "toDays") === before ? "h" : "d";

const num = (n: number): string => String(n);
const cell = (t: string): string => t.replace(/\|/g, "\\|");

export interface DetailsInput {
  direction: ConvertDirection;
  hoursPerDay: number;
  diffs: readonly CapacityDiff[];
  tasks: readonly TaskConversion[];
  team: (teamId: string) => string;
  sprint: (teamId: string, sprintId: string) => string;
  person: (personId: string) => string;
  remainingField?: string;
}

/** The read-only Markdown list of every change, for "Show details". */
export function conversionDetails(input: DetailsInput): string {
  const from = unit(input.direction, true);
  const to = unit(input.direction, false);
  const title =
    input.direction === "toDays" ? "Convert capacity to days" : "Convert capacity to hours";
  const lines = [
    `# ${title}`,
    "",
    `At ${num(input.hoursPerDay)} working hours per day. Days off are kept. Nothing has been written yet.`,
    "",
    "## Capacity per day",
    "",
  ];
  if (input.diffs.length === 0) lines.push("Nothing to change.");
  else {
    lines.push(
      "| Team | Sprint | Person | Activity | Before | After |",
      "|---|---|---|---|---|---|",
    );
    for (const d of input.diffs) {
      for (const [a, v] of Object.entries(d.old.activities)) {
        lines.push(
          `| ${cell(input.team(d.teamId))} | ${cell(input.sprint(d.teamId, d.sprintId))} | ${cell(input.person(d.personId))} | ${a === "" ? "(none)" : cell(a)} | ${num(v)} ${from} | ${num(d.new.activities[a] ?? 0)} ${to} |`,
        );
      }
    }
  }
  lines.push("", "## Remaining Work", "");
  if (!input.remainingField)
    lines.push("The process has no Remaining Work field: no work item changes.");
  else if (input.tasks.length === 0) lines.push("Nothing to change.");
  else {
    lines.push("| ID | Title | Before | After |", "|---|---|---|---|");
    for (const t of input.tasks)
      lines.push(
        `| ${String(t.id)} | ${cell(t.title)} | ${num(t.from)} ${from} | ${num(t.to)} ${to} |`,
      );
  }
  return `${lines.join("\n")}\n`;
}
