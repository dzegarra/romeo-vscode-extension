// The dialogs of the approved boards (040), for stories and tests: placeholder teams and iterations.
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import type {
  SiblingIteration,
  SprintContext,
  SprintDraft,
} from "../../../core/planner/sprintDrafts.ts";
import type { SprintDialogData } from "../../plannerProtocol.ts";

const d = (iso: string): Day => parseDay(iso) as Day;

export const RELEASE_PATH = "Project\\Release 1";

const DATES: [string, string][] = [
  ["2027-01-11", "2027-01-22"],
  ["2027-01-25", "2027-02-05"],
  ["2027-02-08", "2027-02-19"],
];

interface Group {
  teams: string[];
  /** One name per draft. */
  names: string[];
  /** Under the release; none: the release itself. */
  under?: string;
  /** The last sprint it follows. */
  after?: string;
}

const drafts = (groups: Group[], dates: [string, string][] = DATES): SprintDraft[] =>
  dates.map(([start, end], k) => ({
    ...(start ? { start: d(start) } : {}),
    ...(end ? { end: d(end) } : {}),
    iterations: groups.map((g) => {
      const parent = g.under ? `${RELEASE_PATH}\\${g.under}` : RELEASE_PATH;
      return {
        name: g.names[k] ?? "",
        parent,
        teams: g.teams,
        after: `${parent}\\${g.after ?? "Sprint 7"}`,
      };
    }),
  }));

const context = (labels: string[], over: Partial<SprintContext> = {}): SprintContext => ({
  siblings: [],
  usual: { start: 1, end: 5 },
  previousEnd: d("2027-01-08"),
  previousLabel: "Sprint 7",
  labels,
  others: [],
  workingDays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  ...over,
});

const data = (
  list: SprintDraft[],
  ctx: SprintContext,
  over: Partial<SprintDialogData> = {},
): SprintDialogData => ({
  cadence: "2w",
  from: d("2027-01-11"),
  drafts: list,
  count: 1,
  min: 1,
  context: ctx,
  ...over,
});

const AB = ["Team A", "Team B"];
const SPRINTS = ["Sprint 8", "Sprint 9", "Sprint 10"];
const shared = drafts([{ teams: AB, names: SPRINTS }]);
const existing: SiblingIteration = {
  parent: RELEASE_PATH,
  name: "Sprint 8",
  id: "existing",
  start: d("2027-01-11"),
  end: d("2027-01-22"),
};

/** One sprint, one shared iteration. */
export const ONE = data(shared, context(SPRINTS));

/** Two sprints, each team its own iterations under its own parent. */
export const OWN = data(
  drafts([
    {
      teams: ["Team A"],
      names: ["A Sprint 8", "A Sprint 9", "A Sprint 10"],
      under: "Team A",
    },
    {
      teams: ["Team B"],
      names: ["B Sprint 13", "B Sprint 14", "B Sprint 15"],
      under: "Team B",
    },
  ]),
  context(["", "", ""]),
  { count: 2 },
);

/** The last sprint has no number to raise: no name to suggest. */
export const NO_NAME = data(
  drafts([{ teams: AB, names: [], after: "March A" }]),
  context(["", "", ""], { previousLabel: "March A" }),
);

/** The first iteration is already in the project with the dialog's dates. */
export const EXISTS = data(shared, context(SPRINTS, { siblings: [existing] }), { count: 2 });

/** Another weekday, a gap before, and another sprint of a team. */
export const WARNINGS = data(
  drafts([{ teams: AB, names: SPRINTS }], [["2027-01-13", "2027-01-22"], ...DATES.slice(1)]),
  context(SPRINTS, {
    others: [{ team: "Team B", label: "Hotfix 3", start: d("2027-01-18"), end: d("2027-01-22") }],
  }),
);

/** Every kind of block. The empty name has to be left once (the story does) to show its error. */
export const BLOCKS = data(
  drafts(
    [
      { teams: ["Team A"], names: ["Sprint 8", "Sprint 9?", "Sprint 10"] },
      { teams: ["Team B"], names: ["", "B Sprint 14", "Sprint 10"] },
    ],
    [["2027-01-11", "2027-01-08"], ["2027-01-25", ""], DATES[2] as [string, string]],
  ),
  context(["", "", ""], {
    siblings: [{ ...existing, start: d("2027-01-18"), end: d("2027-01-29") }],
  }),
  { count: 3 },
);

/** Opened by a drop that needs Sprint 8 and Sprint 9, then one more added. */
export const FOR_MOVE = data(shared, context(SPRINTS), { count: 3, min: 2, forMove: true });

/** Eight teams: two iterations per sprint, the second under another parent. */
export const MANY_TEAMS = data(
  drafts(
    [
      { teams: ["A", "B", "C", "D", "E", "F"].map((t) => `Team ${t}`), names: SPRINTS },
      { teams: ["Team G", "Team H"], names: SPRINTS, under: "Mobile" },
    ],
    DATES,
  ),
  context(SPRINTS),
  { count: 2 },
);
