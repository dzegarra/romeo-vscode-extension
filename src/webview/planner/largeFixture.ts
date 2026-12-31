// A large, generated Capacity planner model (056/FR-001): 5 teams, 30 people (some in two teams), 5,000 plan items,
// several sprints per team, activities, capacities, days off and remaining work, in the shapes the host sends. Seeded,
// so browser tests and the story draw the same board. Names are generated through the process model's levels and
// types, not one process's. Used by tests and a story, never by the shipped extension.
import { dayToIso, parseDay, type Day } from "../../core/planner/dates.ts";
import type { Availability } from "../../core/planner/people/availability.ts";
import type { TeamSprintRead } from "../../core/planner/people/memberEdits.ts";
import type {
  Cadence,
  CapacityData,
  PlanItem,
  PlanOptionValues,
  PlanType,
  PlannerHostMessage,
  PlannerModel,
  SharedData,
  SharedSprint,
} from "../plannerProtocol.ts";

export type PlanMessage = Extract<PlannerHostMessage, { type: "model" }> & { model: PlannerModel };
export type CapacityMessage = Extract<PlannerHostMessage, { type: "capacity" }>;

export const LARGE_TEAMS = 5;
export const LARGE_PEOPLE = 30;
export const LARGE_ITEMS = 5000;
export const LARGE_SPRINTS = 6;
export const LARGE_ACTIVITIES = ["Activity 1", "Activity 2", "Activity 3", "Activity 4"];

const GROUPS_PER_TEAM = 4;
const CARDS_PER_GROUP = 10;
const SPRINT_DAYS = 14;
const FIRST_DAY = parseDay("2026-11-30") as Day;
const WORKING_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];

/** mulberry32: a small seeded generator; the same seed gives the same sequence. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const levelDefs = [
  { id: "lvl.req", name: "Level 1 items", rank: 2, types: ["Type 1"] },
  { id: "lvl.card", name: "Level 2 items", rank: 3, types: ["Type 2"] },
  { id: "lvl.group", name: "Level 3 items", rank: 4, types: ["Type 3"] },
];
const TYPES: PlanType[] = [
  { name: "Type 1", color: "009CCC", icon: "icon_book" },
  { name: "Type 2", color: "773B93", icon: "icon_trophy" },
  { name: "Type 3", color: "FF7B00", icon: "icon_crown" },
  { name: "Type 4", color: "CC293D", icon: "icon_insect" },
];
const CATEGORIES = ["Proposed", "InProgress", "Completed"] as const;
const TONES = { Proposed: "new", InProgress: "committed", Completed: "done" } as const;

export const LARGE_OPTIONS: PlanOptionValues = {
  colourByEpic: true,
  hideTitlePrefixes: false,
  refreshOnReturn: true,
  genericLinks: false,
  filterArrows: "resting",
};

export function largeCapacityFixture(seed = 1): {
  plan: PlanMessage;
  capacity: CapacityMessage;
  shared: SharedData;
} {
  const rnd = prng(seed);
  const int = (n: number): number => Math.floor(rnd() * n);

  const teams = Array.from({ length: LARGE_TEAMS }, (_, t) => `Team ${t + 1}`);
  const people = Array.from({ length: LARGE_PEOPLE }, (_, p) => ({
    key: `p${String(p + 1).padStart(2, "0")}`,
    name: `Person ${p + 1}`,
    // The photo key: a graph descriptor, never the person key (016).
    photo: `aad.photo${p + 1}`,
  }));
  // Person p is in team p % 5; the first eight also in the next team.
  const membersOf = teams.map((_, t) =>
    people.filter((_, p) => p % LARGE_TEAMS === t || (p < 8 && (p + 1) % LARGE_TEAMS === t)),
  );

  const cadences: Cadence[] = teams.map((team, t) => ({
    key: `c${t + 1}`,
    teams: [team],
    sprints: Array.from({ length: LARGE_SPRINTS }, (_, i) => {
      const start = FIRST_DAY + i * SPRINT_DAYS + (t % 2) * 7;
      const name = `${team} Sprint ${i + 1}`;
      return {
        name,
        start,
        end: start + SPRINT_DAYS - 3,
        teamPaths: { [team]: `Project\\${name}` },
      };
    }),
  }));
  const sprintPath = (t: number, i: number): string => `Project\\${teams[t]} Sprint ${i + 1}`;

  // Plan items: groups, cards, then requirements (and a few bugs) until the count is reached.
  const items: PlanItem[] = [];
  let id = 1000;
  const add = (item: Omit<PlanItem, "id" | "rev" | "badges" | "tone">): PlanItem => {
    id++;
    const full: PlanItem = {
      id,
      rev: id,
      badges: [],
      tone: TONES[item.category as "Proposed"],
      ...item,
    };
    items.push(full);
    return full;
  };
  const cardIds: { id: number; team: number }[] = [];
  teams.forEach((team, t) => {
    for (let g = 0; g < GROUPS_PER_TEAM; g++) {
      const group = add({
        title: `${team} group ${g + 1}`,
        type: "Type 3",
        category: "InProgress",
        level: "group",
        lane: team,
        iterationPath: sprintPath(t, 0),
      });
      for (let c = 0; c < CARDS_PER_GROUP; c++) {
        const card = add({
          title: `${team} card ${g + 1}.${c + 1}`,
          type: "Type 2",
          category: "InProgress",
          level: "card",
          lane: team,
          iterationPath: sprintPath(t, c % LARGE_SPRINTS),
          parentId: group.id,
        });
        cardIds.push({ id: card.id, team: t });
      }
    }
  });
  const requirements: PlanItem[] = [];
  for (let n = 0; items.length < LARGE_ITEMS; n++) {
    const parent = cardIds[n % cardIds.length] as { id: number; team: number };
    const owner = membersOf[parent.team] as typeof people;
    const person = owner[int(owner.length)] as (typeof people)[number];
    const category = CATEGORIES[int(CATEGORIES.length)] as (typeof CATEGORIES)[number];
    const bug = n % 9 === 0;
    const item = add({
      title: `${teams[parent.team]} ${bug ? "bug" : "story"} ${n + 1}`,
      type: bug ? "Type 4" : "Type 1",
      category,
      level: bug ? "bug" : "requirement",
      lane: teams[parent.team] as string,
      iterationPath: sprintPath(parent.team, int(LARGE_SPRINTS)),
      parentId: parent.id,
      effort: 1 + int(8),
      ...(int(10) < 9 ? { assignee: person } : {}),
    });
    requirements.push(item);
  }

  // Capacity: hours per person, team sprint and activity; days off; remaining work of the tasks under each item.
  const availability: Availability[] = [];
  const sharedCapacities: TeamSprintRead[] = [];
  const sharedSprints: SharedSprint[] = [];
  const teamDaysOff: SharedData["teamDaysOff"] = [];
  teams.forEach((team, t) => {
    cadences[t]?.sprints.forEach((sprint, i) => {
      const sprintId = String(i + 1);
      sharedSprints.push({
        teamId: `t${t + 1}`,
        teamName: team,
        sprintId,
        name: sprint.name,
        start: sprint.start,
        end: sprint.end,
        workingDays: WORKING_DAYS,
      });
      const entry: TeamSprintRead["people"] = {};
      for (const person of membersOf[t] as typeof people) {
        const activities: Record<string, number> = {};
        for (const a of LARGE_ACTIVITIES) if (int(3) > 0) activities[a] = 1 + int(4);
        const off =
          int(5) === 0
            ? [
                {
                  start: dayToIso(sprint.start + 3 + int(4)),
                  end: dayToIso(sprint.start + 7 + int(3)),
                },
              ]
            : [];
        entry[person.key] = { activities, daysOff: off };
        availability.push({
          person: person.key,
          team,
          sprint: sprintPath(t, i),
          hours: Object.fromEntries(Object.entries(activities).map(([a, h]) => [a, h * 8])),
          daysOff: off,
        });
      }
      sharedCapacities.push({
        teamId: `t${t + 1}`,
        sprintId,
        start: sprint.start,
        end: sprint.end,
        people: entry,
      });
      if (i % 3 === 0)
        teamDaysOff.push({
          teamId: `t${t + 1}`,
          sprintId,
          days: [{ start: dayToIso(sprint.end - 1), end: dayToIso(sprint.end) }],
        });
    });
  });

  const loads: CapacityData["loads"] = requirements.map((r, n) => ({
    team: r.lane as string,
    sprint: r.iterationPath,
    item: {
      id: 100000 + n,
      ...(r.assignee ? { assignee: r.assignee.key } : {}),
      activity: LARGE_ACTIVITIES[int(LARGE_ACTIVITIES.length)] as string,
      amount: 1 + int(12),
      category: r.category === "Unknown" ? "Proposed" : r.category,
    },
  }));

  const conversion = { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 } as const;
  const settings = { conversion, activityRules: [], mode: "taskHours" } as const;
  const capacity: CapacityMessage = {
    type: "capacity",
    mode: "taskHours",
    conversion,
    availability,
    loads,
    velocity: [],
    activities: LARGE_ACTIVITIES,
    people,
    taskHoursAvailable: true,
    requirementType: "Type 1",
    settings: { ...settings, activityRules: [] },
    projectKey: "example-org/Project",
  };

  const plan: PlanMessage = {
    type: "model",
    seq: 0,
    model: {
      plan: {
        release: { kind: "node", path: "Project\\Release 1" },
        levels: {
          requirement: levelDefs[0] as (typeof levelDefs)[number],
          card: levelDefs[1] as (typeof levelDefs)[number],
          group: levelDefs[2] as (typeof levelDefs)[number],
          portfolio: [],
        },
        cadences,
        items,
        types: TYPES,
      },
      footer: `Release 1 · ${items.length} items · ${teams.join(", ")}`,
      releaseLabel: "Release 1",
      options: LARGE_OPTIONS,
    },
  };

  const shared: SharedData = {
    capacities: sharedCapacities,
    sprints: sharedSprints,
    teamDaysOff,
    members: Object.fromEntries(membersOf.map((m, t) => [`t${t + 1}`, m.map((p) => p.key)])),
    names: Object.fromEntries(people.map((p) => [p.key, p.name])),
    dailyTarget: 8,
    repeatModifier: "ctrl",
  };
  return { plan, capacity, shared };
}
