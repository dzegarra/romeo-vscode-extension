// The activity of a person and of an item (035/FR-011–FR-014). A person's activities are the Activities they have hours
// for; an item's activity comes from the ordered project rules, the first match wins. No activity, tag, state or
// process name is known here (constitution I). Pure.
import { pathIsUnder } from "../../sprints/paths";
import type { Availability } from "./availability";
import type { ActivityRule } from "./settings";

export interface ActivityItem {
  tags: readonly string[];
  areaPath?: string;
  title: string;
  fields: Readonly<Record<string, unknown>>;
}

export interface PersonActivities {
  teams: Set<string>;
  /** Team name to the activities with hours > 0 in it. */
  activities: Record<string, Set<string>>;
}

/** Per person: their teams and, in each, the activities they have hours for (an unnamed activity is not one). */
export function peopleActivities(
  availability: readonly Availability[],
): Map<string, PersonActivities> {
  const members = new Map<string, PersonActivities>();
  for (const a of availability) {
    const m = members.get(a.person) ?? { teams: new Set<string>(), activities: {} };
    m.teams.add(a.team);
    const set = (m.activities[a.team] ??= new Set<string>());
    for (const [act, hours] of Object.entries(a.hours)) if (act !== "" && hours > 0) set.add(act);
    members.set(a.person, m);
  }
  return members;
}

const lower = (s: string): string => s.trim().toLowerCase();

/** The raw value a rule reads from an item and the name it gives, or undefined when it does not match. */
function named(item: ActivityItem, rule: ActivityRule): string | undefined {
  const value = rule.value;
  switch (rule.source) {
    case "tag": {
      const hit = item.tags.some((t) => lower(t) === lower(value));
      return hit ? (rule.activity ?? value) : undefined;
    }
    case "tagPrefix": {
      const prefix = lower(value);
      const tag = item.tags.find((t) => lower(t).startsWith(prefix));
      if (tag === undefined) return undefined;
      return rule.activity ?? tag.trim().slice(prefix.length).trim();
    }
    case "area":
      return item.areaPath && pathIsUnder(item.areaPath, value, true)
        ? (rule.activity ?? value)
        : undefined;
    case "field": {
      const raw = rule.field ? item.fields[rule.field] : undefined;
      const text = typeof raw === "string" || typeof raw === "number" ? String(raw) : undefined;
      return text !== undefined && lower(text) === lower(value)
        ? (rule.activity ?? text)
        : undefined;
    }
    case "title": {
      let match: RegExpExecArray | null;
      try {
        match = new RegExp(value).exec(item.title);
      } catch {
        return undefined;
      }
      if (!match) return undefined;
      return match[1] ?? rule.activity ?? match[0];
    }
  }
}

/** The allowed activity a name stands for, case ignored; none when it is not one. */
const allowed = (name: string, activities: readonly string[]): string | undefined => {
  const key = lower(name);
  return key ? activities.find((a) => lower(a) === key) : undefined;
};

/**
 * The activity of an item: the first rule that matches and resolves to an allowed Activity wins (case ignored);
 * a rule that names an unknown activity gives no activity.
 */
export function activityOf(
  item: ActivityItem,
  rules: readonly ActivityRule[],
  activities: readonly string[],
): string | undefined {
  for (const rule of rules) {
    const name = named(item, rule);
    if (name !== undefined) return allowed(name, activities);
  }
  return undefined;
}

/** How many items no rule gives an activity. */
export const unmatchedCount = (
  items: readonly ActivityItem[],
  rules: readonly ActivityRule[],
  activities: readonly string[],
): number => items.filter((i) => activityOf(i, rules, activities) === undefined).length;
