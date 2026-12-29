// The Members capacity view's stories and tests (045 T010): two teams with different cadences (2 and 3 weeks), five
// people, "today" Thu Dec 10 and a release that ends Jan 29, as the approved board. Placeholder data.
import { parseDay, type Day } from "../../core/planner/dates.ts";
import type { TeamSprintRead } from "../../core/planner/people/memberEdits.ts";
import type { SharedData, SharedSprint } from "../plannerProtocol.ts";

const d = (iso: string): Day => parseDay(iso) as Day;

export const SHARED_TODAY = d("2026-12-10");
export const SHARED_RELEASE_END = d("2027-01-29");
export const SHARED_ACTIVITIES = [
  "Development",
  "Analysis",
  "Testing",
  "Documentation",
  "Deployment",
];
export const SHARED_NAMES: Record<string, string> = {
  you: "You",
  u2: "User 2",
  u3: "User 3",
  u4: "User 4",
  u5: "User 5",
  u6: "User 6",
  u7: "User 7",
  u9: "User 9",
};
const WEEK = ["monday", "tuesday", "wednesday", "thursday", "friday"];

const sprint = (
  team: "a" | "b",
  id: string,
  name: string,
  start: string,
  end: string,
): SharedSprint => ({
  teamId: team,
  teamName: team === "a" ? "Team A" : "Team B",
  sprintId: id,
  name,
  start: d(start),
  end: d(end),
  workingDays: WEEK,
});

const SPRINTS: SharedSprint[] = [
  sprint("a", "42", "Sprint 42", "2026-12-07", "2026-12-18"),
  sprint("a", "43", "Sprint 43", "2026-12-21", "2027-01-01"),
  sprint("a", "44", "Sprint 44", "2027-01-04", "2027-01-15"),
  sprint("a", "45", "Sprint 45", "2027-01-18", "2027-01-29"),
  sprint("a", "46", "Sprint 46", "2027-02-01", "2027-02-12"),
  sprint("b", "13", "Iteration 13", "2026-12-07", "2026-12-18"),
  sprint("b", "14", "Iteration 14", "2026-12-21", "2027-01-08"),
  sprint("b", "15", "Iteration 15", "2027-01-11", "2027-01-29"),
  sprint("b", "16", "Iteration 16", "2027-02-01", "2027-02-19"),
];

type Entry = { activities: Record<string, number>; daysOff?: { start: string; end: string }[] };
const read = (team: "a" | "b", sprintId: string, people: Record<string, Entry>): TeamSprintRead => {
  const s = SPRINTS.find((x) => x.teamId === team && x.sprintId === sprintId) as SharedSprint;
  return {
    teamId: team,
    sprintId,
    start: s.start,
    end: s.end,
    people: Object.fromEntries(
      Object.entries(people).map(([k, e]) => [
        k,
        { activities: e.activities, daysOff: e.daysOff ?? [] },
      ]),
    ),
  };
};

const XMAS = [{ start: "2026-12-24", end: "2027-01-01" }];
const DEV = (h: number) => ({ Development: h });

/** What the host's `sharedData` carries for the board's overview. */
export const SHARED_DATA: SharedData = {
  sprints: SPRINTS,
  capacities: [
    read("a", "42", {
      you: { activities: DEV(6) },
      u2: { activities: { Development: 3, Analysis: 2 } },
      u3: { activities: DEV(4) },
      u5: { activities: DEV(6) },
    }),
    read("a", "43", {
      you: { activities: DEV(6), daysOff: XMAS },
      u2: { activities: { Development: 3, Analysis: 2 } },
      u3: { activities: DEV(4) },
      u5: { activities: DEV(6) },
    }),
    read("a", "44", {
      you: { activities: DEV(6), daysOff: [{ start: "2027-01-11", end: "2027-01-15" }] },
      u2: { activities: { Development: 3, Analysis: 2 } },
      u3: { activities: DEV(4) },
      u5: { activities: DEV(6) },
    }),
    // User 3 and User 5 have no entry in Sprint 45: both carry a proposal there.
    read("a", "45", {
      you: { activities: DEV(6) },
      u2: { activities: { Development: 3, Analysis: 2 } },
    }),
    read("b", "13", {
      you: { activities: DEV(2) },
      u2: { activities: { Development: 2, Analysis: 1 } },
      u3: { activities: DEV(2) },
    }),
    read("b", "14", {
      you: { activities: DEV(2), daysOff: XMAS },
      u2: { activities: { Development: 2, Analysis: 1 } },
      u3: { activities: DEV(2) },
    }),
    read("b", "15", {
      you: { activities: DEV(2) },
      u2: { activities: { Development: 2, Analysis: 1 } },
    }),
  ],
  dailyTarget: 8,
  repeatModifier: "ctrl",
  teamDaysOff: [],
  members: {
    a: ["you", "u2", "u3", "u4", "u5"],
    b: ["you", "u2", "u3", "u4"],
  },
};

/** The data with a person's hours in a team sprint replaced (stories: over, cut). */
export function withHours(
  data: SharedData,
  personId: string,
  teamId: string,
  sprintId: string,
  activities: Record<string, number>,
): SharedData {
  return {
    ...data,
    capacities: data.capacities.map((c) =>
      c.teamId === teamId && c.sprintId === sprintId
        ? {
            ...c,
            people: {
              ...c.people,
              [personId]: { activities, daysOff: c.people[personId]?.daysOff ?? [] },
            },
          }
        : c,
    ),
  };
}

/**
 * The overview with the states of a header: User 5 over the target in Sprint 44 and cut in Sprint 45, User 3
 * under it (from the fixtures), User 4 with no hours at all (a hole).
 */
export const SHARED_BUSY: SharedData = withHours(
  withHours(SHARED_DATA, "u5", "a", "44", { Development: 9 }),
  "u5",
  "a",
  "45",
  { Development: 14, Testing: 4 },
);

/**
 * With a release-long Team C (060): its one sprint is the release iteration, begun two months before the others'
 * current sprint. User 6 has hours there; User 7 is a member with none.
 */
export const SHARED_KANBAN: SharedData = {
  ...SHARED_DATA,
  sprints: [
    ...SPRINTS,
    {
      teamId: "c",
      teamName: "Team C",
      sprintId: "r3",
      name: "Release 3",
      start: d("2026-10-05"),
      end: d("2027-01-29"),
      workingDays: WEEK,
      wholeRelease: true,
    },
  ],
  capacities: [
    ...SHARED_DATA.capacities,
    {
      teamId: "c",
      sprintId: "r3",
      start: d("2026-10-05"),
      end: d("2027-01-29"),
      people: { u6: { activities: { Development: 5, Testing: 1 }, daysOff: [] } },
    },
  ],
  members: { ...SHARED_DATA.members, c: ["u6", "u7"] },
};
