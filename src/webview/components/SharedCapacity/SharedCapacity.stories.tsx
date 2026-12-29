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
import { unitsOf } from "../../../core/planner/people/units.ts";
import { buildSharedModel } from "../../planner/sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_BUSY,
  SHARED_DATA,
  SHARED_KANBAN,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
  withHours,
} from "../../planner/sharedFixtures.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { ActivityInfo, DayBar } from "./model.ts";
import { SharedCapacity, type SharedCapacityProps } from "./SharedCapacity.tsx";
import type { BarEdits } from "./shared.ts";

const d = (iso: string): Day => parseDay(iso) as Day;
const build = (
  daysOff: Record<string, { start: string; end: string }[]> = {},
  data: SharedData = SHARED_DATA,
  hoursEdits?: SharedEdits["hours"],
  today: Day = SHARED_TODAY,
  work?: { personId: string; team: string }[],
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
    ...(work ? { work } : {}),
  });

/** User 2's Team B lane names the team's days off. */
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
                    teamOff: "Team days off: Dec 24 – 26, Jan 4",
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

/** A project that counts in days: hours of the same fixture divided by 8, target 1 d, steps of 0.1 d (048). */
const DAYS_UNITS = unitsOf({
  timeUnit: "days",
  dailyTarget: 1,
  conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 },
  activityRules: [],
});
const DAYS_DATA: SharedData = {
  ...REPEAT_DATA,
  units: DAYS_UNITS,
  dailyTarget: 1,
  capacities: REPEAT_DATA.capacities.map((c) => ({
    ...c,
    people: Object.fromEntries(
      Object.entries(c.people).map(([k, v]) => [
        k,
        {
          ...v,
          activities: Object.fromEntries(Object.entries(v.activities).map(([a, h]) => [a, h / 8])),
        },
      ]),
    ),
  })),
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

/** Day bars stacked by activity against the dashed target: under (amber gap: User 3), over and cut (User 5), days off (You). */
export const Overview: Story = { args: { model: build() } };

/** Over the target (a red top, User 5 Jan 4 – 15) and cut above 1.5 x the target (red break, the total above, User 5 Jan 18 – 29). */
export const OverAndCut: Story = { args: { model: build({}, SHARED_BUSY) } };

/** A person opened: one lane per team, each team sprint a bar split by activity; a sprint with no capacity or not taken part in shows "Set capacity…". */
export const LanesOpen: Story = { args: { model: build(), initialOpen: ["u2", "you"] } };

/** User 3 skips Team A's Sprint 45: only a quiet "Set capacity…" link there (saving joins that sprint only). */
const ADD_BARS: BarEdits = {
  step: () => {},
  remove: () => {},
  drag: () => 0,
  set: () => {},
  preview: () => ({ targets: [], skipped: [] }),
};
export const AddCapacityLink: Story = {
  args: { model: build(), initialOpen: ["u3"], bars: ADD_BARS },
  parameters: { frame: 300, scrollTo: '[title="Sprint 45 · not taking part"]' },
};
/** The same link focused: link colour, underline and the focus ring. */
export const AddCapacityLinkFocused: Story = {
  ...AddCapacityLink,
  play: ({ canvasElement }) => {
    const find = (): void => {
      const link = canvasElement.querySelector<HTMLElement>(
        '[title="Sprint 45 · not taking part"] [role="button"]',
      );
      if (link) link.focus({ preventScroll: true });
      else requestAnimationFrame(find);
    };
    find();
  },
};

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

/** The day of a person replaced by (or added as) a hand-made bar: for the card's states a real board never draws. */
const withBar = (
  model: ReturnType<typeof build>,
  personId: string,
  bar: DayBar,
  activities?: ActivityInfo[],
): ReturnType<typeof build> => ({
  ...model,
  ...(activities ? { activities } : {}),
  people: model.people.map((p) =>
    p.id === personId
      ? {
          ...p,
          days: [...p.days.filter((b) => b.day !== bar.day), bar].sort((a, b) => a.day - b.day),
        }
      : p,
  ),
});
const DAY = d("2026-12-16");
const hover = { personId: "u3", day: DAY };
const bar = (card: DayBar["card"], total: number, extra: Partial<DayBar> = {}): DayBar => ({
  day: DAY,
  label: "Wed Dec 16",
  segments: card.activities.map(({ key, hours }) => ({ key, hours })),
  total,
  card,
  ...extra,
});
const TEAM_OFF_DATA: SharedData = {
  ...SHARED_DATA,
  teamDaysOff: [
    { teamId: "b", sprintId: "13", days: [{ start: "2026-12-16", end: "2026-12-16" }] },
  ],
};

/** Over the target: 9 h against 8 h, typed in Sprint 44 (the red line, "1 h over", the typed rows with a dot). */
export const DayCardOver: Story = {
  args: {
    model: build({}, SHARED_BUSY, { u5: { "a/44": { Development: 9 } } }),
    initialHover: { personId: "u5", day: d("2027-01-14") },
  },
};

/** Under the target: the amber hatch from the total to the target, "2 h under". */
export const DayCardUnder: Story = { args: { model: build(), initialHover: hover } };

/** On the target: no line or hatch, "On the 8 h target" in green (you, Dec 14: Team A 6 + Team B 2). */
export const DayCardOnTarget: Story = {
  args: { model: build(), initialHover: { personId: "you", day: d("2026-12-14") } },
};

/** A team day off: its row reads "Team day off" in words (Team B's Iteration 13 is off on Dec 16). */
export const DayCardTeamDayOff: Story = {
  args: { model: build({}, TEAM_OFF_DATA), initialHover: hover },
};

/** A person's day off: the beach, "Day off", no meter and no lists. */
export const DayCardPersonDayOff: Story = {
  args: {
    model: build(),
    initialHover: { personId: "you", day: d("2026-12-24") },
  },
};

/** A working day with no hours in any team: 0 h, the whole target as the amber gap, the message. */
export const DayCardEmpty: Story = {
  args: {
    model: build(
      {},
      withHours(withHours(SHARED_DATA, "u3", "a", "42", { Development: 0 }), "u3", "b", "13", {
        Development: 0,
      }),
    ),
    initialHover: hover,
  },
};

/** Seven activities and four teams with long names: every row stays on one line, names ellipsize with the full name as title. */
export const DayCardMany: Story = {
  args: (() => {
    const names = [
      "Development and code review",
      "Analysis and refinement",
      "Testing and verification",
      "Documentation",
      "Support and incidents",
      "Meetings and ceremonies",
      "Research",
    ];
    const activities: ActivityInfo[] = [
      ...names.map((label, colour) => ({ key: label, label, colour })),
      { key: "", label: "Unassigned" },
    ];
    const hours = [3, 1.5, 1, 0.5, 0.5, 1, 0.5];
    const rows = [
      ...names.map((key, i) => ({ key, hours: hours[i] as number, edited: false })),
      { key: "", hours: 0.5, edited: false },
    ];
    const teams = [
      "Platform engineering and reliability",
      "Customer experience and onboarding",
      "Data and analytics",
      "Quality",
    ].map((team, i) => ({ team, hours: [3.5, 2.5, 1.5, 1][i] as number, edited: false }));
    return {
      model: withBar(build(), "u3", bar({ activities: rows, teams }, 8.5), activities),
      initialHover: hover,
    };
  })(),
};

/** Far over the target (33.1 h): the day bar and the card's meter stop at 1.5 × the target, the activities in proportion. */
export const DayCardFarOver: Story = {
  args: {
    model: withBar(
      build(),
      "u3",
      bar(
        {
          activities: [
            { key: "Development", hours: 18.6, edited: false },
            { key: "Testing", hours: 14.5, edited: false },
          ],
          teams: [
            { team: "Team A", hours: 15.8, edited: false },
            { team: "Team B", hours: 17.3, edited: false },
          ],
        },
        33.1,
      ),
    ),
    initialHover: hover,
  },
};

/** Typed hours, not applied: the changed activities and team carry a blue dot and one foot line says why. */
export const DayCardEdited: Story = {
  args: {
    model: build({}, SHARED_DATA, { u2: { "a/44": { Development: 3, Analysis: 1, Testing: 1 } } }),
    initialHover: { personId: "u2", day: d("2027-01-14") },
  },
};

/** Another daily target: the dashed line and the scale (1.5 x) follow it. */
export const TargetSix: Story = { args: { model: withTarget(build(), 6) } };

/** Compact rows: day bars of 36 px; a folded person on one line. */
export const Compact: Story = {
  args: { model: build({}, SHARED_BUSY), density: "compact", initialOpen: ["u2"] },
};
export const Reading: Story = { args: { state: "reading" } };
export const Empty: Story = { args: { state: "empty" } };
export const ReadError: Story = {
  args: {
    state: "error",
    error: "Team B · Iteration 14: 503. Nothing was changed.",
    onRetry: () => {},
  },
};

/** An opened person's team lanes: "not in Iteration 14–15" after the team badge (45/FR-018). */
export const TeamRowsNotIn: Story = {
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

/** A run of two or more days off shows the beach (You, Dec 24 – 25); a single day (Jan 4) has only the hatch. */
export const DaysOffBeach: Story = {
  args: {
    model: build({
      you: [
        { start: "2026-12-24", end: "2026-12-25" },
        { start: "2027-01-04", end: "2027-01-04" },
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

/** The Days off… calendar of You at rest. */
export const CalendarSelected: Story = {
  args: {
    model: build(),
    initialCalendar: { personId: "you" },
  },
};

/** The calendar with toggles held: a day inside Jan 11 – 15 (back to working) and a free day (now off). */
export const CalendarEditsAndDrag: Story = {
  args: {
    model: build({ you: [XMAS, { start: "2027-01-21", end: "2027-01-22" }] }),
    initialCalendar: { personId: "you", toggled: [d("2026-12-28"), d("2027-01-27")] },
  },
};

/** The people column dragged wider (min 200 px, max 60 %, double-click resets). */
export const WidePeopleColumn: Story = {
  args: { model: withLongName(withPart(build())), initialOpen: ["u2"], labelWidth: 320 },
};

/** The bars editable on the page: the typed hours are held here, as the screen holds them. */
function EditableBars(props: SharedCapacityProps & { data?: SharedData }) {
  const { data = SHARED_DATA, ...rest } = props;
  const step = (data.units ?? unitsOf(undefined)).time.step;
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
      const next = stepActivity(read(b.personId, key(b)), a, n, step);
      if (next) put(b.personId, key(b), next);
    },
    remove: (b, a) => {
      const next = removeActivity(read(b.personId, key(b)), a);
      if (next) put(b.personId, key(b), next);
    },
    drag: (b, l, r, n) => {
      const cur = read(b.personId, key(b));
      const taken = dragSteps([cur], l, r, n, step);
      if (taken) put(b.personId, key(b), dragActivities(cur, l, r, taken, step));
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
  return <SharedCapacity onLeave={() => {}} {...rest} model={build({}, data, hours)} bars={bars} />;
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

/** The exact-hours card of User 2's Sprint 44 (Team A): every activity as a field, the change against the bar, the person's days across teams, Remove user, Cancel or Save. */
export const ExactHoursCard: Story = {
  args: { initialOpen: ["u2"], initialExact: { personId: "u2", teamId: "a", sprintId: "44" } },
  parameters: { frame: 600, scrollTo: '[role="dialog"]' },
  render: (args) => <EditableBars {...args} />,
};

/** The card of a release-long team: it keeps its maximum width and the days scroll sideways, the target's label staying in view. */
export const ExactHoursCardLongSprint: Story = {
  args: {
    initialOpen: ["u6"],
    initialExact: { personId: "u6", teamId: "c", sprintId: "r3" },
  },
  parameters: ExactHoursCard.parameters,
  render: (args) => <EditableBars {...args} data={SHARED_KANBAN} />,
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

/** A project that counts in days: target 1 d, day totals in d, the repeat readout "+0.1 d/day". */
export const DaysProject: Story = {
  args: {
    model: build({}, DAYS_DATA),
    initialOpen: ["u2"],
    initialAim: {
      bar: { personId: "u2", teamId: "a", sprintId: "44" },
      activities: ["Development"],
      day: d("2027-01-14"),
      sign: 1,
    },
  },
  parameters: { frame: 600, scrollTo: "[data-repeat]" },
  render: (args) => <EditableBars {...args} data={DAYS_DATA} />,
};

/** Finds `selector` once drawn, then runs `act` on it (stories that start from a gesture). */
const whenDrawn =
  (selector: string, act: (el: HTMLElement) => void) =>
  ({ canvasElement }: { canvasElement: HTMLElement }): void => {
    const find = (): void => {
      const el = canvasElement.querySelector<HTMLElement>(selector);
      if (el) act(el);
      else requestAnimationFrame(find);
    };
    find();
  };

const LOCK_OPEN = ["u2", "u3"];

/** No Edit plan (051/FR-013): bars keep their colour and take no edit; "Set capacity…" and Days off… are hidden. */
export const Locked: Story = {
  args: { model: build(), initialOpen: LOCK_OPEN, bars: ADD_BARS, readOnly: true },
  parameters: { frame: 700 },
};

/** A bar's write runs (051/FR-012): the animated border says it; no mark. */
export const Writing: Story = {
  args: {
    model: build({}, SHARED_DATA, { u2: { "a/44": { Development: 3.5, Analysis: 1 } } }),
    initialOpen: ["u2"],
    bars: ADD_BARS,
    writeStates: { "u2|a|44": { state: "writing" } },
  },
  parameters: { frame: 700 },
};

const NOT_SAVED = {
  model: build({}, SHARED_DATA, { u2: { "a/44": { Development: 3.5, Analysis: 1 } } }),
  initialOpen: ["u2"],
  bars: ADD_BARS,
  writeStates: {
    "u2|a|44": { state: "notSaved", message: "Azure DevOps answered 503 (Service Unavailable)." },
  },
} satisfies SharedCapacityProps;

/** Not saved: a red ring and mark; the mark's card (hover or focus, here focused) gives the reason and Retry. */
export const NotSaved: Story = {
  args: NOT_SAVED,
  parameters: { frame: 700 },
  play: whenDrawn('button[aria-label="Not saved"]', (el) => el.focus({ preventScroll: true })),
};

/** Not saved while the plan is locked: Retry is disabled, "Click Edit plan, then Retry." */
export const NotSavedLocked: Story = {
  args: { ...NOT_SAVED, readOnly: true },
  parameters: NotSaved.parameters ?? {},
  play: NotSaved.play as NonNullable<Story["play"]>,
};

/** The value changed in Azure DevOps meanwhile: the bar takes the value read, an amber mark says so (hover or focus, here focused). */
export const Conflict: Story = {
  args: {
    model: build(),
    initialOpen: ["u2"],
    bars: ADD_BARS,
    writeStates: {
      "u2|a|44": {
        state: "conflict",
        message:
          "Changed in Azure DevOps meanwhile: Development is 3 there. Your 3.5 was not written.",
      },
    },
  },
  parameters: { frame: 700 },
  play: whenDrawn('button[aria-label^="Changed in Azure DevOps"]', (el) =>
    el.focus({ preventScroll: true }),
  ),
};

/** A day off in one team only: the band's editor says so and offers "Copy to the other teams" (writes the merged ranges at once). */
export const WarningWithCopy: Story = {
  args: {
    model: build(),
    bars: ADD_BARS,
    initialBand: { personId: "you", index: 1 },
    onChangeDaysOff: () => {},
  },
  parameters: { frame: 700 },
};

/** A click on a bar (no drag) opens its exact-hours card; the hover button is gone. */
export const CardFromClick: Story = {
  args: { initialOpen: ["u2"] },
  parameters: { frame: 700, scrollTo: '[role="dialog"]' },
  render: (args) => <EditableBars {...args} />,
  play: whenDrawn(
    '[data-bar][data-person="u2"][data-team="a"][data-sprint="44"] [data-activity]',
    (el) => el.click(),
  ),
};

/**
 * A release-long team (060/FR-006): its bar began before the view, so it is cut at the view's start, with its labels
 * there and beside the people column while the board scrolls. "Set capacity…" of a member with no hours does the same.
 */
export const BarCutAtStart: Story = {
  args: { model: build({}, SHARED_KANBAN), initialOpen: ["u6", "u7"], bars: ADD_BARS },
  parameters: { frame: 700 },
};

/** Open work of a team by someone who is no member of it and has no hours (060/FR-008): "not a member", "Set capacity…". */
export const AssigneeNotAMember: Story = {
  args: {
    model: build({}, SHARED_DATA, undefined, SHARED_TODAY, [{ personId: "u9", team: "Team A" }]),
    initialOpen: ["u9"],
    bars: ADD_BARS,
  },
  parameters: { frame: 700 },
};

/** The same with days off of the team: the line is cut with an ellipsis after "not a member"; the title has it whole. */
export const AssigneeNotAMemberDaysOff: Story = {
  args: {
    ...AssigneeNotAMember.args,
    model: build(
      {},
      {
        ...SHARED_DATA,
        teamDaysOff: [
          ...SHARED_DATA.teamDaysOff,
          {
            teamId: "a",
            sprintId: "43",
            days: [{ start: "2026-12-24", end: "2026-12-26" }],
          },
        ],
      },
      undefined,
      SHARED_TODAY,
      [{ personId: "u9", team: "Team A" }],
    ),
  },
  parameters: { frame: 700 },
};
