import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState } from "react";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import {
  dragActivities,
  dragSteps,
  removeActivity,
  repeatTargets,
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

/**
 * The panel's frame (the horizontal scroller of the board); with `scrollTo` (selectors), once a match is drawn
 * the frame scrolls so that the matches are in view.
 */
function Frame(props: { width: number; scrollTo: string | undefined; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = ref.current;
    const sel = props.scrollTo;
    if (!frame || !sel) return;
    let tries = 0;
    let raf = 0;
    const go = (): void => {
      const els = [...frame.querySelectorAll<HTMLElement>(sel)];
      if (els.length === 0) {
        if (tries++ < 120) raf = requestAnimationFrame(go);
        return;
      }
      const box = frame.getBoundingClientRect();
      const left = Math.min(...els.map((e) => e.getBoundingClientRect().left));
      const right = Math.max(...els.map((e) => e.getBoundingClientRect().right));
      // The people column is sticky (about 220 px): scroll the matches' right edge into view, never their left under it.
      const room = left - (box.left + 220);
      frame.scrollLeft += Math.max(0, Math.min(room, right - box.right + 16));
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, [props.scrollTo]);
  return (
    <div ref={ref} style={{ width: props.width, overflowX: "auto", paddingBottom: 340 }}>
      {props.children}
    </div>
  );
}

/** Jan 14 sits in Team A's Sprint 44 and Team B's Iteration 15; Team C's Sprint 7 (Analysis only) covers it too, so a repeat has a target and a skipped sprint. */
const REPEAT_DATA: SharedData = {
  ...SHARED_DATA,
  sprints: [
    ...SHARED_DATA.sprints,
    {
      teamId: "c",
      teamName: "Team C",
      sprintId: "7",
      name: "Sprint 7",
      start: d("2027-01-11"),
      end: d("2027-01-22"),
      workingDays: SHARED_DATA.sprints[0]?.workingDays ?? [],
    },
  ],
  capacities: [
    ...SHARED_DATA.capacities,
    {
      teamId: "c",
      sprintId: "7",
      start: d("2027-01-11"),
      end: d("2027-01-22"),
      people: { u2: { activities: { Analysis: 2 }, daysOff: [] } },
    },
  ],
  members: { ...SHARED_DATA.members, c: ["u2"] },
};

const meta = {
  title: "Layout/SharedCapacity",
  component: SharedCapacity,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  // The Capacity planner's panel: 920 px, as the board.
  // A story can narrow the frame (`frame`: 600) and name what to scroll into view (`scrollTo`, a selector).
  decorators: [
    (Story, ctx) => (
      <Frame
        width={(ctx.parameters.frame as number | undefined) ?? 920}
        scrollTo={ctx.parameters.scrollTo as string | undefined}
      >
        <Story />
      </Frame>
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
function EditableBars(props: SharedCapacityProps & { data?: SharedData }) {
  const { data = SHARED_DATA, ...rest } = props;
  const [hours, setHours] = useState<SharedEdits["hours"]>({});
  const read = (p: string, k: string): Record<string, number> =>
    hours[p]?.[k] ?? {
      ...data.capacities.find((c) => sprintKey(c) === k)?.people[p]?.activities,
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
    set: (b, h) => put(b.personId, key(b), h),
    preview: (b, activities, day) => {
      const sprints = data.capacities
        .filter((c) => b.personId in c.people)
        .map((c) => ({
          teamId: c.teamId,
          sprintId: c.sprintId,
          start: c.start,
          end: c.end,
          hours: read(b.personId, key(c)),
        }));
      const out = repeatTargets({ sprints, origin: b, day, today: SHARED_TODAY, activities });
      const at = (s: { teamId: string; sprintId: string }) => ({
        personId: b.personId,
        teamId: s.teamId,
        sprintId: s.sprintId,
      });
      return {
        targets: out.targets.map(at),
        skipped: out.skipped.map((k) => ({ bar: at(k.sprint), reason: k.reason })),
      };
    },
  };
  return <SharedCapacity {...rest} model={build({}, data, hours)} bars={bars} />;
}

/** Drag a boundary (2 px line and grip on hover, col-resize): hours move in 0.5 h steps, the total stays, 0.5 h is the least. */
export const BoundaryDrag: Story = {
  args: { initialOpen: ["u2"] },
  render: (args) => <EditableBars {...args} />,
};

/** Wheel on an activity of a writable bar: hover text "Development 3 h/day · scroll to change", ±0.5 h per notch, stops at 0.5 h; Delete removes it. */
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

/** The exact-hours card of User 2's Sprint 44 (Team A): every activity as a field, the change against the bar, the person's days across teams, Undo or Done. */
export const ExactHoursCard: Story = {
  args: { initialOpen: ["u2"], initialExact: { personId: "u2", teamId: "a", sprintId: "44" } },
  parameters: { frame: 600, scrollTo: '[role="dialog"]' },
  render: (args) => <EditableBars {...args} />,
};

/** The card after typing: the first activity without hours added (accent, "was none"), the hours a day and the days across teams follow. */
export const ExactHoursCardEdited: Story = {
  args: ExactHoursCard.args,
  parameters: ExactHoursCard.parameters,
  render: (args) => <EditableBars {...args} />,
  play: async ({ canvasElement }) => {
    const input = [
      ...canvasElement.querySelectorAll<HTMLInputElement>('[role="dialog"] input'),
    ].find((i) => i.value === "");
    if (!input) return;
    Reflect.set(HTMLInputElement.prototype, "value", "4", input);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  },
};

/** The key held over Development of Team A's Sprint 44 on Jan 14: the same step also goes to Team B's Iteration 14 (ring); the readout says what and how many. */
export const RepeatOverActivity: Story = {
  args: {
    initialOpen: ["u2"],
    initialAim: {
      bar: { personId: "u2", teamId: "a", sprintId: "44" },
      activities: ["Development"],
      day: d("2027-01-14"),
    },
  },
  parameters: { frame: 600, scrollTo: "[data-repeat]" },
  render: (args) => <EditableBars {...args} data={REPEAT_DATA} />,
};

/** The key held on a boundary (a drag repeats only where both activities exist); sprints without them are dashed and named in their hover. */
export const RepeatDragBoundary: Story = {
  args: {
    initialOpen: ["u2"],
    initialAim: {
      bar: { personId: "u2", teamId: "a", sprintId: "44" },
      activities: ["Development", "Analysis"],
      day: d("2027-01-14"),
      sign: 1,
    },
  },
  parameters: { frame: 600, scrollTo: "[data-repeat]" },
  render: (args) => <EditableBars {...args} data={REPEAT_DATA} />,
};

/** After a step: the readout shows the direction (Development −0.5 h/day · 1 sprint). */
export const RepeatAfterStep: Story = {
  args: {
    initialOpen: ["u2"],
    initialAim: {
      bar: { personId: "u2", teamId: "a", sprintId: "44" },
      activities: ["Development"],
      day: d("2027-01-14"),
      sign: -1,
    },
  },
  parameters: { frame: 600, scrollTo: "[data-repeat]" },
  render: (args) => <EditableBars {...args} data={REPEAT_DATA} />,
};
