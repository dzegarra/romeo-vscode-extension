import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { NEW, SCRUM } from "../../../../design/data.ts";
import readme from "./README.md?raw";
import { componentDocs, inList, fluid } from "../storyFrames.tsx";
import {
  COMPLETED,
  FOLD_ROWS,
  NORMAL,
  foldPr,
  lonePr,
  MORE_THAN_THREE,
  NOT_KNOWN,
  ONE_OPEN,
  ONLY_MERGED,
  OPEN_AND_MERGED,
  REOPENED,
  TWO_OPEN,
  UNKNOWN_STATE,
  YOUR_MOVE,
  cardProps,
  hintOf,
} from "./storyCards.ts";
import { WorkItemCard } from "./WorkItemCard.tsx";

const meta = {
  title: "Cards/WorkItemCard",
  component: WorkItemCard,
  args: {
    ...cardProps(NORMAL),
    tasks: NORMAL.tasks ?? [],
    onChangeState: fn(),
    onOpenDetails: fn(),
    onOpenPullRequest: fn(),
  },
  argTypes: { density: { control: "inline-radio", options: ["normal", "compact"] } },
  decorators: [inList, fluid],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof WorkItemCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = {};
/** The next move is the user's: the amber tone, CI failed on their PR. */
export const YourMove: Story = { args: cardProps(YOUR_MOVE) };
export const Completed: Story = { args: cardProps(COMPLETED) };
export const Removed: Story = {
  args: cardProps(COMPLETED, {
    category: "Removed",
    state: "Removed",
    tone: "neutral",
    dashed: true,
    faded: true,
  }),
};
/** A state the process no longer has: a dashed pill; the track says the links were not read. */
export const UnknownState: Story = {
  args: cardProps(UNKNOWN_STATE, { state: "Ready for QA", category: "Unknown", ...NOT_KNOWN }),
};
/** 038: one quiet row per open PR (id, bars, station), then the caption naming the next step. */
export const OneOpenPr: Story = { args: cardProps(NORMAL, ONE_OPEN) };
/** 038: two open PRs at different stations; the caption names the most urgent action. */
export const TwoOpenPrs: Story = { args: cardProps(NORMAL, TWO_OPEN) };
/** 038: one open PR in flight and two merged. */
export const OpenAndMerged: Story = { args: cardProps(NORMAL, OPEN_AND_MERGED) };
/** 038: every PR merged, the item still in its first state: Finish. */
export const OnlyMerged: Story = { args: cardProps(NORMAL, ONLY_MERGED) };
/** 038: moved back after its merge: "Reopened after merge" in the warning colour. */
export const ReopenedAfterMerge: Story = { args: cardProps(NORMAL, REOPENED) };
/** 038: a started item with no PR says how far its branch got. */
export const NoBranchYet: Story = { args: cardProps(NORMAL, hintOf("No branch yet")) };
export const LocalBranch: Story = { args: cardProps(NORMAL, hintOf("Local branch")) };
export const PushedBranch: Story = { args: cardProps(NORMAL, hintOf("feature/team-cache")) };
/** 038: three PRs drawn of five, "+2 more". */
export const MoreThanThreeOpen: Story = { args: cardProps(NORMAL, MORE_THAN_THREE) };
/** The first row of the Now queue: the amber double frame. */
export const Current: Story = { args: cardProps(YOUR_MOVE, { current: true }) };
/** What is in the way: a blocking tag, a duplicate, and a predecessor that is not done. */
export const Blockers: Story = {
  args: cardProps(NORMAL, {
    tags: ["Blocked"],
    blockers: [
      { kind: "tag", text: "Tag: Blocked" },
      { kind: "tag", text: "Duplicate of #14 · Closed" },
      { kind: "waits", text: "Waits on #16 · User 2 · Active" },
    ],
  }),
};
/** 021 US3: the muted duplicate line, both directions, the other item's title as its tooltip. */
export const DuplicateOf: Story = {
  args: cardProps(NORMAL, {
    links: [{ id: 14, text: "Duplicate of #14 · Done", tip: "Duplicate of #14: Points table" }],
  }),
};
export const DuplicatedBy: Story = {
  args: cardProps(NORMAL, {
    links: [
      { id: 15, text: "Duplicated by #15 · Active", tip: "Duplicated by #15: Score board" },
      { id: 16, text: "Duplicated by #16 · New", tip: "Duplicated by #16: Scores" },
    ],
  }),
};
/** Somebody else's item: the state is a label, not a button. */
export const OtherPersons: Story = {
  args: cardProps(SCRUM.groups[1]!.cards[0]!, { readOnly: true, assignee: { name: "User 2" } }),
};
export const Priority: Story = { args: cardProps(NORMAL, { priority: "1" }) };
export const PriorityTwo: Story = { args: cardProps(NORMAL, { priority: "2" }) };
/** Two followed teams: the team badge shows. */
export const TwoTeams: Story = {
  args: cardProps(NORMAL, { team: { initials: "PL", name: "Platform Team", colour: 2 } }),
};
/** In progress with no change for 6 working days: the zZ badge before the state. */
export const Asleep: Story = {
  args: cardProps(NORMAL, {
    asleep: { text: "zZ 6d", title: "No change for 6 working days" },
  }),
};
export const Unassigned: Story = {
  args: cardProps(NORMAL, { assignee: undefined }),
};
export const NoTasks: Story = {
  args: cardProps({ ...NORMAL, state: NEW }, { tasks: undefined, effort: undefined }),
};
export const HereCurrent: Story = {
  args: cardProps(NORMAL, { here: true, hereKind: "current" }),
};
export const HereWorktree: Story = {
  args: cardProps(NORMAL, { here: true, hereKind: "worktree" }),
};
export const Selected: Story = { args: { selected: true } };
export const Loading: Story = { args: { skeleton: true } };

/** 019 head row: id, team, avatar, priority, then the here mark and the state pill; tags below. */
export const HeadRow: Story = {
  args: cardProps(NORMAL, {
    priority: "1",
    tags: ["Blocked", "UX"],
    team: { initials: "PL", name: "Platform Team", colour: 2 },
    here: true,
    hereKind: "current",
  }),
};

export const Compact: Story = { args: { density: "compact" } };
/** 019 compact head: id, avatar, title, then the here mark and the state dot. */
export const CompactHead: Story = {
  args: {
    ...cardProps(NORMAL, { here: true, hereKind: "current", priority: "1" }),
    density: "compact",
  },
};
export const CompactTwoOpenPrs: Story = {
  args: { ...cardProps(NORMAL, TWO_OPEN), density: "compact" },
};
export const CompactOpenAndMerged: Story = {
  args: { ...cardProps(NORMAL, OPEN_AND_MERGED), density: "compact" },
};
export const CompactReopened: Story = {
  args: { ...cardProps(NORMAL, REOPENED), density: "compact" },
};
export const CompactNoBranchYet: Story = {
  args: { ...cardProps(NORMAL, hintOf("No branch yet")), density: "compact" },
};
export const CompactYourMove: Story = { args: { ...cardProps(YOUR_MOVE), density: "compact" } };
export const CompactUnknownState: Story = {
  args: { ...cardProps(UNKNOWN_STATE), density: "compact" },
};
export const CompactHere: Story = {
  args: { ...cardProps(NORMAL, { here: true, hereKind: "current" }), density: "compact" },
};
export const CompactUnassigned: Story = {
  args: { ...cardProps(NORMAL, { assignee: undefined }), density: "compact" },
};
export const CompactSelected: Story = { args: { density: "compact", selected: true } };
export const CompactLoading: Story = { args: { density: "compact", skeleton: true } };

const prCount = (fold: typeof FOLD_ROWS) => fold.flatMap((r) => r.prs).length;
const withFold = (fold: typeof FOLD_ROWS) =>
  cardProps(NORMAL, { fold, tasks: { todo: 1, doing: 1, done: 1, prs: prCount(fold) } });
const ONE_OF_EACH = [
  lonePr(71, "Draft pull request", "draft"),
  lonePr(72, "In review pull request", "inReview"),
  lonePr(73, "CI failed pull request", "ciFailed"),
  lonePr(74, "Ready pull request", "ready"),
  lonePr(75, "Completed pull request", "completed"),
];

/** The fold closed: bar, summary, PR count, chevron. */
export const FoldClosed: Story = { args: withFold(FOLD_ROWS) };
/** US2 independent test: a task whose PR is a draft, and a PR on the item itself. */
export const FoldOpen: Story = {
  args: {
    ...withFold([
      { ...FOLD_ROWS[2]!, prs: [foldPr(58, "draft")] },
      lonePr(61, "Show the saved cards at checkout", "inReview"),
    ]),
    foldOpen: true,
  },
};
/** Every row of the fold: a task with a completed PR, a failed CI, a draft, and a PR on the item. */
export const FoldFull: Story = { args: { ...withFold(FOLD_ROWS), foldOpen: true } };
/** One of each chip state. */
export const FoldChipStates: Story = { args: { ...withFold(ONE_OF_EACH), foldOpen: true } };
/** A PR the store has no fact for has no chip: its task row shows none. */
export const FoldUnknownPr: Story = {
  args: {
    ...cardProps(NORMAL, {
      fold: FOLD_ROWS.map((r) => (r.kind === "task" ? { ...r, prs: [] } : r)).slice(0, 3),
    }),
    foldOpen: true,
  },
};
/** No task and no PR: the line says so and has no fold. */
export const FoldNone: Story = {
  args: cardProps({ ...NORMAL, state: NEW }, { tasks: undefined, fold: [] }),
};
/** Compact has no tasks line: the count only. */
export const CompactWithFold: Story = {
  args: { ...withFold(FOLD_ROWS), density: "compact" },
};

/** 021 US3: the task rows of the fold carry the branch icon before the avatar. */
export const FoldBranches: Story = {
  args: {
    ...withFold(FOLD_ROWS),
    foldOpen: true,
    tasks: (NORMAL.tasks ?? []).map((t, i) => ({
      ...t,
      ...(i === 0 ? { branch: { names: ["feature/52"], here: false, worktree: false } } : {}),
      ...(i === 1 ? { branch: { names: ["feature/57"], here: true, worktree: false } } : {}),
      ...(i === 2 ? { branch: { names: ["feature/58"], here: false, worktree: true } } : {}),
    })),
  },
};
/** 025: a team rule the item breaks, one red line. */
export const OneAlert: Story = {
  args: cardProps(NORMAL, { alerts: [{ rule: "noTasks", message: "Has no tasks" }] }),
};
export const ThreeAlerts: Story = {
  args: cardProps(NORMAL, {
    alerts: [
      { rule: "noTasks", message: "Has no tasks" },
      { rule: "prWithoutTask", message: "PR 14021 has no task" },
      { rule: "tasksOpenWhenFinished", message: "Tasks are open but the item is Done" },
    ],
  }),
};
/** 029: a value left on a reopened item; the Clear fix is in "Fix a broken team rule…", the card has no button. */
export const ReopenedValueAlert: Story = {
  args: cardProps(NORMAL, {
    alerts: [
      {
        rule: "fillReopened",
        message:
          'Is Active but "Fixed in build" is still 0.24.63+ (reopened? a new value is proposed when it is Resolved again)',
      },
    ],
  }),
};
/** Compact: the red count; the messages are its tooltip. */
export const CompactAlerts: Story = {
  args: {
    ...cardProps(NORMAL, {
      alerts: [
        { rule: "noTasks", message: "Has no tasks" },
        { rule: "prWithoutTask", message: "PR 14021 has no task" },
      ],
    }),
    density: "compact",
  },
};
const SNOOZED_A = { message: "Has no tasks", until: "until 15:30" };
const SNOOZED_B = { message: "PR 14021 has no task", until: "until 15:30" };
const SNOOZED_C = { message: "Acceptance criteria is empty", until: "until Thu 18 Dec" };
/** 054: one alert still shown, one snoozed: the chip after the red line. */
export const OneAlertOneSnoozed: Story = {
  args: cardProps(NORMAL, {
    alerts: [{ rule: "noTasks", message: "Acceptance criteria is empty" }],
    snoozed: [SNOOZED_A],
  }),
};
/** 054: several snoozed; the tooltip lists each with its end, soonest first. */
export const SeveralSnoozed: Story = {
  args: cardProps(NORMAL, { snoozed: [SNOOZED_A, SNOOZED_B, SNOOZED_C] }),
};
/** 054: every alert snoozed: no red line left, only the chip. */
export const AllSnoozed: Story = {
  args: cardProps(NORMAL, { alerts: undefined, snoozed: [SNOOZED_A, SNOOZED_B] }),
};
/** 054: compact: the bell and the count after the red count. */
export const CompactSnoozed: Story = {
  args: {
    ...cardProps(NORMAL, {
      alerts: [{ rule: "noTasks", message: "Has no tasks" }],
      snoozed: [SNOOZED_B, SNOOZED_C],
    }),
    density: "compact",
  },
};
