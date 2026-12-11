import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import {
  dragActivities,
  dragSteps,
  removeActivity,
  sprintKey,
  stepActivity,
  type SharedEdits,
} from "../../../core/planner/people/memberEdits.ts";
import type { SharedData } from "../../plannerProtocol.ts";
import { buildSharedModel } from "../../planner/sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_BUSY,
  SHARED_DATA,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
} from "../../planner/sharedFixtures.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SharedCapacity, type BarEdits, type SharedCapacityProps } from "./SharedCapacity.tsx";

const d = (iso: string): Day => parseDay(iso) as Day;
const build = (
  daysOff: Record<string, { start: string; end: string }[]> = {},
  data: SharedData = SHARED_DATA,
  hoursEdits?: SharedEdits["hours"],
  today: Day = SHARED_TODAY,
) =>
  buildSharedModel({
    data,
    today,
    releaseEnd: SHARED_RELEASE_END,
    releaseName: "R3",
    names: SHARED_NAMES,
    activities: SHARED_ACTIVITIES,
    daysOff,
    ...(hoursEdits ? { hoursEdits } : {}),
  });

/** User 2's Team B lane says it has no part in two sprints. */
const withPart = (model: ReturnType<typeof build>): ReturnType<typeof build> => ({
  ...model,
  people: model.people.map((p) =>
    p.id === "u2"
      ? {
          ...p,
          lanes: p.lanes.map((l) =>
            l.teamId === "b"
              ? {
                  ...l,
                  part: {
                    teamId: "b",
                    team: "Team B",
                    notIn: "not in Iteration 14–15",
                    taking: [{ sprintId: "13", name: "Iteration 13" }],
                  },
                }
              : l,
          ),
        }
      : p,
  ),
});

/** User 5 gets a long generic name: read in full in a wide column. */
const withLongName = (model: ReturnType<typeof build>): ReturnType<typeof build> => ({
  ...model,
  people: model.people.map((p) =>
    p.id === "u5" ? { ...p, name: "Alexandra Long-Generic Name" } : p,
  ),
});

/** The same day bars with another daily target (the line and the scale follow it). */
const withTarget = (
  model: ReturnType<typeof build>,
  dailyTarget: number,
): ReturnType<typeof build> => ({
  ...model,
  dailyTarget,
});

const meta = {
  title: "Layout/SharedCapacity",
  component: SharedCapacity,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  // The Capacity planner's panel: 920 px, as the board.
  decorators: [
    (Story) => (
      <div style={{ width: 920, overflowX: "auto", paddingBottom: 340 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SharedCapacity>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Day bars stacked by activity against the dashed target: under (amber gap: User 3), over and cut (User 5), holes (User 3, User 4), days off (You). */
export const Overview: Story = { args: { model: build() } };

/** Over the target (a red top, User 5 Jan 4 – 15) and cut above 1.5 x the target (red break, the total above, User 5 Jan 18 – 29). */
export const OverAndCut: Story = { args: { model: build({}, SHARED_BUSY) } };

/** A person opened: one lane per team, each team sprint a bar split by activity; the last sprint has no hours ("Add hours…"). */
export const LanesOpen: Story = { args: { model: build(), initialOpen: ["u2", "you"] } };

/** The current sprint is past in part: Sprint 42 of Team A and Iteration 13 of Team B ended before today. */
export const PastLocked: Story = {
  args: {
    model: build({}, SHARED_DATA, undefined, d("2027-01-06")),
    initialOpen: ["u2"],
  },
};

/** Typed hours, not applied: User 2's Sprint 44 in Team A has a ring, the day bars follow. */
export const Edited: Story = {
  args: {
    model: build({}, SHARED_DATA, { u2: { "a/44": { Development: 3, Analysis: 1, Testing: 1 } } }),
    initialOpen: ["u2"],
  },
};

/** Hovering a day in the header: the card names the team sprints and activities that make it (User 2, Jan 14, with a typed value). */
export const DayCardOver: Story = {
  args: {
    model: build({}, SHARED_BUSY, { u5: { "a/44": { Development: 9 } } }),
    initialHover: { personId: "u5", day: d("2027-01-14") },
  },
};

/** A day under the target, with a team day off in the card (Team B's Iteration 13 is off on Dec 16). */
export const DayCardUnder: Story = {
  args: {
    model: build(
      {},
      {
        ...SHARED_DATA,
        teamDaysOff: [
          { teamId: "b", sprintId: "13", days: [{ start: "2026-12-16", end: "2026-12-16" }] },
        ],
      },
    ),
    initialHover: { personId: "u3", day: d("2026-12-16") },
  },
};

/** Another daily target: the dashed line and the scale (1.5 x) follow it. */
export const TargetSix: Story = { args: { model: withTarget(build(), 6) } };

export const Reading: Story = { args: { state: "reading" } };
export const Empty: Story = { args: { state: "empty" } };
export const ReadError: Story = {
  args: {
    state: "error",
    error: "Team B · Iteration 14: 503. Nothing was changed.",
    onRetry: () => {},
  },
};

/** An opened person's team lanes: Leave… and "not in Iteration 14–15" (45/FR-018). */
export const TeamRowsWithLeave: Story = {
  args: { model: withPart(build()), initialOpen: ["u2"] },
};

const XMAS = { start: "2026-12-24", end: "2027-01-01" };

/** Days off, edited and not applied: Jan 21 – 22 added (accent), Jan 11 – 15 taken off (dashed), Feb 8 – 16 part after the last sprint (⚠). */
export const DaysOffEdited: Story = {
  args: {
    model: build({
      you: [
        XMAS,
        { start: "2027-01-21", end: "2027-01-22" },
        { start: "2027-02-08", end: "2027-02-16" },
      ],
    }),
  },
};

/** A click on a band with a problem (You, Jan 11 – 15): end handles and the small editor. */
export const BandEditor: Story = {
  args: { model: build(), initialBand: { personId: "you", index: 1 } },
};

/** A click on a band whose part after Team A's last sprint is not written. */
export const BandEditorBeyondLastSprint: Story = {
  args: {
    model: build({ you: [XMAS, { start: "2027-02-10", end: "2027-02-15" }] }),
    initialBand: { personId: "you", index: 1 },
  },
};

/** Option B: the Days off… calendar of You, a range selected (Remove offered). */
export const CalendarSelected: Story = {
  args: {
    model: build(),
    initialCalendar: { personId: "you", selected: 1 },
  },
};

/** The calendar with edits held: an added range (accent), a removed one (dashed), a drag across days. */
export const CalendarEditsAndDrag: Story = {
  args: {
    model: build({ you: [XMAS, { start: "2027-01-21", end: "2027-01-22" }] }),
    initialCalendar: { personId: "you", drag: { from: d("2027-01-26"), to: d("2027-01-28") } },
  },
};

/** The people column dragged wider (min 200 px, max 60 %, double-click resets). */
export const WidePeopleColumn: Story = {
  args: { model: withLongName(withPart(build())), initialOpen: ["u2"], labelWidth: 320 },
};

/** The bars editable on the page: the typed hours are held here, as the screen holds them. */
function EditableBars(props: SharedCapacityProps) {
  const [hours, setHours] = useState<SharedEdits["hours"]>({});
  const read = (p: string, k: string): Record<string, number> =>
    hours[p]?.[k] ?? {
      ...SHARED_DATA.capacities.find((c) => sprintKey(c) === k)?.people[p]?.activities,
    };
  const put = (p: string, k: string, h: Record<string, number>): void =>
    setHours((cur) => ({ ...cur, [p]: { ...cur[p], [k]: h } }));
  const key = (b: { teamId: string; sprintId: string }): string => sprintKey(b);
  const bars: BarEdits = {
    step: (b, a, n) => {
      const next = stepActivity(read(b.personId, key(b)), a, n);
      if (next) put(b.personId, key(b), next);
    },
    remove: (b, a) => {
      const next = removeActivity(read(b.personId, key(b)), a);
      if (next) put(b.personId, key(b), next);
    },
    drag: (b, l, r, n) => {
      const cur = read(b.personId, key(b));
      const taken = dragSteps([cur], l, r, n);
      if (taken) put(b.personId, key(b), dragActivities(cur, l, r, taken));
      return taken;
    },
  };
  return <SharedCapacity {...props} model={build({}, SHARED_DATA, hours)} bars={bars} />;
}

/** Drag a boundary (2 px line and grip on hover, col-resize): hours move in 0.5 h steps, the total stays, 0.5 h is the least. */
export const BoundaryDrag: Story = {
  args: { initialOpen: ["u2"] },
  render: (args) => <EditableBars {...args} />,
};

/** Wheel on an activity of a writable bar: hover text "Development 3 h/day · scroll to change", ±0.5 h per notch, 0 removes it. */
export const WheelOnActivity: Story = {
  args: { initialOpen: ["u2"] },
  render: (args) => <EditableBars {...args} />,
};

/** A boundary handle forced into focus (play), so its 2 px line and grip show in both themes: ←/→ move it one step; the bar takes ←/→ to pick an activity, ↑/↓ to change it, Delete to remove it. */
export const FocusedHandle: Story = {
  args: { initialOpen: ["u2"] },
  render: (args) => <EditableBars {...args} />,
  play: async ({ canvasElement }) => {
    canvasElement
      .querySelector<HTMLElement>('[data-person="u2"][data-boundary][role="separator"]')
      ?.focus();
  },
};

/** The result of edits: User 2's Sprint 44 with 4 h of the first activity (ring, the day bars follow). */
export const EditedOnBars: Story = {
  args: {
    model: build({}, SHARED_DATA, { u2: { "a/44": { Development: 4, Analysis: 1 } } }),
    initialOpen: ["u2"],
  },
};
