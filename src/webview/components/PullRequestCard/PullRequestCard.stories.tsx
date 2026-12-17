import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { COMPLETED_PR, SCRUM_PRS } from "../../../../design/data.ts";
import type { CardCiRun } from "../../../core/ci/runFoot.ts";
import type {
  CardReviewer,
  CardVote,
  PullRequestCardModel as CoreCard,
} from "../../../core/cards/models.ts";
import type { EventNote } from "../../protocol.ts";
import { designCardOf, designPropsOf, designStations } from "../../myWork/prCardDesign.ts";
import { PHASES } from "../PhaseTimeline/phasesFixture.ts";
import { componentDocs, inList, inTree, width } from "../storyFrames.tsx";
import { cardProps, NORMAL } from "../WorkItemCard/storyCards.ts";
import { PullRequestCard, type LinkedEntry, type LinkedWorkItem } from "./PullRequestCard.tsx";

const meta = {
  title: "Cards/PullRequestCard",
  component: PullRequestCard,
  decorators: [inList, inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof PullRequestCard>;
export default meta;
type Story = StoryObj<typeof meta>;

const [changes, ciFailed, ciRunning, waiting, ready, auto, draft] = SCRUM_PRS.mine as [
  ...typeof SCRUM_PRS.mine,
];
const [required, optional] = SCRUM_PRS.reviews as [...typeof SCRUM_PRS.reviews];

/** The work item the pull requests link to (24), as the page finds it among its cards. */
const item = cardProps(NORMAL);
const linked24: LinkedWorkItem = {
  id: 24,
  title: NORMAL.title,
  type: item.type,
  state: item.state,
  team: { name: "Checkout", initials: "CHE", colour: 2 },
};
/** The other items a pull request links to: same look, their own ids and titles. */
const other = (id: number, title: string): LinkedWorkItem => ({ ...linked24, id, title });
const linked31 = other(31, "Show the delivery estimate in the basket");
const linked33 = other(33, "Handle a declined card without losing the basket");
const linked35 = other(35, "Cache the shipping rates for a minute");
const withLink = (
  p: ReturnType<typeof designPropsOf>,
  linked: readonly LinkedEntry[] = [linked24],
) => ({
  ...p,
  linked,
});

const props = (c: typeof required, more?: Parameters<typeof designCardOf>[1]) =>
  withLink(designPropsOf(c!, more));

// ---- Reviews (009): your role, then every reviewer's ring, and the open comments
export const ReviewRequired: Story = {
  args: props(required, { unresolvedComments: 3 }),
};
export const ReviewOptional: Story = { args: props(optional) };
export const ReviewHovered: Story = { args: { ...props(required), hovered: true } };
export const ReviewUpdatedSinceVote: Story = {
  args: { ...props({ ...required!, updatedSinceVote: true }), updatedSinceVote: true },
};
const reviewed = { ...optional!, required: undefined, waitedDays: undefined, overdue: undefined };
export const ReviewedApproved: Story = {
  args: props({ ...reviewed, vote: { label: "You approved", kind: "approve" } }),
};
export const ReviewedWaiting: Story = {
  args: props({ ...reviewed, vote: { label: "You are waiting for the author", kind: "wait" } }),
};

// ---- Mine (008): the age, the reviewers, the status and what holds it
export const MineCiFailed: Story = {
  args: props({ ...ciFailed!, ciFailed: true }, { hereKind: "current", unresolvedComments: 1 }),
};
export const MineChangesRequested: Story = {
  args: props(changes, { unresolvedComments: 2 }),
};
export const MineWaiting: Story = { args: props(waiting) };
export const MineCiRunning: Story = { args: props(ciRunning) };
/** Next (020 FR-001): blocked, amber when the move is yours (board prs-020-1, 300 px). */
export const MineNextFeedbackAndBuild: Story = { args: props(ciFailed) };
export const MineNextApproval: Story = { args: props(waiting) };
export const MineNextDraft: Story = { args: props(draft) };
/** Ready, auto-complete and unknown evaluations carry no Next: no line. */
export const MineNextNoneWhenReady: Story = { args: { ...props(ready), next: undefined } };
export const MineNextNoneWhenAuto: Story = { args: { ...props(auto), next: undefined } };
export const MineNextNoneWhenUnknown: Story = { args: { ...props(waiting), next: undefined } };
export const MineNextLong260: Story = {
  args: {
    ...props(changes),
    next: "Resolve the conflicts · Answer User 2's feedback · Fix the build · Get 1 more approval",
  },
  decorators: [width(260)],
};
// ---- Behind and Retarget notes (020 US2, board prs-020-2): idle, busy, refused; the compact card has none
const behind = { count: 3, target: "main" };
const retargetMerged = {
  kind: "merged" as const,
  target: "feature/saved-cards",
  byPr: 41,
  base: "main",
};
const retargetGone = { kind: "gone" as const, target: "feature/old-api", base: "main" };
export const MineBehind: Story = { args: { ...props(waiting), behind } };
export const MineBehindOne: Story = {
  args: { ...props(waiting), behind: { count: 1, target: "main" } },
};
export const MineBehindBusy: Story = {
  args: { ...props(waiting), behind, write: { action: "restartMerge", state: "busy" } },
};
export const MineBehindRefused: Story = {
  args: {
    ...props(waiting),
    behind,
    write: {
      action: "restartMerge",
      state: "refused",
      message: "Not restarted: the branch got a new push since. Refresh and try again.",
    },
  },
};
export const MineBehind260: Story = {
  args: { ...props(waiting), behind },
  decorators: [width(260)],
};
export const MineRetargetMerged: Story = {
  args: { ...props(waiting), retarget: retargetMerged, next: "Get User 4's approval" },
};
export const MineRetargetGone: Story = {
  args: { ...props(waiting), retarget: retargetGone, next: undefined },
};
export const MineRetargetBusy: Story = {
  args: {
    ...props(waiting),
    retarget: retargetGone,
    next: undefined,
    write: { action: "retarget", state: "busy" },
  },
};
export const MineRetargetRefused: Story = {
  args: {
    ...props(waiting),
    retarget: retargetMerged,
    write: {
      action: "retarget",
      state: "refused",
      message: "Not retargeted: its target is now release/2. Refresh to see it.",
    },
  },
};
export const MineRetargetRefused260: Story = {
  args: {
    ...props(waiting),
    retarget: retargetMerged,
    write: {
      action: "retarget",
      state: "failed",
      message: "Not retargeted: its target is now release/2. Refresh to see it.",
    },
  },
  decorators: [width(260)],
};
/** Compact draws neither note (the Next line is not drawn there either). */
export const CompactBehind: Story = {
  args: { ...props(waiting), behind, density: "compact" },
};
export const CompactRetarget: Story = {
  args: { ...props(waiting), retarget: retargetGone, density: "compact" },
};
export const MineReady: Story = { args: props(ready) };
export const MineAutoComplete: Story = { args: props({ ...auto!, autoComplete: true }) };
/** A draft nobody reviews yet: "no reviewers yet". */
export const MineDraftNoReviewers: Story = { args: props(draft) };
/** Merged, its phases not read (or the read failed): the stations, all passed. */
export const Merged: Story = { args: props(COMPLETED_PR) };
/** Merged and unfolded: the timeline of its phases replaces the stations. */
export const MergedTimeline: Story = { args: { ...props(COMPLETED_PR), phases: PHASES } };
/** Merged, unfolded, its threads being read: a skeleton where the timeline goes. */
export const MergedTimelineLoading: Story = {
  args: { ...props(COMPLETED_PR), phasesPending: true },
};
/** The card of a worktree branch, and one with no work item card on the page (draws only what is known). */
export const HereWorktree: Story = {
  args: props(waiting, { hereKind: "worktree" }),
};
export const NoLinkedWorkItem: Story = { args: designPropsOf(waiting!) };

// ---- Linked work items (canvas v208): the head draws two, "+N" lists the rest
export const LinkedOne: Story = { args: props(waiting) };
export const LinkedTwo: Story = { args: withLink(designPropsOf(waiting!), [linked24, linked31]) };
/** 1, 2 and 4 items: two badges and "+2". */
export const LinkedFour: Story = {
  args: withLink(designPropsOf(waiting!), [linked24, linked31, linked33, linked35]),
};
/** The "+N" list open: the caption, one row per item and the hint. */
export const LinkedMoreListOpen: Story = {
  args: {
    ...withLink(designPropsOf(waiting!), [linked24, linked31, linked33, linked35]),
    linkedOpen: "more",
  },
};
export const LinkedFourNarrow260: Story = {
  args: withLink(designPropsOf(waiting!), [linked24, linked31, linked33, linked35]),
  decorators: [width(260)],
};
/** An item the page does not hold: neutral badge, grey "Reading #31…" while it is read once. */
export const LinkedMissingReading: Story = {
  args: {
    ...withLink(designPropsOf(waiting!), [linked24, { id: 31, missing: "reading" }]),
    linkedOpen: 31,
  },
};
export const LinkedMissingFailed: Story = {
  args: {
    ...withLink(designPropsOf(waiting!), [linked24, { id: 31, missing: "failed" }]),
    linkedOpen: 31,
  },
};
export const LinkedMissingUnavailable: Story = {
  args: {
    ...withLink(designPropsOf(waiting!), [linked24, { id: 31, missing: "unavailable" }]),
    linkedOpen: 31,
  },
};
export const Selected: Story = { args: { ...props(ciFailed), selected: true } };

// ---- Widths and density (010 FR-013)
/** 260 px: the head wraps, the rings stay at the right. */
export const Narrow260: Story = {
  args: props(required, { unresolvedComments: 3 }),
  decorators: [width(260)],
};
export const CompactReview: Story = { args: { ...props(required), density: "compact" } };
export const CompactMine: Story = {
  args: {
    ...props({ ...ciFailed!, ciFailed: true }, { unresolvedComments: 1 }),
    density: "compact",
  },
};
/** Compact never draws Next. */
export const CompactNext: Story = { args: { ...props(ciFailed), density: "compact" } };
export const CompactDraft: Story = { args: { ...props(draft), density: "compact" } };
export const CompactReady: Story = { args: { ...props(ready), density: "compact" } };
export const CompactReviewed: Story = {
  args: {
    ...props({ ...reviewed, vote: { label: "You approved", kind: "approve" } }),
    density: "compact",
  },
};
export const CompactMerged: Story = { args: { ...props(COMPLETED_PR), density: "compact" } };

// ---- The vote rings: colour is the vote, solid required, dashed optional
const VARIANTS: [CardVote, boolean, string][] = [
  ["approved", true, "User 2"],
  ["approved", false, "User 3"],
  ["rejected", true, "User 4"],
  ["wait", false, "User 5"],
  ["none", true, "User 6"],
  ["none", false, "User 7"],
  ["suggestions", false, "User 8"],
];
const WORDS: Record<CardVote, string> = {
  approved: "approved",
  declined: "declined",
  none: "has not voted",
  rejected: "rejected",
  suggestions: "approved with suggestions",
  wait: "waits for the author",
};
const rows = (list: typeof VARIANTS): CardReviewer[] =>
  list.map(([vote, isRequired, name]) => ({
    name,
    vote,
    required: isRequired,
    you: false,
    tip: `${name} ${WORDS[vote]} · ${isRequired ? "required" : "optional"}`,
  }));
const ringBase = props(waiting, { reviewers: rows(VARIANTS) });
/** Every vote, required (solid) then optional (dashed). */
export const VoteRings: Story = { args: ringBase };
/** The ring of a reviewer on hover: 3 px, growing into its offset; nothing around it moves. */
export const RingHover: Story = { args: { ...ringBase, ringHover: 2 } };
export const RingHoverOptional: Story = { args: { ...ringBase, ringHover: 3 } };
/** Keyboard focus on a ring does the same as hover (the ring takes focus in the play). */
export const RingFocus: Story = {
  args: ringBase,
  play: ({ canvasElement }) => {
    canvasElement.querySelectorAll<HTMLElement>("[data-reviewer]")[2]?.focus();
  },
};
export const OneOfEach: Story = {
  args: props(required, { reviewers: rows([VARIANTS[0]!, VARIANTS[3]!]) }),
};
export const StationsAllPassed: Story = {
  args: props(ready, { stations: designStations(6, "inFlight") }),
};

// ---- Review clock (020 US3, board prs-020-2 section 3): fresh, due soon, overdue; none while CI runs or on an optional review
const clock = {
  fresh: { pct: 30, tone: "fresh" as const, at: "due Thu 14:30", short: "3 d left" },
  soon: { pct: 85, tone: "soon" as const, at: "due tomorrow 14:30", short: "5 h left" },
  overdue: {
    pct: 100,
    tone: "overdue" as const,
    at: "overdue since Mon 10:00",
    short: "overdue by 2 d",
  },
};
export const ReviewClockFresh: Story = { args: { ...props(required), clock: clock.fresh } };
export const ReviewClockSoon: Story = { args: { ...props(required), clock: clock.soon } };
export const ReviewClockOverdue: Story = { args: { ...props(required), clock: clock.overdue } };
export const ReviewClockOverdue260: Story = {
  args: { ...props(required), clock: clock.overdue },
  decorators: [
    (Story) => (
      <div style={{ width: 260, maxWidth: "100%" }}>
        <Story />
      </div>
    ),
  ],
};
/** A review whose CI runs has no clock: the review starts after CI. */
export const ReviewClockCiRunning: Story = {
  args: {
    ...props({ ...required!, statusLabel: "CI running", statusId: "ci" }),
  },
};
/** Compact keeps its height; the due text takes the status text's place (amber, red); fresh leaves it. */
export const CompactReviewClockFresh: Story = {
  args: { ...props(required), clock: clock.fresh, density: "compact" },
};
export const CompactReviewClockSoon: Story = {
  args: { ...props(required), clock: clock.soon, density: "compact" },
};
export const CompactReviewClockOverdue: Story = {
  args: { ...props(required), clock: clock.overdue, density: "compact" },
};

// ---- Review notes (020 US4, board prs-020-2 section 4): after the clock, review cards only
const verifyItems = [linked31, linked33];
const allNotes = {
  reviewNotes: {
    completes: true as const,
    myComments: { open: 2 },
    autoComplete: true as const,
  },
  verify: verifyItems,
  clock: clock.soon,
};
const at260 = [
  (Story: () => React.JSX.Element) => (
    <div style={{ width: 260, maxWidth: "100%" }}>
      <Story />
    </div>
  ),
];
export const ReviewNotesAll: Story = { args: { ...props(required), ...allNotes } };
export const ReviewNotesCompletes: Story = {
  args: { ...props(required), reviewNotes: { completes: true } },
};
export const ReviewNotesComments: Story = {
  args: { ...props(required), reviewNotes: { myComments: { open: 2 } } },
};
export const ReviewNotesCommentsOne: Story = {
  args: { ...props(required), reviewNotes: { myComments: { open: 1 } } },
};
export const ReviewNotesAutoComplete: Story = {
  args: { ...props(required), reviewNotes: { autoComplete: true } },
};
export const ReviewNotesVerify: Story = {
  args: { ...props(required), verify: verifyItems },
};
export const ReviewNotesAll260: Story = {
  args: { ...props(required), ...allNotes },
  decorators: at260,
};

// ---- Repository, size, tests, coverage, failure and age (021 US2, FR-006 to FR-011)
const OPENED = new Date(Date.now() - (3 * 24 + 4) * 3_600_000).toISOString();
const facts = {
  repo: "billing-service",
  size: { files: 12, capped: false },
  tests: { passed: 128, failed: 0, total: 128 },
  coverage: { pct: 82.4, level: "good" as const },
  openedAt: OPENED,
};
/** Every part present: repository chip, "12 files", tests and coverage; the age's tooltip says "Open for 3 days 4 hours". */
export const MineFacts: Story = { args: props(waiting, facts) };
/** Nothing known of the run or the size: none of the parts is drawn. */
export const MineFactsUnknown: Story = { args: props(waiting) };
/** A failed CI: the cause in red (its error as the tooltip), the tests that failed, and the size capped. */
export const MineFactsCiFailed: Story = {
  args: props(
    { ...ciFailed!, ciFailed: true },
    {
      ...facts,
      size: { files: 100, capped: true },
      tests: { passed: 120, failed: 8, total: 128 },
      coverage: undefined,
      failure: { text: "Failed at Run unit tests", tip: "Error: expected 3 but received 4" },
    },
  ),
};
/** A CI run without tests or coverage: only the size. */
export const MineFactsNoTests: Story = {
  args: props(waiting, { size: { files: 4, capped: false }, openedAt: OPENED }),
};
export const MineFactsReview: Story = {
  args: { ...props(required, facts), clock: clock.soon },
};
export const MineFacts260: Story = { args: props(waiting, facts), decorators: [width(260)] };
/** Compact (US2 scenario 1): chip, title, repository icon, time left; the strip, tests, warning and info icons. */
export const CompactFacts: Story = {
  args: {
    ...props(required, { ...facts, unresolvedComments: 2 }),
    clock: clock.overdue,
    density: "compact",
  },
};
export const CompactFactsCiFailed: Story = {
  args: {
    ...props(
      { ...ciFailed!, ciFailed: true },
      {
        repo: "billing-service",
        tests: { passed: 120, failed: 8, total: 128 },
        failure: { text: "Failed at Run unit tests", tip: "Error" },
      },
    ),
    density: "compact",
  },
};
export const CompactFactsUnknown: Story = { args: { ...props(waiting), density: "compact" } };

// ---- The CI run going (024 PRCARD-8)
const runFoot = (ci: CardCiRun) => ({
  ...props(ciRunning),
  runFoot: { ci },
});
const at300 = [width(300)];
/** Running: the bar is the share of the usual duration, then the step and the time left. */
export const RunFootRunning: Story = {
  decorators: at300,
  args: runFoot({
    state: "running",
    runId: 4821,
    pct: 46,
    late: false,
    text: "Run tests · 20/43 · ≈ 4 min left",
    tip: "CI running · run 4821 · At Test › Run tests · step 20 of 43 · ends ≈ 16:32",
  }),
};
/** Past the usual duration: full amber bar, "longer than usual". */
export const RunFootRunningLate: Story = {
  decorators: at300,
  args: runFoot({
    state: "running",
    runId: 4821,
    pct: 100,
    late: true,
    text: "Run tests · 20/43 · longer than usual (~8 min)",
    tip: "CI running · run 4821",
  }),
};
/** Queued: no agent yet, muted, no bar. */
export const RunFootWaiting: Story = {
  decorators: at300,
  args: runFoot({
    state: "queued",
    runId: 4821,
    late: false,
    text: "waiting for an agent",
    tip: "CI queued · run 4821",
  }),
};
/** Running with no usual duration: no bar, the step and how long it has run. */
export const RunFootUnknownEnd: Story = {
  decorators: at300,
  args: runFoot({
    state: "running",
    runId: 4821,
    late: false,
    text: "Run tests · 20/43 · running 3 min",
    tip: "CI running · run 4821 · At Test › Run tests · step 20 of 43",
  }),
};
/** A long step name: the text takes two lines, then cuts; the tooltip has it all. */
export const RunFootLongStep: Story = {
  decorators: at300,
  args: runFoot({
    state: "running",
    runId: 4821,
    pct: 46,
    late: false,
    text: "Integration tests (billing-service, eu-west, retry 2) · 20/43 · ≈ 4 min left, waiting for the shared database fixtures to be restored on the agent",
    tip: "CI running · run 4821 · At Test › Integration tests (billing-service, eu-west, retry 2) · step 20 of 43",
  }),
};

// 025: team rules. Warnings (mine), cautions (age, file count), the reviewer note (review, reviewed).
const withCard = (c: typeof waiting, extra: Partial<ReturnType<typeof props>["card"]>) => {
  const a = props(c);
  return { ...a, card: { ...a.card, ...extra } };
};
const sized = { files: 42, capped: false };
const ageCaution = {
  kind: "age" as const,
  text: "Open for 9 days · team rule: finish a PR within 5 days",
};
const sizeCaution = {
  kind: "size" as const,
  text: "42 files · team rule: keep PRs small, at most 30",
};
export const MineWarningError: Story = {
  args: withCard(waiting, {
    warnings: [
      {
        rule: "requireLinkedWorkItem",
        text: "No work item linked",
        severity: "error",
        concern: "pr",
      },
      {
        rule: "requiredChanges",
        text: "Missing the label team-x",
        severity: "error",
        concern: "merge",
      },
    ],
  }),
};
export const MineWarning: Story = {
  args: withCard(waiting, {
    warnings: [
      {
        rule: "titlePattern",
        text: "The title does not follow the convention",
        severity: "warning",
        concern: "pr",
      },
    ],
  }),
};
export const AddLabel: Story = {
  name: "Add label",
  args: {
    ...withCard(waiting, {
      warnings: [
        {
          rule: "requiredChanges",
          subject: "build notes",
          text: 'No build notes change (build-notes/*-notes.md) nor the label "no-build-notes"',
          severity: "warning",
          concern: "pr",
          action: { addLabel: "no-build-notes" },
        },
      ],
    }),
    onAddLabel: () => undefined,
  },
};
export const MineCautionAge: Story = {
  args: withCard(waiting, { age: "9d", cautions: [ageCaution] }),
};
export const MineCautionSize: Story = {
  args: withCard(waiting, { size: sized, cautions: [sizeCaution] }),
};
export const MineCautionBoth: Story = {
  args: withCard(waiting, {
    age: "9d",
    size: sized,
    cautions: [ageCaution, sizeCaution],
  }),
};
export const ReviewerNoteOne: Story = {
  args: withCard(required, { reviewerNote: ["It has no linked work item: ask the author"] }),
};
export const ReviewerNoteSeveral: Story = {
  args: withCard(required, {
    reviewerNote: [
      "It has no linked work item: ask the author",
      "42 files, more than the team's 30: consider asking to split it",
      "The title does not follow the convention",
    ],
  }),
};

// ---- Events (052 board "PullRequestCard events"): what changed in one box, the waiting states outside it
const ev = (notes: EventNote[], dismissible = true) => ({ events: { notes, dismissible } });
const mine = props(waiting);
const toReview = props(required);
const sevenMine: EventNote[] = [
  { kind: "newComments", count: 3, authors: ["User 2", "User 4"] },
  { kind: "openCount", from: 2, to: 4 },
  { kind: "vote", votes: [{ name: "User 4", vote: 10 }] },
  { kind: "reviewers", changes: [{ change: "added", name: "User 5" }] },
];
export const EventsMineNewComment: Story = {
  args: { ...mine, ...ev([{ kind: "newComments", count: 1, authors: ["User 2"] }]) },
};
export const EventsMineNewComments: Story = {
  args: { ...mine, ...ev([{ kind: "newComments", count: 3, authors: ["User 2", "User 4"] }]) },
};
export const EventsMineOpenCount: Story = {
  args: { ...mine, ...ev([{ kind: "openCount", from: 2, to: 3 }]) },
};
export const EventsMineReopened: Story = {
  args: { ...mine, ...ev([{ kind: "reopened", count: 1 }]) },
};
export const EventsMineVotes: Story = {
  args: {
    ...mine,
    ...ev([
      {
        kind: "vote",
        votes: [
          { name: "User 4", vote: 10 },
          { name: "User 4", vote: 5 },
          { name: "User 4", vote: -5 },
          { name: "User 4", vote: -10 },
        ],
      },
    ]),
  },
};
export const EventsMineReviewers: Story = {
  args: {
    ...mine,
    ...ev([
      {
        kind: "reviewers",
        changes: [
          { change: "required", name: "User 5" },
          { change: "removed", name: "User 3" },
          { change: "declined", name: "User 3" },
          { change: "optional", name: "User 5" },
        ],
      },
    ]),
  },
};
/** Several at once: one box, a glyph per note. */
export const EventsMineSeveral: Story = { args: { ...mine, ...ev(sevenMine) } };
/** Dismissed (or opened from Romeo): the box goes, the rest of the card stays. */
export const EventsMineDismissed: Story = { args: { ...mine } };
export const EventsMineWaitingForReviewers: Story = {
  args: { ...mine, ...ev([{ kind: "waitingForReviewers" }]) },
};
export const EventsMineWaitingAfterNotes: Story = {
  args: { ...mine, ...ev([...sevenMine, { kind: "waitingForReviewers" }]) },
};
/** `clearWhen` `nextRead`: no dismiss control. */
export const EventsMineNoDismiss: Story = {
  args: { ...mine, ...ev([{ kind: "newComments", count: 1, authors: ["User 2"] }], false) },
};
/** Threads unknown: only the vote and the reviewers (from the PR list), no comment notes, no waiting. */
export const EventsMineThreadsUnknown: Story = {
  args: {
    ...mine,
    ...ev([{ kind: "vote", votes: [{ name: "User 3", vote: -5 }] }]),
  },
};

// ---- Review notes (052 US2): replied, resolved, new commits, waiting for your feedback
export const EventsReviewReplied: Story = {
  args: { ...toReview, ...ev([{ kind: "replied", count: 1 }]) },
};
export const EventsReviewRepliedMany: Story = {
  args: { ...toReview, ...ev([{ kind: "replied", count: 2 }]) },
};
export const EventsReviewResolved: Story = {
  args: { ...toReview, ...ev([{ kind: "resolved", count: 1 }]) },
};
export const EventsReviewNewCommits: Story = {
  args: { ...toReview, ...ev([{ kind: "newCommits" }]) },
};
export const EventsReviewWaitingForFeedback: Story = {
  args: { ...toReview, ...ev([{ kind: "waitingForFeedback" }]) },
};
/** Waiting first, then the box, then 020's notes (the "replies since" mark is gone: `replied` says it). */
export const EventsReviewSeveral: Story = {
  args: {
    ...toReview,
    ...ev([
      { kind: "waitingForFeedback" },
      { kind: "newCommits" },
      { kind: "replied", count: 2 },
      { kind: "resolved", count: 1 },
    ]),
    reviewNotes: { myComments: { open: 2 } },
  },
};
/** Dismissed: the waiting state stays until you vote or comment. */
export const EventsReviewDismissed: Story = {
  args: {
    ...toReview,
    ...ev([{ kind: "waitingForFeedback" }]),
    reviewNotes: { myComments: { open: 2 } },
  },
};
/** Threads unknown: the commits from the stored source commit; no replies, resolved or waiting. */
export const EventsReviewThreadsUnknown: Story = {
  args: { ...toReview, ...ev([{ kind: "newCommits" }]) },
};

// ---- Compact: one 6 px dot at the end of the head, its notes in the native tooltip
export const CompactEventsMine: Story = {
  args: { ...mine, ...ev(sevenMine), density: "compact" },
};
export const CompactEventsReview: Story = {
  args: {
    ...toReview,
    ...ev([{ kind: "waitingForFeedback" }, { kind: "newCommits" }, { kind: "replied", count: 2 }]),
    density: "compact",
  },
};
/** Dismissed, still waiting for your feedback: the dot is amber. */
export const CompactEventsWaitingForFeedback: Story = {
  args: { ...toReview, ...ev([{ kind: "waitingForFeedback" }]), density: "compact" },
};
/** "Waiting for reviewers" alone draws no dot. */
export const CompactEventsWaitingForReviewers: Story = {
  args: { ...mine, ...ev([{ kind: "waitingForReviewers" }]), density: "compact" },
};

// ---- 054: snoozed team rule warnings
const SNOOZED_WARNING = { message: "No work item linked", until: "until 15:30" };
const SNOOZED_NOTE = { message: "Has no description", until: "until Thu 18 Dec" };
const withSnoozed = (p: ReturnType<typeof props>, more: Partial<CoreCard>) => ({
  ...p,
  card: { ...p.card, ...more },
});
/** 054 mine: one warning still shown, one snoozed: the chip after the warning list. */
export const MineWarningSnoozed: Story = {
  args: withSnoozed(props(waiting), {
    warnings: [
      {
        rule: "titlePattern",
        text: "Title does not follow the team convention",
        severity: "warning",
        concern: "pr",
      },
    ],
    snoozed: [SNOOZED_WARNING],
  }),
};
/** 054 review: the reviewer line snoozed: the chip in its place. */
export const ReviewReviewerLineSnoozed: Story = {
  args: withSnoozed(props(required), { snoozed: [SNOOZED_NOTE] }),
};
/** 054 mine: the only warning snoozed: no warning line and no "Ready to merge", only the chip. */
export const MineNotReadySnoozed: Story = {
  args: withSnoozed(props(waiting), { warnings: undefined, snoozed: [SNOOZED_WARNING] }),
};
