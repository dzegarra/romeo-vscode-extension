import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { T } from "../../../../design/data.ts";
import { parseDay } from "../../../core/planner/dates.ts";
import { componentDocs } from "../storyFrames.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import type { LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import {
  PeopleBoard,
  type PeopleBoardLabels,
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
  showMore: "▾ Show more",
  showLess: "▴ Show less",
  foldAll: "Fold all",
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
  args: { columns, groups: [group(rows(true))], labels, onFoldAll: () => undefined },
};
export const Everyone: Story = {
  args: {
    columns,
    labels,
    groups: [
      group(rows(false)),
      {
        key: "none",
        name: "NO ACTIVITY · 2",
        sub: "not registered in the team's activities",
        warn: true,
        action: { text: "Set activities…", onClick: () => undefined },
        lanes: [
          person("u4", "User 4", [cell(0, undefined, [])]),
          person("u5", "User 5", [cell(1, undefined, [])]),
        ],
      },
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

/** The Release planner's header: months and today's chip in the date row, the Now line down the lanes (today in Sprint 42), Sprint 41 is past. */
const START = parseDay("2026-11-02") ?? 0;
const SPRINT_DATES = ["Nov 2 – 13", "Nov 16 – 27", "Nov 30 – Dec 11"];
export const TimelineHeader: Story = {
  args: {
    columns,
    colW: 180,
    axisLabel: "2 teams",
    axisRows: [
      {
        key: "a",
        teams: ["Team Alpha"],
        columns: columns.map((c, i) => ({
          ...c,
          sub: SPRINT_DATES[i] ?? "",
          x: i * 180,
          w: 180,
          ...(i === 1 ? { current: true } : {}),
        })),
      },
    ],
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
