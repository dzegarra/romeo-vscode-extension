// Shared capacity writes (051/FR-010, FR-011, FR-016): which Team Sprint capacities an edit touches (one fresh
// read each) and which people changed in Azure DevOps since the screen read them (not written). Pure.
import { dayToIso } from "../dates";
import { expandRanges } from "../../team/daysOff";
import {
  sameHours,
  sprintKey,
  type CapacityPerson,
  type EditSprint,
  type SharedEdits,
} from "./memberEdits";
import { takesPartIn, type SprintPeople } from "./participation";

/** "person|teamId|sprintId". */
export type WriteKey = string;

/** What the screen held: person → "teamId/sprintId" → their entry, for every person and sprint an edit touches. */
export interface SharedBase {
  [person: string]: { [sprintKey: string]: CapacityPerson };
}

const dayKey = (p: CapacityPerson | undefined, s: EditSprint): string =>
  expandRanges(p?.daysOff ?? [], {
    start: dayToIso(s.start),
    finish: dayToIso(s.end),
  }).join();

/** The sprints (in the order given) the edits write: hour keys, sprints a changed days-off range crosses, join/leave. */
export function touchedSprints(
  edits: SharedEdits,
  sprints: readonly EditSprint[],
  base: SharedBase,
): EditSprint[] {
  const touched = new Set<string>();
  for (const bySprint of Object.values(edits.hours)) {
    for (const k of Object.keys(bySprint)) touched.add(k);
  }
  for (const [person, ranges] of Object.entries(edits.daysOff)) {
    for (const s of sprints) {
      const k = sprintKey(s);
      // The host sends sprints with no people: the screen's held entry says whether the person takes part.
      const held = base[person]?.[k] ?? s.people[person];
      if (!held || !takesPartIn({ [person]: held }, person)) continue;
      const next = { activities: {}, daysOff: ranges };
      if (dayKey(held, s) !== dayKey(next, s)) touched.add(k);
    }
  }
  // A copied range (045/FR-011): the sprints it crosses where the person lacks one of its days, past ones too.
  for (const [person, ranges] of Object.entries(edits.copyDaysOff ?? {})) {
    for (const s of sprints) {
      const held = base[person]?.[sprintKey(s)] ?? s.people[person];
      if (!held || !takesPartIn({ [person]: held }, person)) continue;
      const have = new Set(dayKey(held, s).split(","));
      const days = dayKey({ activities: {}, daysOff: ranges }, s);
      if (days !== "" && days.split(",").some((d) => !have.has(d))) touched.add(sprintKey(s));
    }
  }
  for (const e of [...edits.join, ...edits.leave]) {
    const team = sprints.filter((s) => s.teamId === e.teamId).sort((a, b) => a.start - b.start);
    const from = team.findIndex((s) => s.sprintId === e.fromSprintId);
    if (from < 0) continue;
    const only = "onlyThis" in e && e.onlyThis === true;
    for (const s of only ? team.slice(from, from + 1) : team.slice(from)) touched.add(sprintKey(s));
  }
  return sprints.filter((s) => touched.has(sprintKey(s)));
}

/** People (keys) of `base` in a sprint whose fresh values differ from the ones the screen held. */
export function baseConflicts(
  fresh: SprintPeople,
  base: SharedBase,
  sprintKeyOf: string,
): string[] {
  const out: string[] = [];
  for (const [person, bySprint] of Object.entries(base)) {
    const held = bySprint[sprintKeyOf];
    if (!held) continue;
    const now = fresh[person];
    const sameDays = expandRanges(held.daysOff).join() === expandRanges(now?.daysOff ?? []).join();
    if (!(sameDays && sameHours(held.activities, now?.activities))) out.push(person);
  }
  return out;
}
