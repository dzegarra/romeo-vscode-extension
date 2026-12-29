import { BoardCorner } from "../BoardCorner/BoardCorner.tsx";
import { useEffect, useRef, type ReactElement, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { T } from "../../../../design/data.ts";
import type { Cadence } from "../../../core/planner/cadences.ts";
import { parseDay } from "../../../core/planner/dates.ts";
import { componentDocs } from "../storyFrames.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import type { LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import {
  PeopleBoard,
  type PeopleBoardLabels,
  type PeopleBoardProps,
  type PeopleCellModel,
  type PeopleGroupModel,
  type PeopleLaneModel,
} from "./PeopleBoard.tsx";

const meta = {
  title: "Layout/PeopleBoard",
  component: PeopleBoard,
  decorators: [
    (Story) => (
      <div style={{ width: 760, overflowX: "auto" }}>
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
} satisfies Meta<typeof PeopleBoard>;
export default meta;
type Story = StoryObj<typeof meta>;

const labels: PeopleBoardLabels = {
  more: (count, over) => `+${String(count)} more${over ? ` · ${over} over` : ""}`,
  moreTip: "Opens the whole row: every item of this person in every sprint",
  showMore: "Show more",
  showLess: "Show less",
  loading: "Loading the people",
};
const columns = [
  { key: "s41", label: "Sprint 41" },
  { key: "s42", label: "Sprint 42" },
  { key: "s43", label: "Sprint 43" },
];

const item = (id: number, title: string, who?: string): PlanItemModel => ({
  level: "requirement",
  id,
  title,
  type: T.Pbi,
  category: "InProgress",
  hue: "var(--team-0)",
  tone: "committed",
  badges: [],
  activity: "FE",
  effort: "3d",
  ...(who ? { who } : {}),
});
const cards = (from: number, count: number, who?: string): PlanItemModel[] =>
  Array.from({ length: count }, (_, i) => item(from + i, `Item ${String(from + i)}`, who));

const under: LoadMeterModel = { planned: 6, capacity: 8 };
const over: LoadMeterModel = { planned: 11.5, inProgress: 4, capacity: 8 };
const cell = (col: number, meter: LoadMeterModel | undefined, items: PlanItemModel[]) =>
  ({ col, ...(meter ? { meter } : {}), items }) satisfies PeopleCellModel;

const person = (
  key: string,
  name: string,
  cells: PeopleCellModel[],
  open = false,
): PeopleLaneModel => ({
  key,
  open,
  cells,
  label: {
    name,
    lead: <Avatar name={name} size="sm" card={false} />,
    sub: "FE · 100%",
    teams: ["Team Alpha"],
  },
});
const pool: PeopleLaneModel = {
  key: "pool|FE",
  open: false,
  pool: true,
  label: {
    name: "FE pool",
    lines: [{ text: "unassigned placeholders" }, { text: "free FE days of everyone with it" }],
  },
  cells: [cell(0, { planned: 2, capacity: 12 }, cards(900, 1))],
};

const group = (lanes: PeopleLaneModel[], extra: Partial<PeopleGroupModel> = {}) =>
  ({ key: "g", name: "FRONTEND", sub: "people with the FE activity", lanes, ...extra }) as const;

const rows = (open: boolean) => [
  person(
    "u2",
    "User 2",
    [
      cell(0, under, cards(100, 2, "User 2")),
      cell(1, over, cards(110, 5, "User 2")),
      cell(2, { planned: 3, capacity: 0, estimated: true }, cards(120, 1, "User 2")),
    ],
    open,
  ),
  person("u3", "User 3", [cell(0, { planned: 4, capacity: 8, daysOff: "Off on Dec 3" }, [])]),
];

export const Default: Story = {
  args: { columns, groups: [group([...rows(false), pool])], labels },
};
/** Compact rows: 24 px cards with the title alone, one-line row labels. */
export const Compact: Story = {
  args: {
    columns,
    groups: [group([...rows(false), pool])],
    labels,
    density: "compact",
    onToggleRow: () => undefined,
    onOpen: () => undefined,
  },
};
export const Loading: Story = { args: { columns, groups: [], labels, loading: true } };
export const EmptyRelease: Story = {
  args: {
    columns,
    groups: [],
    labels,
    note: { kind: "empty", title: "Nothing in this release", text: "No requirement has a sprint." },
  },
};
export const NoMode: Story = {
  args: {
    columns,
    groups: [],
    labels,
    note: {
      kind: "noMode",
      title: "Capacity is off",
      text: "Choose how capacity is counted in the settings.",
    },
  },
};
export const OpenRows: Story = {
  args: { columns, groups: [group(rows(true))], labels },
};
export const Everyone: Story = {
  args: {
    columns,
    labels,
    groups: [
      group(rows(false)),
      {
        key: "none",
        name: "No activity",
        sub: "2 people",
        rest: true,
        fold: "none",
        info: {
          title: "What is No activity?",
          parts: [
            {
              why: "These people are on Team A's capacity, or have work assigned in it, but have no hours in any activity in the current and upcoming sprints of this release.",
              fix: "Give them hours in an activity in Members capacity and save the changes. If they don't work with this team, use Remove user there and reassign their work.",
            },
            {
              why: "The No activity pool holds the unassigned items that match no activity rule.",
              fix: "Add or change the activity rules in View options.",
            },
          ],
        },
        lanes: [
          person("u4", "User 4", [cell(0, undefined, [])]),
          person("u5", "User 5", [cell(1, undefined, [])]),
        ],
      },
    ],
  },
};
/** The info card of the No activity group, open. */
export const GroupInfoOpen: Story = {
  args: Everyone.args!,
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('[aria-label="What is No activity?"]')?.click();
  },
};
const bar = (x: number, planned: number): NonNullable<PeopleGroupModel["meters"]>[number] => ({
  key: String(x),
  x,
  w: 180,
  meter: { planned, capacity: 40, unit: "h" },
});

/** An activity group that folds (051/FR-001): a click anywhere in the header row, Enter or Space on its label. */
export const UnfoldedActivity: Story = {
  args: {
    columns,
    labels,
    groups: [
      group(rows(false), {
        sub: "2",
        fold: "g1",
        meters: [bar(0, 22), bar(180, 38)],
      }),
    ],
  },
};

/** Folded: its header row only (name, count, bars); the board draws none of its lanes. */
export const FoldedActivity: Story = {
  args: {
    columns,
    labels,
    folds: { g2: true },
    groups: [
      group(rows(false), { sub: "2", fold: "g1" }),
      group(rows(false), {
        key: "g2",
        name: "TESTING",
        sub: "2",
        fold: "g2",
        meters: [bar(0, 22), bar(180, 38)],
      }),
      group([], { key: "g3", name: "DESIGN", sub: "0", fold: null }),
    ],
  },
};

/** A folded person (By person, 051/FR-002): the section header with its thick meters, no team lanes. */
export const FoldedPerson: Story = {
  args: {
    columns,
    labels,
    folds: { you: true },
    groups: [
      group(rows(false), {
        key: "person|you",
        section: true,
        name: "You",
        sub: "2 teams",
        fold: "you",
        meters: [bar(0, 22), bar(180, 38)],
      }),
      group(rows(false), {
        key: "person|u2",
        section: true,
        name: "User 2",
        sub: "1 team",
        fold: "u2",
        meters: [bar(0, 30)],
      }),
    ],
  },
};

/** Capacity Off: cells carry cards and no meter. */
export const NoMeters: Story = {
  args: {
    columns,
    labels,
    groups: [group([person("u2", "User 2", [cell(0, undefined, cards(100, 3, "User 2"))])])],
  },
};
/** The hook-in point of the arrows: a layer over the cards. */
export const ArrowHook: Story = {
  args: {
    columns,
    labels,
    groups: [group(rows(false))],
    overlay: ({ boxes }) => (
      <div data-boxes={boxes.size} style={{ position: "absolute", inset: 0 }} />
    ),
  },
};

/** 035/FR-015: a PBI in the hand over Bo's lane: the lane dashed, the words in the sprint under the pointer. */
export const DropOver: Story = {
  args: {
    columns,
    labels,
    groups: [group([...rows(false), pool])],
    dragging: {
      id: 100,
      drop: { lane: "u3", col: 0, refused: false, label: "Give to User 3 \u00b7 Sprint 6" },
    },
  },
};
/** Refused: the lane in red with the reason. */
export const DropRefused: Story = {
  args: {
    columns,
    labels,
    groups: [group([...rows(false), pool])],
    dragging: {
      id: 100,
      drop: { lane: "pool|FE", col: 0, refused: true, label: "Only FE items." },
    },
  },
};

const START = parseDay("2026-11-02") ?? 0;
/** The sprints of a two-week cadence from `START`, one per name; the second is the current one. */
const cadence = (teams: string[], names: readonly string[]): Cadence => ({
  key: names.join("|"),
  teams,
  sprints: names.map((label, i) => ({
    start: START + 14 * i,
    end: START + 14 * i + 11,
    label,
    members: [],
  })),
});
const SPRINT_NAMES = ["Sprint 41", "Sprint 42", "Sprint 43"];
/** The Release planner's header: months and today's chip in the date row, the Now line down the lanes (today in Sprint 42), Sprint 41 is past. */
export const TimelineHeader: Story = {
  args: {
    columns,
    colW: 180,
    corner: <BoardCorner canFold canUnfold canToday />,
    cadences: [cadence(["Team Alpha"], SPRINT_NAMES)],
    dates: { start: START, end: START + 41, today: START + 17 },
    groups: [
      group([
        person("u2", "User 2", [
          cell(
            0,
            { planned: 5, done: 6, inProgress: 2, capacity: 0, past: true },
            cards(100, 3, "User 2"),
          ),
          cell(1, under, cards(110, 2, "User 2")),
          cell(2, over, cards(120, 1, "User 2")),
        ]),
      ]),
    ],
    labels,
  },
};

/** By person with a long name in a wider, resizable label column: the name is cropped, the caret stays at the right. */
export const LongNameWideColumn: Story = {
  args: {
    ...TimelineHeader.args,
    labelWidth: 280,
    onLabelWidth: () => undefined,
    groups: [
      group([person("u2", "User 2", [cell(0, under, cards(100, 2, "User 2"))])], {
        key: "person|long",
        section: true,
        name: "Bartholomew Maximilian Featherstonehaugh-Cholmondeley",
        sub: "2 teams",
        fold: "long",
        meters: [bar(0, 30)],
      }),
    ],
  },
};

// The team column (051/FR-006): By team, a cell left of the labels per team, its first row the Team sprints line.
const teamArgs = {
  columns,
  colW: 180,
  teamColumn: true,
  corner: <BoardCorner canFold canUnfold={false} canToday />,
  cadences: [cadence(["Team Alpha"], SPRINT_NAMES)],
  dates: { start: START, end: START + 41, today: START + 17 },
  labels,
  folds: {},
  onToggleFold: () => undefined,
} satisfies Partial<PeopleBoardProps>;
const startsOf = (
  names: readonly string[],
  withPeople: boolean,
): NonNullable<PeopleGroupModel["starts"]> =>
  names.map((label, i) => ({
    key: String(i),
    x: i * 180,
    w: 180,
    label,
    ...(i === 1 ? { note: "7 days left", noteTitle: "7 of 10 working days left" } : {}),
    ...(withPeople
      ? {
          people: {
            model: {
              team: "Team Alpha",
              sprint: label,
              taking: [{ key: "u2", name: "User 2", hours: "6 h/day" }],
              notTaking: [],
              outside: 0,
            },
          },
        }
      : {}),
  }));
const team = (
  name: string,
  sub: string,
  starts: PeopleGroupModel["starts"],
  lanes: PeopleLaneModel[],
): PeopleGroupModel => ({
  key: `team|${name}`,
  section: true,
  name,
  sub,
  fold: `team|${name}`,
  ...(starts ? { starts } : {}),
  lanes,
});
const activity = (key: string, name: string, lanes: PeopleLaneModel[]): PeopleGroupModel => ({
  key,
  name,
  fold: null,
  lanes,
  meters: [0, 1, 2].map((i) => bar(i * 180, 6 + i * 2)),
});
const people = (from: number, n: number): PeopleLaneModel[] =>
  Array.from({ length: n }, (_, i) =>
    person(`p${String(from + i)}`, `User ${String(from + i)}`, [
      cell(0, under, cards(from * 10 + i * 3, 2)),
      cell(1, over, cards(from * 10 + i * 3 + 100, 1)),
      cell(2, { planned: 3, capacity: 8 }, []),
    ]),
  );
const wrap = (Story: () => ReactElement) => (
  <div style={{ width: 760, height: 520, overflow: "auto" }}>
    <Story />
  </div>
);

/** Scrolled down the first team, so the next team is pushing its cell out. */
function ScrolledBox({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  // After layout, a frame later: the board has its rows by then.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (box.current) box.current.scrollTop = 400;
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div ref={box} style={{ width: 760, height: 520, overflow: "auto" }}>
      {children}
    </div>
  );
}
const wrapScrolled = (Story: () => ReactElement) => (
  <ScrolledBox>
    <Story />
  </ScrolledBox>
);

/** A tall team: the cell's content stays under the axis while the rows scroll; the next team pushes it out. */
export const TeamColumnTall: Story = {
  decorators: [wrapScrolled],
  args: {
    ...teamArgs,
    groups: [
      team(
        "Platform Engineering and Delivery",
        "6 people",
        startsOf(["Sprint 41", "Sprint 42", "Sprint 43"], true),
        [],
      ),
      activity("a1", "Development", people(2, 3)),
      activity("a2", "Testing", people(8, 1)),
      team("Team Beta", "2 people", startsOf(["Sprint 41", "Sprint 42", "Sprint 43"], true), []),
      activity("b1", "Development", people(12, 2)),
    ],
  },
};

/** Capacity Off: the cell spans the people; the Team sprints line has no people count. */
export const TeamColumnCapacityOff: Story = {
  decorators: [wrap],
  args: {
    ...teamArgs,
    groups: [
      team("Team Alpha", "3 people", startsOf(["Sprint 41", "Sprint 42", "Sprint 43"], false), [
        {
          ...person("u2", "User 2", [cell(0, undefined, cards(100, 2, "User 2"))]),
          label: {
            name: "User 2",
            sub: "FE · 100% · shared with the Platform team until the end of the long migration project",
            teams: ["Team Alpha"],
          },
        },
        person("u3", "User 3", [cell(1, undefined, cards(110, 1, "User 3"))]),
      ]),
    ],
  },
};

/** A folded team: its chevron points right and its people are not drawn. */
export const TeamColumnFolded: Story = {
  decorators: [wrap],
  args: {
    ...teamArgs,
    folds: { "team|Team Beta": true },
    groups: [
      team("Team Alpha", "2 people", startsOf(["Sprint 41", "Sprint 42", "Sprint 43"], true), [
        person("u2", "User 2", [cell(0, under, cards(100, 2, "User 2"))]),
      ]),
      team("Team Beta", "2 people", startsOf(["Sprint 41", "Sprint 42", "Sprint 43"], true), [
        person("u3", "User 3", [cell(1, undefined, cards(110, 1, "User 3"))]),
      ]),
    ],
  },
};

/** A short team: the badge and the count on one line. */
export const TeamColumnShort: Story = {
  decorators: [wrap],
  args: {
    ...teamArgs,
    groups: [
      team("Team Alpha", "1 person", startsOf(["Sprint 41", "Sprint 42", "Sprint 43"], true), []),
    ],
  },
};

/** Long sprint names end in an ellipsis before the days left and the people count, in the line and in the axis. */
export const TeamColumnLongSprintName: Story = {
  decorators: [wrap],
  args: {
    ...teamArgs,
    cadences: [
      cadence(
        ["Team Alpha"],
        SPRINT_NAMES.map((n) => `${n} of the long migration project`),
      ),
    ],
    groups: [
      team(
        "Team Alpha",
        "4 people",
        startsOf(
          [41, 42, 43].map((n) => `Sprint ${String(n)} of the long migration project`),
          true,
        ),
        [],
      ),
      activity("a1", "Development", people(2, 2)),
    ],
  },
};

export const TeamColumnLoading: Story = {
  args: { ...teamArgs, groups: [], loading: true },
};

export const TeamColumnEmpty: Story = {
  args: {
    ...teamArgs,
    groups: [],
    note: {
      kind: "empty",
      title: "No people to show",
      text: "No one has capacity or items in this release.",
    },
  },
};
