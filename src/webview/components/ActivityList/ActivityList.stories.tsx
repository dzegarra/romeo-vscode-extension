import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { COMMITTED, DONE, NEW } from "../../../../design/data.ts";
import type {
  ActivityEvent,
  ActivityKind,
  ActivityModel,
  ActivityEventKind,
} from "../../detailsProtocol.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import { ActivityList } from "./ActivityList.tsx";

const meta = {
  title: "Details/ActivityList",
  component: ActivityList,
  decorators: [width(560)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof ActivityList>;
export default meta;
type Story = StoryObj<typeof meta>;

const APPROVED = {
  name: "Approved",
  category: "Proposed" as const,
  color: "#b2b2b2",
};

const ev = (
  dateText: string,
  day: string,
  year: number,
  kind: ActivityEventKind,
  group: ActivityKind,
  text: string,
  more: Partial<ActivityEvent> = {},
): ActivityEvent => ({
  date: `${year}-${dateText}`,
  dateText,
  day,
  year,
  kind,
  group,
  text,
  ...more,
});

const LABELS: Record<ActivityKind, string> = {
  states: "States",
  pullRequests: "Pull requests",
  reviews: "Reviews",
  ci: "CI",
};

function model(events: ActivityEvent[], spansYears = false): ActivityModel {
  const kinds = (Object.keys(LABELS) as ActivityKind[])
    .map((kind) => ({
      kind,
      label: LABELS[kind],
      count: events.filter((e) => e.group === kind).length,
    }))
    .filter((k) => k.count > 0);
  return { state: "ready", events, kinds, spansYears };
}

const PR = "https://dev.azure.com/example-org/_git/app/pullrequest/57";
const EVENTS: ActivityEvent[] = [
  ev("16 Nov, 09:02", "Monday", 2026, "state", "states", "moved it from Approved to Committed", {
    who: "You",
    state: COMMITTED,
  }),
  ev("15 Nov, 17:40", "Sunday", 2026, "ci", "ci", "passed on PR !57 in 4 min", {
    who: "CI",
    result: "succeeded",
    link: PR,
  }),
  ev("15 Nov, 16:10", "Sunday", 2026, "vote", "reviews", "approved PR !57", {
    who: "User 2",
    vote: 10,
    link: PR,
  }),
  ev("14 Nov, 11:30", "Saturday", 2026, "ci", "ci", "failed on PR !57 in 4 min: 2 tests", {
    who: "CI",
    result: "failed",
    link: PR,
  }),
  ev("14 Nov, 10:05", "Saturday", 2026, "push", "pullRequests", "pushed 2 commits to feature/pay", {
    who: "You",
  }),
  ev("13 Nov, 15:00", "Friday", 2026, "prCreated", "pullRequests", "created PR !57 into main", {
    who: "You",
    link: PR,
  }),
  ev("2 Nov, 14:20", "Monday", 2026, "state", "states", "moved it from New to Approved", {
    who: "User 2",
    state: APPROVED,
  }),
  ev("18 Dec, 11:00", "Wednesday", 2025, "state", "states", "created it in New", {
    who: "User 2",
    state: NEW,
  }),
];

/** Three skeleton rows while the activity is read. */
export const Loading: Story = {
  args: {
    activity: { state: "loading", events: [], kinds: [], spansYears: false },
  },
};
/** Not read yet (the page reads it when the section is seen): the same skeleton. */
export const NotLoaded: Story = {
  args: {
    activity: { state: "notLoaded", events: [], kinds: [], spansYears: false },
  },
};
export const Empty: Story = { args: { activity: model([]) } };
/** The first five events, then "Show all 8". */
export const FiveThenShowAll: Story = {
  args: { activity: model(EVENTS.slice(0, 8)) },
};
/** "Show all" pressed: every event, with the year mark where the year changes. */
export const AllShown: Story = {
  args: { activity: model(EVENTS, true), showAll: true, onShowAll: () => {} },
};
/** One chip chosen: only CI runs. */
export const FilteredToOneKind: Story = {
  args: {
    activity: model(EVENTS, true),
    selectedKind: "ci",
    onSelectKind: () => {},
  },
};
export const YearMarks: Story = {
  args: {
    activity: model(
      [
        EVENTS[0]!,
        EVENTS[6]!,
        EVENTS[7]!,
        ev("3 Mar, 08:15", "Monday", 2024, "state", "states", "created it in New", {
          who: "User 2",
          state: NEW,
        }),
      ],
      true,
    ),
    showAll: true,
    onShowAll: () => {},
  },
};

const ICONS: ActivityEvent[] = [
  ev("1 Nov, 10:00", "Sunday", 2026, "state", "states", "moved it from Committed to Done", {
    who: "You",
    state: DONE,
  }),
  ev("1 Nov, 09:50", "Sunday", 2026, "prCreated", "pullRequests", "created PR !57 into main", {
    who: "You",
    link: PR,
  }),
  ev("1 Nov, 09:40", "Sunday", 2026, "prCompleted", "pullRequests", "completed PR !57", {
    who: "User 2",
  }),
  ev("1 Nov, 09:30", "Sunday", 2026, "push", "pullRequests", "pushed to feature/pay", {
    who: "You",
  }),
  ev("1 Nov, 09:20", "Sunday", 2026, "ci", "ci", "passed on PR !57 in 4 min", {
    who: "CI",
    result: "succeeded",
  }),
  ev("1 Nov, 09:10", "Sunday", 2026, "ci", "ci", "failed on PR !57 in 4 min: 2 tests", {
    who: "CI",
    result: "failed",
  }),
  ev("1 Nov, 09:00", "Sunday", 2026, "ci", "ci", "was canceled on PR !57", {
    who: "CI",
    result: "other",
  }),
  ev("1 Nov, 08:50", "Sunday", 2026, "vote", "reviews", "approved PR !57", {
    who: "User 2",
    vote: 10,
  }),
  ev("1 Nov, 08:40", "Sunday", 2026, "vote", "reviews", "approved PR !57 with suggestions", {
    who: "User 3",
    vote: 5,
  }),
  ev("1 Nov, 08:30", "Sunday", 2026, "vote", "reviews", "is waiting for the author on PR !57", {
    who: "User 3",
    vote: -5,
  }),
  ev("1 Nov, 08:20", "Sunday", 2026, "vote", "reviews", "rejected PR !57", {
    who: "User 2",
    vote: -10,
  }),
];
/** Every icon: state ring, PR, push, CI passed / failed / other, and the four votes. */
export const EveryIcon: Story = {
  args: { activity: model(ICONS), showAll: true, onShowAll: () => {} },
};

/** The panel's narrow width: chips wrap, long texts wrap under the text column. */
export const Narrow: Story = {
  args: { activity: model(EVENTS.slice(0, 8)) },
  decorators: [width(300)],
};
