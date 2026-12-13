import { withPhotos } from "../storyPhotos.tsx";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { buildAxis, type AxisIteration } from "../../../core/timeline/axis.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import frame from "./TimelineAxisFrame.module.css";
import { gridVars } from "./grid.ts";
import { TimelineAxis, TimelineGrid } from "./TimelineAxis.tsx";
import type { Axis, OffPerson } from "../../../core/timeline/types.ts";

const meta = {
  title: "Timeline/TimelineAxis",
  component: TimelineAxis,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof TimelineAxis>;
export default meta;
type Story = StoryObj<typeof meta>;

const NOW = new Date(2026, 10, 25, 10, 30);
const WEEK = [1, 2, 3, 4, 5];
const sprint = (id: string, name: string, start: string, finish: string): AxisIteration => ({
  id,
  name,
  start,
  finish,
});
const build = (
  iterations: AxisIteration[],
  showWeekends = false,
  earliestMs?: number,
  mergeSprints = false,
): Axis => {
  const axis = buildAxis({
    iterations,
    mergeSprints,
    workingDays: WEEK,
    now: NOW,
    showWeekends,
    ...(earliestMs === undefined ? {} : { earliestMs }),
  });
  if (!axis) throw new Error("story axis");
  return axis;
};

/** The axis over a body: the grid lines behind two empty rows, as the page draws them. */
function Frame({ axis, dayWidth, off }: { axis: Axis; dayWidth: number; off?: "mine" | "team" }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <div className={frame.frame} style={gridVars(dayWidth, axis.days.length)}>
        <TimelineAxis axis={axis} dayWidth={dayWidth} {...(off ? { off } : {})} />
        <div className={frame.body}>
          <TimelineGrid axis={axis} dayWidth={dayWidth} />
        </div>
      </div>
    </div>
  );
}

const args = {
  axis: build([sprint("7", "Sprint 7", "2026-11-16", "2026-11-27")]),
};

/** One current sprint: current bracket, today's column, the NOW line and two days after. */
export const CurrentSprint: Story = {
  args,
  render: () => <Frame axis={args.axis} dayWidth={58} />,
};

/** Two overlapping sprints of two teams: one bracket each, stacked. */
export const OverlappingSprints: Story = {
  args,
  render: () => (
    <Frame
      axis={build([
        sprint("7", "Sprint 7 · Web team", "2026-11-16", "2026-11-27"),
        sprint("12", "Sprint 12 · API team", "2026-11-23", "2026-12-04"),
      ])}
      dayWidth={58}
    />
  ),
};

const SYNCED = (names: string[], start = "2026-11-16", finish = "2026-11-27"): AxisIteration[] =>
  names.map((n, i) => sprint(String(i + 1), n, start, finish));

/** Three teams on synced sprints: one bracket "Sprint 3"; the tooltip lists the full names. */
export const MergedSprints: Story = {
  args,
  render: () => (
    <Frame
      axis={build(
        SYNCED(["Web Sprint 3", "API Sprint 3", "Data Sprint 3"], "2026-10-05", "2026-10-16"),
        false,
        undefined,
        true,
      )}
      dayWidth={58}
    />
  ),
};

/** Synced sprints with nothing in common in their names: "3 sprints". */
export const MergedNothingShared: Story = {
  args,
  render: () => (
    <Frame
      axis={build(
        SYNCED(["Alpha", "Beta", "Gamma"], "2026-10-05", "2026-10-16"),
        false,
        undefined,
        true,
      )}
      dayWidth={58}
    />
  ),
};

/** A merged bracket that is current: accent colour and the days left. */
export const MergedCurrent: Story = {
  args,
  render: () => (
    <Frame
      axis={build(SYNCED(["Web Sprint 7", "API Sprint 7"]), false, undefined, true)}
      dayWidth={58}
    />
  ),
};

// 046: two sprints of one name in different areas; the core gives them a unique label.
const labelled = (id: string, label: string, start: string, finish: string): AxisIteration => ({
  ...sprint(id, "Sprint 6", start, finish),
  label,
});

/** Two sprints named "Sprint 6" in two areas, other dates: one bracket each, "R1 / Sprint 6" and "R2 / Sprint 6". */
export const CollidingNames: Story = {
  args,
  render: () => (
    <Frame
      axis={build([
        labelled("1", "R1 / Sprint 6", "2026-11-16", "2026-11-27"),
        labelled("2", "R2 / Sprint 6", "2026-11-17", "2026-11-27"),
      ])}
      dayWidth={58}
    />
  ),
};

/** The same two sprints on the same dates, merged: one bracket "Sprint 6"; the tooltip names "R1 / Sprint 6" and "R2 / Sprint 6". */
export const CollidingNamesMerged: Story = {
  args,
  render: () => (
    <Frame
      axis={build(
        [
          labelled("1", "R1 / Sprint 6", "2026-11-16", "2026-11-27"),
          labelled("2", "R2 / Sprint 6", "2026-11-16", "2026-11-27"),
        ],
        false,
        undefined,
        true,
      )}
      dayWidth={58}
    />
  ),
};

/** The setting off: the same sprints as stacked brackets, one lane each. */
export const MergeOff: Story = {
  args,
  render: () => (
    <Frame axis={build(SYNCED(["Web Sprint 7", "API Sprint 7", "Data Sprint 7"]))} dayWidth={58} />
  ),
};

/** Two past sprints that do not touch: the days between are ordinary days, with their labels. */
export const GapDays: Story = {
  args,
  render: () => (
    <Frame
      axis={build([
        sprint("4", "Sprint 4 · Web team", "2026-10-05", "2026-10-16"),
        sprint("6", "Sprint 6 · Web team", "2026-11-02", "2026-11-13"),
      ])}
      dayWidth={32}
    />
  ),
};

/** Weekends on: a weekend is one solid band behind the labels and the rows, never striped. */
export const WithWeekends: Story = {
  args,
  render: () => (
    <Frame
      axis={build([sprint("7", "Sprint 7", "2026-11-16", "2026-11-27")], true)}
      dayWidth={46}
    />
  ),
};

/** Two sprints back to back over a weekend: the only gap days are the weekend, and it has the band. */
export const WeekendBetweenSprints: Story = {
  args,
  render: () => (
    <Frame
      axis={build(
        [
          sprint("4", "Sprint 4 · Web team", "2026-10-26", "2026-11-06"),
          sprint("6", "Sprint 6 · Web team", "2026-11-09", "2026-11-20"),
        ],
        true,
      )}
      dayWidth={40}
    />
  ),
};

/** A longer gap with weekends on: its working days are plain, its weekends are bands. */
export const WeekendsInALongerGap: Story = {
  args,
  render: () => (
    <Frame
      axis={build(
        [
          sprint("4", "Sprint 4 · Web team", "2026-10-19", "2026-10-30"),
          sprint("6", "Sprint 6 · Web team", "2026-11-16", "2026-11-27"),
        ],
        true,
      )}
      dayWidth={32}
    />
  ),
};

/** The margins before the first sprint and after the last one: ordinary days, the weekend a band across them. */
export const MarginsWithWeekends: Story = {
  args,
  render: () => (
    <Frame
      axis={build(
        [sprint("7", "Sprint 7", "2026-11-16", "2026-11-27")],
        true,
        new Date(2026, 10, 9).getTime(),
      )}
      dayWidth={46}
    />
  ),
};

/** No bracket (iterations without a name row): the days alone. */
export const NoBrackets: Story = {
  args,
  render: () => <Frame axis={{ ...args.axis, brackets: [] }} dayWidth={58} />,
};

/** A narrow zoom: labels only at the start of a week. */
export const Dense: Story = {
  args,
  render: () => <Frame axis={args.axis} dayWidth={26} />,
};

/** The last working day of the current sprint: "1 day left". */
export const LastDay: Story = {
  args,
  render: () => {
    const axis = buildAxis({
      iterations: [sprint("7", "Sprint 7", "2026-11-16", "2026-11-27")],
      workingDays: WEEK,
      now: new Date(2026, 10, 27, 10, 30),
    });
    if (!axis) throw new Error("story axis");
    return <Frame axis={axis} dayWidth={58} />;
  },
};

// Who is off (015 US4): the people off on given days of the current sprint.
const SPRINT_7 = build([sprint("7", "Sprint 7", "2026-11-16", "2026-11-27")]);
const you = { name: "You", you: true };
const person = (name: string, personKey?: string) => ({
  name,
  you: false,
  ...(personKey ? { personKey } : {}),
});
const withOff = (off: Record<string, OffPerson[]>): Axis => ({
  ...SPRINT_7,
  days: SPRINT_7.days.map((d) => (off[d.date] ? { ...d, off: off[d.date]! } : d)),
});

/** Nobody is off: the strip keeps its 28 px, so days off arriving later push nothing. */
export const OffNobody: Story = {
  args,
  render: () => <Frame axis={SPRINT_7} dayWidth={58} off="team" />,
};

/** One, two and three people off: their avatars overlap by 2 px; the tooltip names them (the user last). */
export const OffOneToThree: Story = {
  args,
  render: () => (
    <Frame
      axis={withOff({
        "2026-11-18": [person("Iris Mendel")],
        "2026-11-19": [person("Iris Mendel"), person("Tom Reyes")],
        "2026-11-25": [person("Iris Mendel"), person("Tom Reyes"), person("Maya Okafor")],
      })}
      dayWidth={58}
      off="team"
    />
  ),
};

/** More than three: three avatars (the user's amber ring first) and "+N". */
export const OffMore: Story = {
  args,
  render: () => (
    <Frame
      axis={withOff({
        "2026-11-27": [
          you,
          person("Iris Mendel"),
          person("Maya Okafor"),
          person("Sam Ortega"),
          person("Tom Reyes"),
        ],
      })}
      dayWidth={58}
      off="team"
    />
  ),
};

/** The user alone, amber. */
export const OffYou: Story = {
  args,
  render: () => <Frame axis={withOff({ "2026-11-20": [you] })} dayWidth={58} off="team" />,
};

/** A narrow zoom: fewer avatars fit above a day, and "+N" keeps the count; below 40 px only the count. */
export const OffNarrow: Story = {
  args,
  render: () => (
    <Frame
      axis={withOff({
        "2026-11-18": [person("Iris Mendel"), person("Tom Reyes"), person("Maya Okafor")],
        "2026-11-27": [you, person("Iris Mendel"), person("Tom Reyes"), person("Maya Okafor")],
      })}
      dayWidth={34}
      off="team"
    />
  ),
};

/** Mine: "OFF" in the warning colour over the user's own day off. */
export const OffMine: Story = {
  args,
  render: () => <Frame axis={withOff({ "2026-11-27": [you] })} dayWidth={58} off="mine" />,
};

/** Today (We 25) is the user's day off: in Mine "OFF" hangs on the top edge, clear of the NOW label and the day label. */
export const OffTodayMine: Story = {
  args,
  render: () => <Frame axis={withOff({ "2026-11-25": [you] })} dayWidth={58} off="mine" />,
};

/** Today is a day off in Whole team: the avatars sit in the strip, above everything else. */
export const OffTodayTeam: Story = {
  args,
  render: () => (
    <Frame
      axis={withOff({ "2026-11-25": [you, person("Iris Mendel")] })}
      dayWidth={58}
      off="team"
    />
  ),
};

// Photos (016): the user's own and others', drawn inline; the stories above have none (initials, amber "Y").
const photoOff = withOff({
  "2026-11-17": [person("User 2", "key-2")],
  "2026-11-18": [person("User 3", "key-none")],
  "2026-11-19": [person("User 2", "key-2"), person("User 3", "key-none")],
  "2026-11-20": [you],
  "2026-11-23": [you, person("User 2", "key-2"), person("User 4", "key-4")],
  "2026-11-27": [
    you,
    person("User 2", "key-2"),
    person("User 3", "key-none"),
    person("User 4", "key-4"),
  ],
});

/** The user off with a photo: the amber ring in place of the accent one, the separation line over the next avatar; the others with a photo or initials. */
export const OffPhotos: Story = {
  args,
  decorators: [withPhotos()],
  render: () => <Frame axis={photoOff} dayWidth={58} off="team" />,
};

// 1, 2, 3 and 5 people off at 64 and 32 px a day, with photos (drawn images) and without.
const crowd = (n: number, photos: boolean): OffPerson[] =>
  [
    person("User 2", photos ? "key-2" : undefined),
    person("User 3", photos ? "key-light" : undefined),
    person("User 4", photos ? "key-4" : undefined),
    person("User 5", photos ? "key-dark" : undefined),
    person("User 6", photos ? "key-2" : undefined),
  ].slice(0, n);
const COUNTS = [1, 2, 3, 5];
const crowdOff = (photos: boolean): Axis =>
  withOff(
    Object.fromEntries(
      COUNTS.map((n, i) => [SPRINT_7.days[i + 1]!.date, crowd(n, photos)] as const),
    ),
  );

/** 1, 2, 3 and 5 people off at 64 px, with photos: none covers the next one's edge or the "+N". */
export const OffCrowdPhotos64: Story = {
  args,
  decorators: [withPhotos()],
  render: () => <Frame axis={crowdOff(true)} dayWidth={64} off="team" />,
};
/** The same without photos. */
export const OffCrowd64: Story = {
  args,
  render: () => <Frame axis={crowdOff(false)} dayWidth={64} off="team" />,
};
/** 1, 2, 3 and 5 people at 32 px with photos: only the count shows. */
export const OffCrowdPhotos32: Story = {
  args,
  decorators: [withPhotos()],
  render: () => <Frame axis={crowdOff(true)} dayWidth={32} off="team" />,
};
export const OffCrowd32: Story = {
  args,
  render: () => <Frame axis={crowdOff(false)} dayWidth={32} off="team" />,
};

/** The user off, the photo not yet there (loading, no photo, setting off): today's amber "Y". */
export const OffYouNoPhoto: Story = {
  args,
  render: () => (
    <Frame
      axis={withOff({ "2026-11-20": [you, person("User 2", "key-2")] })}
      dayWidth={58}
      off="team"
    />
  ),
};

/** The user's image cannot be drawn: it is removed and the amber "Y" shows. */
export const OffYouImageCannotBeDrawn: Story = {
  args,
  decorators: [withPhotos("key-broken")],
  render: () => <Frame axis={withOff({ "2026-11-20": [you] })} dayWidth={58} off="team" />,
};

/** Two people of one name, each with their own key and photo: both show. */
export const OffTwoOfOneName: Story = {
  args,
  decorators: [withPhotos()],
  render: () => (
    <Frame
      axis={withOff({
        "2026-11-18": [person("User 2", "key-2"), person("User 2", "key-4")],
        "2026-11-19": [person("User 2"), person("User 2")],
      })}
      dayWidth={58}
      off="team"
    />
  ),
};
