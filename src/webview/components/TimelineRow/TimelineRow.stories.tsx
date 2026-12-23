import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { useEffect, useState, type ComponentType } from "react";
import { T } from "../../../../design/data.ts";
import { buildTimeScale } from "../../../core/board/timeScale.ts";
import type { TimelineRow as Row } from "../../../core/timeline/types.ts";
import { DEFAULT_DAY_WIDTH, gridVars } from "../dayGrid.ts";
import { Button } from "../Button/Button.tsx";
import { BoardGrid } from "../BoardGrid/BoardGrid.tsx";
import { OPEN_AND_MERGED, REOPENED, TWO_OPEN } from "../WorkItemCard/storyCards.ts";
import { TimelineRow } from "./TimelineRow.tsx";

const meta = {
  title: "Rows/TimelineRow",
  component: TimelineRow,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 0, padding: 8 },
  },
  decorators: [
    (Story) => (
      <div
        style={{
          ...gridVars(DEFAULT_DAY_WIDTH, 12),
          ["--label-width" as string]: "300px",
        }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TimelineRow>;
export default meta;
type Story = StoryObj<typeof meta>;

const active = {
  name: "Active",
  category: "InProgress",
  color: "#007acc",
} as const;
const item = (id: number, title: string, extra: Partial<Row> = {}): Row => ({
  id: `i${id}`,
  kind: "item",
  label: {
    ref: { kind: "item", id, type: T.UserStory, state: active },
    abbrev: "US",
    title,
    next: { text: "CI · failed", tone: "yourMove" },
    here: true,
  },
  spans: [
    {
      from: 0,
      to: 2,
      kind: "state",
      label: "New",
      notStarted: "light",
      colour: "#b2b2b2",
    },
    { from: 2, to: 5, kind: "state", label: "Active", colour: "#007acc" },
    {
      from: 5,
      to: 7.5,
      kind: "state",
      label: "In review",
      dashed: true,
      colour: "#007acc",
    },
  ],
  marks: [
    {
      at: 8,
      kind: "conflict",
      tone: "warn",
      count: 1,
      tooltip: ["Merge conflicts"],
    },
  ],
  expandable: false,
  ...extra,
});

const pr: Row = {
  id: "p41",
  kind: "pr",
  label: {
    ref: {
      kind: "pr",
      id: 41,
      prState: "active",
      needsYou: "Waiting for your review",
    },
    linkedRef: { kind: "item", id: 129, type: T.Task, state: active },
    abbrev: "Task",
    pr: { id: 41, abbrev: "PR" },
    sprint: { name: "Sprint 12", start: "2026-11-23", finish: "2026-12-04", status: "current" },
    title: "Write the CSV rows",
    state: "Active",
    next: { text: "Waiting for your review", tone: "yourMove" },
  },
  spans: [
    {
      from: 1,
      to: 3,
      kind: "phase",
      phase: "draft",
      label: "Draft",
      colour: "#007acc",
    },
    {
      from: 3,
      to: 6,
      kind: "phase",
      phase: "review",
      label: "Review",
      colour: "#007acc",
    },
  ],
  marks: [],
  expandable: false,
};

const done: Row = item(130, "Export the report", {
  marks: [{ at: 8, kind: "finish", tone: "ok", count: 1, tooltip: ["Done Fr 20"] }],
  label: {
    ref: {
      kind: "item",
      id: 130,
      type: T.UserStory,
      state: { name: "Done", category: "Completed", color: "#339933" },
    },
    title: "Export the report",
  },
});
const removed: Row = {
  ...done,
  id: "i131",
  marks: [
    {
      at: 4,
      kind: "finish",
      tone: "bad",
      count: 1,
      tooltip: ["Removed Th 19"],
    },
  ],
};

/** A pull request waiting for the user's vote (US3): its bar runs from the publication to now. */
const review: Row = {
  id: "rrepo/52",
  kind: "review",
  label: {
    ref: {
      kind: "pr",
      id: 52,
      prState: "active",
      needsYou: "Waiting for your review",
    },
    title: "Retry webhooks that time out",
    meta: "User 2 · published Th 19",
  },
  spans: [
    {
      from: 3.2,
      to: 7.4,
      kind: "phase",
      waiting: true,
      label: "Waiting for your vote",
    },
  ],
  marks: [],
  action: { kind: "checkout", label: "Checkout", key: "repo/52" },
  expandable: false,
};

const noop = () => undefined;
const base = { density: "normal", dayCount: 12 } as const;
/** Not started bars (T052): light 18 %, strong 38 % dark / 50 % light, custom 55 %. */
const notStartedRow = (id: number, how: "light" | "strong" | "custom", colour: string): Row =>
  item(id, `Not started: ${how}`, {
    spans: [
      { from: 0, to: 3, kind: "state", label: "New", notStarted: how, colour },
      { from: 3, to: 6, kind: "state", label: "Active", colour: "#007acc" },
    ],
  });
export const NotStartedLight: Story = {
  args: { ...base, row: notStartedRow(160, "light", "#b2b2b2") },
};
export const NotStartedStrong: Story = {
  args: { ...base, row: notStartedRow(161, "strong", "#b2b2b2") },
};
export const NotStartedCustom: Story = {
  args: { ...base, row: notStartedRow(162, "custom", "#d13438") },
};

export const Review: Story = { args: { ...base, row: review } };
export const ReviewCompact: Story = {
  args: { ...base, density: "compact", row: review },
};
export const Normal: Story = {
  args: { ...base, row: item(124, "Export the sprint report as CSV") },
};
/** 038: the next line is the card's caption: the user's move is amber; the hover holds the PR rows. */
const nextRow = (
  id: number,
  title: string,
  next: NonNullable<Row["label"]["next"]>,
  track?: typeof TWO_OPEN.itemTrack,
): Row => {
  const row = item(id, title);
  return { ...row, label: { ...row.label, title, next, ...(track ? { hover: { track } } : {}) } };
};
export const NextYourMove: Story = {
  args: {
    ...base,
    row: nextRow(
      125,
      "Split the CSV export into pages",
      { text: "Fix CI · !123", tone: "yourMove" },
      TWO_OPEN.itemTrack,
    ),
  },
};
/** In flight: muted, with the PR number. */
export const NextInFlight: Story = {
  args: {
    ...base,
    row: nextRow(
      126,
      "Retry webhooks that time out",
      { text: "CI · running · !126", tone: "inFlight" },
      OPEN_AND_MERGED.itemTrack,
    ),
  },
};
/** Moved back after its merge: the warning colour, nobody's move. */
export const NextReopened: Story = {
  args: {
    ...base,
    row: nextRow(
      127,
      "Keep the column order after a refresh",
      { text: "Reopened after merge", tone: "yourMove" },
      REOPENED.itemTrack,
    ),
  },
};
/** A started item with no PR: its branch hint, in the not-reached colour. */
export const NextBranchHint: Story = {
  args: {
    ...base,
    row: nextRow(128, "Add a filter by tag", {
      text: "Branch · no branch yet",
      tone: "notReached",
    }),
  },
};
export const NextYourMoveCompact: Story = {
  args: {
    ...base,
    density: "compact",
    row: nextRow(125, "Split the CSV export into pages", {
      text: "Fix CI · !123",
      tone: "yourMove",
    }),
  },
};
/** Two or more iterations are drawn: the sprint chip comes first on line 2. */
export const WithSprint: Story = {
  args: {
    ...base,
    row: {
      ...item(100, "Add the retry policy"),
      label: {
        ...item(100, "Add the retry policy").label,
        sprint: {
          name: "Sprint 12",
          start: "2026-11-23",
          finish: "2026-12-04",
          status: "current",
        },
      },
    },
  },
};

/** 022 FR-001: line 1 (badge with abbreviation, sprint, state, here, next), line 2 the title. */
const sprint12 = {
  name: "Sprint 12",
  start: "2026-11-23",
  finish: "2026-12-04",
  status: "current",
} as const;
export const TwoLineItem: Story = {
  args: {
    ...base,
    row: item(123, "Export the sprint report as CSV", {
      expandable: true,
      label: { ...item(123, "").label, title: "Export the sprint report as CSV", sprint: sprint12 },
    }),
    onToggle: noop,
  },
};
export const TwoLinePullRequest: Story = { args: { ...base, row: pr } };
export const TwoLineNoSprint: Story = {
  args: { ...base, row: item(140, "Let people pick the report columns before the export runs") },
};
export const TwoLineCompact: Story = {
  args: {
    ...base,
    density: "compact",
    row: item(123, "Export the sprint report as CSV", {
      label: { ...item(123, "").label, title: "Export the sprint report as CSV", sprint: sprint12 },
    }),
  },
};

/** 022: an expanded parent and its PR child (48 px, two lines: task and PR badges, sprint, state / title). */
export const TwoLineExpandedWithPr: Story = {
  args: {
    ...base,
    row: {
      ...item(123, "Export the sprint report as CSV"),
      expandable: true,
      expanded: true,
      children: [{ ...pr, label: { ...pr.label, sprint: undefined, sprintName: "Sprint 12" } }],
    },
    onToggle: noop,
  },
};

export const Compact: Story = {
  args: {
    ...base,
    density: "compact",
    row: item(124, "Export the sprint report as CSV"),
  },
};
export const PullRequest: Story = { args: { ...base, row: pr } };
export const PullRequestCompact: Story = {
  args: { ...base, density: "compact", row: pr },
};
export const Approximate: Story = {
  args: {
    ...base,
    row: item(125, "History cut short", {
      spans: [
        {
          from: 0,
          to: 6,
          kind: "state",
          label: "Active",
          colour: "#007acc",
          approximate: true,
        },
      ],
      marks: [],
    }),
  },
};
export const Asleep: Story = {
  args: {
    ...base,
    row: item(126, "Nothing moved for days", {
      spans: [
        {
          from: 0,
          to: 8,
          kind: "state",
          label: "Active",
          colour: "#007acc",
          asleep: true,
          asleepDays: 6,
        },
      ],
      marks: [],
      side: { text: "asleep 6 days", tone: "warn" },
    }),
  },
};
export const Loading: Story = {
  args: {
    ...base,
    row: item(127, "Fetching its history", {
      busy: true,
      spans: [],
      marks: [],
    }),
  },
};
export const Flashed: Story = {
  args: { ...base, flashed: true, row: item(129, "Jumped to") },
};
export const Completed: Story = { args: { ...base, row: done } };
export const Removed: Story = { args: { ...base, row: removed } };
export const CompletedCompact: Story = {
  args: { ...base, density: "compact", row: done },
};
export const Child: Story = {
  args: { ...base, row: { ...item(124, "Parent"), children: [pr, done] } },
};
export const ChildCompact: Story = {
  args: {
    ...base,
    density: "compact",
    row: { ...item(124, "Parent"), children: [pr, done] },
  },
};

const openable = (expanded: boolean, extra: Partial<Row> = {}): Row =>
  item(124, "Export the sprint report as CSV", {
    expandable: true,
    expanded,
    ...extra,
  });
export const Collapsed: Story = {
  args: { ...base, row: openable(false), onToggle: noop },
};
export const Expanded: Story = {
  args: { ...base, row: openable(true), onToggle: noop },
};
export const AutoExpandedNeedsYou: Story = {
  args: {
    ...base,
    row: openable(true, {
      label: {
        ...item(124, "").label,
        title: "Export the sprint report as CSV",
        next: { text: "Waiting for your review", tone: "yourMove" },
      },
    }),
    onToggle: noop,
  },
};
export const CollapsedCompact: Story = {
  args: { ...base, density: "compact", row: openable(false), onToggle: noop },
};

/** Replay the motion: the button (or "Auto") opens and closes the children again and again. */
function Replay() {
  const [expanded, setExpanded] = useState(false);
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => setExpanded((e) => !e), 1600);
    return () => clearInterval(id);
  }, [auto]);
  const row = openable(expanded, { children: expanded ? [pr, done] : [] });
  return (
    <div>
      <div style={{ display: "flex", gap: 8, padding: 8 }}>
        <Button variant="secondary" compact onClick={() => setExpanded((e) => !e)}>
          {expanded ? "Collapse" : "Expand"}
        </Button>
        <Button variant="secondary" compact onClick={() => setAuto((a) => !a)}>
          {auto ? "Stop auto" : "Auto"}
        </Button>
      </div>
      <TimelineRow {...base} row={row} onToggle={(_id, want) => setExpanded(want)} />
      <TimelineRow {...base} row={item(125, "A row below")} />
    </div>
  );
}
export const ExpandCollapse: Story = {
  args: { ...base, row: openable(false) },
  render: () => <Replay />,
};
export const AsleepCompact: Story = {
  args: { ...Asleep.args, density: "compact" },
};

/**
 * The hover look forced on three rows (parent, child task, PR) over the frosted pinned strip, to
 * check the 8% tint. No pseudo-states addon is installed, so a story-only style repeats the
 * `.row:hover` declarations for rows inside `[data-force-hover]` (class names are stable).
 */
const hoverTint = `
[data-force-hover] .bu-TimelineRow__row .bu-TimelineRow__label,
[data-force-hover] .bu-TimelineRow__row .bu-TimelineRow__lane {
  background: color-mix(in srgb, var(--fg) 8%, transparent);
}`;
const task: Row = item(129, "Child task", {
  label: {
    ...item(129, "Child task").label,
    ref: { kind: "item", id: 129, type: T.Task, state: active },
  },
});
export const Hovered: Story = {
  args: { ...base, row: item(124, "Parent") },
  render: () => (
    <div data-force-hover style={{ background: "color-mix(in srgb, var(--fg) 4%, var(--bg))" }}>
      <style>{hoverTint}</style>
      <TimelineRow
        {...base}
        row={{
          ...item(124, "Parent work item"),
          expandable: true,
          expanded: true,
          children: [task, pr],
        }}
        onToggle={noop}
      />
    </div>
  ),
};

// Another person's rows (015 US2): read-only, with what links them to you after the bar.
const readOnlyItem = (extra: Partial<Row> = {}): Row => ({
  ...item(141, "Throttle requests by token bucket", {
    label: {
      ...item(141, "x").label,
      title: "Throttle requests by token bucket",
      next: undefined,
      here: undefined,
    },
  }),
  id: "iris/141",
  readOnly: true,
  ...extra,
});
export const ReadOnlyLinkYourMove: Story = {
  args: {
    ...base,
    row: readOnlyItem({ linkText: "your review 5 h", linkTone: "need" }),
  },
};
export const ReadOnlyLinkWaiting: Story = {
  args: {
    ...base,
    row: readOnlyItem({ linkText: "your #124 waits on it", linkTone: "link" }),
  },
};
export const ReadOnlyCollapsed: Story = {
  args: {
    ...base,
    row: readOnlyItem({
      expandable: true,
      expanded: false,
      linkText: "Iris waits",
      linkTone: "need",
    }),
    onToggle: noop,
  },
};
export const ReadOnlyCompact: Story = {
  args: {
    ...base,
    density: "compact",
    row: readOnlyItem({ linkText: "your review 5 h", linkTone: "need" }),
  },
};
/** A review row of another person has no Checkout, whatever the model carries. */
export const ReadOnlyReviewNoCheckout: Story = {
  args: { ...base, row: { ...review, readOnly: true } },
};

const waitsForIris: Row = {
  ...review,
  id: "iris/r52",
  readOnly: true,
  action: undefined,
  label: {
    ...review.label,
    ref: { kind: "pr", id: 52, prState: "active" },
    meta: "User 2 · required",
  },
  spans: [
    {
      from: 3.2,
      to: 7.4,
      kind: "phase",
      waiting: true,
      label: "Waiting for Iris's review",
    },
  ],
};
/** WAITING FOR REVIEW of another person (015 US3): read-only, label "<author> · required". */
export const WaitingForPerson: Story = { args: { ...base, row: waitsForIris } };
export const WaitingForPersonCompact: Story = {
  args: { ...base, density: "compact", row: waitsForIris },
};
/** The user's PR waits for them: "your PR" in the link colour. */
export const WaitingForPersonYourPr: Story = {
  args: {
    ...base,
    row: {
      ...waitsForIris,
      label: { ...waitsForIris.label, meta: "your PR", metaTone: "you" },
    },
  },
};
/** The publication is still read: the bar starts at creation, faded, with "reading…". */
export const WaitingForPersonPublicationLoading: Story = {
  args: {
    ...base,
    row: {
      ...waitsForIris,
      busy: true,
      spans: [{ ...waitsForIris.spans[0]!, approximate: true }],
    },
  },
};

const DAYS_OFF_SCALE = buildTimeScale({ from: 20_000, to: 20_011, pxPerDay: DEFAULT_DAY_WIDTH });

/**
 * The person's days off (015 US4): the stripes lie over the rows
 * and lets the pointer through: the bar, the badge and the buttons under it stay usable.
 */
export const OnDaysOff: Story = {
  decorators: [
    (Story) => (
      <div style={{ overflowX: "auto" }}>
        <Story />
      </div>
    ),
  ],
  args: { ...base, row: item(124, "Export the sprint report as CSV") },
  render: (args) => (
    <div style={{ position: "relative" }}>
      <TimelineRow {...args} />
      <TimelineRow {...args} row={{ ...args.row, id: "i125" }} />
      <div style={{ position: "absolute", top: 0, bottom: 0, left: 300, pointerEvents: "none" }}>
        <BoardGrid
          scale={DAYS_OFF_SCALE}
          personDaysOff={[{ top: 0, from: 20_003, to: 20_005, title: "You · off Th 19 – Fr 20" }]}
        />
      </div>
    </div>
  ),
};

/** A narrow first column and day width: the bar, the vote and the note all fit in 300 px. */
const scroll = (Story: ComponentType) => (
  <div style={{ ...gridVars(17, 12), ["--label-width" as string]: "96px" }}>
    <Story />
  </div>
);
/** 022 FR-003: a PR waiting for the user: a time note where Checkout was, no button. */
const waitingNoted = (id: number, text: string, tone: "fresh" | "soon" | "overdue"): Row => ({
  ...review,
  id: `rrepo/${id}`,
  action: undefined,
  label: { ...review.label, ref: { kind: "pr", id, prState: "active" } },
  spans: [{ ...review.spans[0]!, from: 0.5, to: 3.5 }],
  note: { text, tone },
});
export const WaitingFresh: Story = {
  decorators: [scroll],
  args: { ...base, row: waitingNoted(60, "due Mon 10:00 · 2 days left", "fresh") },
};
export const WaitingSoon: Story = {
  decorators: [scroll],
  args: { ...base, row: waitingNoted(61, "due Mon 10:00 · 5 h left", "soon") },
};
/** 022 FR-021: the bars of a waiting PR by urgency: fresh (wait + dashed forecast), due soon, overdue. */
const waitingBars = (spans: Row["spans"], note: NonNullable<Row["note"]>): Row => ({
  ...waitingNoted(64, note.text, note.tone as "fresh" | "soon" | "overdue"),
  spans,
});
const bar = (from: number, to: number, extra: Partial<Row["spans"][number]> = {}) => ({
  from,
  to,
  kind: "phase" as const,
  waiting: true,
  label: "Waiting for your vote",
  ...extra,
});
export const WaitingBarsFresh: Story = {
  decorators: [scroll],
  args: {
    ...base,
    row: waitingBars([bar(0.5, 1.5), bar(1.5, 3, { dashed: true })], {
      text: "due Mon 10:00 · 2 days left",
      tone: "fresh",
    }),
  },
};
export const WaitingBarsDueSoon: Story = {
  decorators: [scroll],
  args: {
    ...base,
    row: waitingBars([bar(0.5, 2.5, { waitTone: "dueSoon" }), bar(2.5, 3, { dashed: true })], {
      text: "due Mon 10:00 · 5 h left",
      tone: "soon",
    }),
  },
};
export const WaitingBarsOverdue: Story = {
  decorators: [scroll],
  args: {
    ...base,
    row: waitingBars([bar(0.5, 2), bar(2, 3.5, { waitTone: "overdue" })], {
      text: "overdue 3 h",
      tone: "overdue",
    }),
  },
};
export const WaitingCompact: Story = {
  decorators: [scroll],
  args: {
    ...base,
    density: "compact",
    row: waitingNoted(63, "due Mon 10:00 · 5 h left", "soon"),
  },
};
export const WaitingOverdue: Story = {
  decorators: [scroll],
  args: { ...base, row: waitingNoted(62, "overdue 3 h", "overdue") },
};

/** 022 FR-004: a PR the user voted on: the waiting bar to the vote, a thin line after it, faded. */
const reviewed = (id: number, tone: "ok" | "warn" | "bad", note?: Row["note"]): Row => ({
  ...review,
  id: `vrepo/${id}`,
  action: undefined,
  faded: true,
  label: { ...review.label, ref: { kind: "pr", id, prState: "active" }, meta: "User 2" },
  spans: [
    { from: 0.5, to: 2, kind: "phase", waiting: true, label: "Waited for your review" },
    { from: 2, to: 3.5, kind: "phase", afterVote: true, label: "After your vote" },
  ],
  marks: [{ at: 2, kind: "vote", tone, count: 1, tooltip: ["You approved · Th 19"] }],
  ...(note ? { note } : {}),
});
export const Reviewed: Story = { args: { ...base, row: reviewed(70, "ok") } };
export const ReviewedMerged: Story = {
  decorators: [scroll],
  args: {
    ...base,
    row: {
      ...reviewed(71, "ok", { text: "✓ merged Mon 3", tone: "closed" }),
      label: { ...review.label, ref: { kind: "pr", id: 71, prState: "merged" }, meta: "User 2" },
    },
  },
};
export const ReviewedAbandoned: Story = {
  decorators: [scroll],
  args: {
    ...base,
    row: {
      ...reviewed(72, "warn", { text: "abandoned Mon 3", tone: "closed" }),
      label: { ...review.label, ref: { kind: "pr", id: 72, prState: "abandoned" }, meta: "User 2" },
    },
  },
};
export const ReviewedLongTitle: Story = {
  decorators: [scroll],
  args: {
    ...base,
    row: {
      ...reviewed(73, "ok", { text: "✓ merged Mon 3", tone: "closed" }),
      label: {
        ...review.label,
        ref: { kind: "pr", id: 73, prState: "merged" },
        title: "Retry webhooks that time out after the gateway restarts and the queue is drained",
        meta: "User 2",
      },
    },
  },
};
