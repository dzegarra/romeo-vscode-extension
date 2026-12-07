// The skill of a person and of an item (035/FR-011–FR-014). A person's skills are the Activities they have hours
// for; an item's skill comes from the ordered project rules, the first match wins. No activity, tag, state or
// process name is known here (constitution I). Pure.
import { pathIsUnder } from "../../sprints/paths";
import type { Availability } from "./availability";
import type { SkillRule } from "./settings";

export interface SkillItem {
  tags: readonly string[];
  areaPath?: string;
  title: string;
  fields: Readonly<Record<string, unknown>>;
}

export interface PersonSkills {
  teams: Set<string>;
  /** Team name to the activities with hours > 0 in it. */
  skills: Record<string, Set<string>>;
}

/** Per person: their teams and, in each, the activities they have hours for (an unnamed activity is not one). */
export function peopleSkills(availability: readonly Availability[]): Map<string, PersonSkills> {
  const members = new Map<string, PersonSkills>();
  for (const a of availability) {
    const m = members.get(a.person) ?? { teams: new Set<string>(), skills: {} };
    m.teams.add(a.team);
    const set = (m.skills[a.team] ??= new Set<string>());
    for (const [act, hours] of Object.entries(a.hours)) if (act !== "" && hours > 0) set.add(act);
    members.set(a.person, m);
  }
  return members;
}

const lower = (s: string): string => s.trim().toLowerCase();

/** The raw value a rule reads from an item and the name it gives, or undefined when it does not match. */
function named(item: SkillItem, rule: SkillRule): string | undefined {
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
 * The skill of an item: the first rule that matches and resolves to an allowed Activity wins (case ignored);
 * a rule that names an unknown activity gives no skill.
 */
export function skillOf(
  item: SkillItem,
  rules: readonly SkillRule[],
  activities: readonly string[],
): string | undefined {
  for (const rule of rules) {
    const name = named(item, rule);
    if (name !== undefined) return allowed(name, activities);
  }
  return undefined;
}

/** How many items no rule gives a skill. */
export const unmatchedCount = (
  items: readonly SkillItem[],
  rules: readonly SkillRule[],
  activities: readonly string[],
): number => items.filter((i) => skillOf(i, rules, activities) === undefined).length;
