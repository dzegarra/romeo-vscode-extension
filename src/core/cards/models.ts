// The models of the two cards every view shares (018 FR-002, FR-005): what one card draws, whatever the
// view. Ported from the old project's webview-shared/cardModels.ts and workCardTypes.ts. Generalized:
// the BUG/PBI kind is the backlog level and the process's own type name; the PR rows of a card are
// fold rows carrying a PR chip state; the "you" verbs are one your-move flag. Dropped: the CI foot,
// team-rule notes, the review clock, the PR size and the "your move" pill. Pure: no "vscode",
// no React, no name of a process.

import type { PersonKey } from "../avatars/descriptor";
import type { Classified, LevelKind } from "../process/model";
import type { Caution } from "../rules/cautions";
import type { PrWarning } from "../rules/prWarnings";
import type { ItemTrack } from "../track/itemTrack";
import type { Station } from "../track/stations";
import type { CoverageLevel } from "./coverage";
import type { HoverChain } from "./hoverCard";

/** The colour of the card: amber your move, blue in flight, green done, red a broken team rule (023). */
export type CardTone = "amber" | "blue" | "green" | "neutral" | "red";

export type CardDensity = "compact" | "normal";

/** Where the branch of a card is checked out: this window, or another worktree. */
export type HereKind = "current" | "worktree";

/** The state of a pull request as the chip of a fold row tells it (FR-003). */
export type PrChipState = "draft" | "inReview" | "ciFailed" | "ready" | "completed";

/** What the shell of every card (WorkCard) needs: the tone and the flags of its frame. */
export interface CardShell {
  /** Unique in the view: the highlight and the "moved" flash find the card by it ("67145", "review:14021"). */
  key: string;
  /** The work item of the card (the highlight finds the cards by it); a PR to review may have none. */
  workItem?: number;
  tone: CardTone;
  /** Finished: a Completed work item (faded). A pull request is never faded. */
  faded?: boolean;
  /** A completed pull request: the 2 px success frame on the normal background (020 FR-015). */
  completed?: boolean;
  /** Not the work itself: the tasks of a split work item. */
  dashed?: boolean;
  /** The most urgent card of the view: the first row of the Now queue. */
  current?: boolean;
  /** A merged PR or a finished work item: when it finished (ISO). The card keeps its confetti from then (022 FR-017). */
  finishedAt?: string;
}

/** A line about what is in the way: an open predecessor or a blocking tag. */
export interface CardBlocker {
  kind: "tag" | "waits";
  text: string;
  /** Resolving it is the user's move. */
  yourMove?: boolean;
}

/** A pull request of a fold row, told by its chip. */
export interface FoldPullRequest {
  id: number;
  repoId: string;
  chip: PrChipState;
  /** Its page in Azure DevOps, for the right-click menu. */
  url?: string;
  /** What the right-click menu (017) needs, from the fact held: open, draft, its work items. */
  open: boolean;
  draft: boolean;
  workItems: number[];
}

/** A row of the fold of a work item card: a task with the pull requests of its own, or a pull request
 * linked to no task (`kind: "pullRequest"`, one entry in `prs`). */
export interface FoldRow {
  kind: "task" | "pullRequest";
  /** The task's id; the pull request's id on a pull request row. */
  id: number;
  title: string;
  /** The task's state category (a pull request row has none). */
  category?: Classified;
  /** The assignee of a task, the author of a pull request row; absent: unassigned. */
  person?: { name: string; person?: PersonKey };
  prs: FoldPullRequest[];
}

/** A duplicate link of a card: "Duplicate of #67190 · <state>", with the other item's title in the tip. */
export interface CardLink {
  id: number;
  text: string;
  tip: string;
}

/** The branches a task links and where they are checked out (021 FR-014). */
export interface TaskBranch {
  names: string[];
  /** One of them is checked out in this window. */
  here: boolean;
  /** One of them is checked out in another worktree. */
  worktree: boolean;
}

/** The team of the item's sprint, shown only when more than one team is followed (FR-006). */
export interface CardTeam {
  initials: string;
  /** The full name, for the tooltip. */
  name: string;
  /** The index of the colour in the palette, 0 to 5. */
  colour: number;
  /** `romeo-azdo.teams.colors`: a `#rrggbb` the user set for this team; replaces the palette colour. */
  override?: string;
}

/** A team rule alert the user snoozed (054): its message and when it comes back ("until 15:30"). */
export interface CardSnoozed {
  message: string;
  until: string;
}

/** A team rule the item breaks (025): one red line on the card. */
export interface CardAlert {
  /** The rule's id (`RuleId`), for the page to key the line on. */
  rule: string;
  message: string;
}

export interface WorkItemCardModel extends CardShell {
  workItem: number;
  /** The backlog level of the item's type and the type's own name (from the process, never written here). */
  level: LevelKind | "other";
  type: string;
  /** "67145" (the "#" comes from the badge). */
  id: string;
  title: string;
  /** The state the pill shows and its category. */
  state: string;
  category: Classified;
  /** Somebody else's work: the pill does not change the state. */
  readOnly?: boolean;
  /** The user's next move is on this item (the amber tone, the Now queue). */
  yourMove: boolean;
  /** The value of the setting's priority field (FR-012); absent when the setting is off or empty. */
  priority?: string;
  team?: CardTeam;
  /** Absent: unassigned. `uniqueName` is the email of the PersonCard, when the answer had it. */
  assignee?: { name: string; person?: PersonKey; uniqueName?: string };
  /** Its branch is checked out here or in a worktree. */
  here: boolean;
  hereKind?: HereKind;
  /** Asleep (FR-012): the badge text and its tooltip. */
  asleep?: { text: string; title: string };
  /** The parent, when it is not a card of the view. */
  parent?: { id: number; title: string; type: string };
  tags: string[];
  blockers: CardBlocker[];
  /** The tasks line: counts by state category (removed ones left out); absent without tasks. */
  tasks?: { todo: number; doing: number; done: number; prs: number };
  /** The effort of the tasks line, only with an effort role. */
  effort?: string;
  /** One muted line per duplicate link, in both directions (021 FR-016); absent: none. */
  links?: CardLink[];
  /** 025: the team rules the item breaks, one red line each; absent: none or every rule off. */
  alerts?: CardAlert[];
  /** 054: the snoozed alerts of the item, soonest end first; absent: none. */
  snoozed?: CardSnoozed[];
  /** 029: the fields a fill entry can fill on this item (entry field names); absent: none. */
  fillFields?: string[];
  /** The fold: task rows, then the pull requests linked to no task. Empty: no fold. */
  fold: FoldRow[];
  /** What it waits for and what waits for it, for the hover card (FR-010); absent: no chain. */
  chain?: HoverChain;
  /** 038: one track per open PR (3 at most, `more` beyond), merged count, hint, next step. */
  itemTrack: ItemTrack & { more: number };
}

/** A person of a PR card, with the 016 key of the photo. */
export interface CardPerson {
  name: string;
  person?: PersonKey;
}

/** The vote ring of a reviewer: suggestions draws the approved ring, declined none. */
export type CardVote = "approved" | "declined" | "none" | "rejected" | "suggestions" | "wait";

export interface CardReviewer extends CardPerson {
  vote: CardVote;
  /** Solid ring when required, dashed when optional; required reviewers come first. */
  required: boolean;
  /** The user. */
  you: boolean;
  /** The vote, then the role: "User 4 rejected · required", "You have not voted · optional". */
  tip: string;
}

/** review: waiting for the user's review; mine: a PR of the user; reviewed: the user voted. */
export type PullRequestCardRole = "mine" | "review" | "reviewed";

export interface PullRequestCardModel extends CardShell {
  role: PullRequestCardRole;
  hereKind?: HereKind;
  /** Its repository's name, when it is not the one open in VS Code (021 FR-006; the old foreign-repository rule). */
  repo?: string;
  id: number;
  title: string;
  draft: boolean;
  merged: boolean;
  chip: PrChipState;
  /** Every linked work item, for the right-click menu. */
  workItems: number[];
  url?: string;
  /** mine and reviewed: "1 d 2 h", "completed 3 h ago". */
  age?: string;
  /** 021 FR-006: ISO date the active PR was opened, for the age tooltip ("for 3 days"); absent when not known or not active. */
  openedAt?: string;
  /** 021 FR-006: files of the last push ("N+" when `capped`); absent: not read. */
  size?: { files: number; capped: boolean };
  /** 021 FR-007: tests of the last finished CI run; absent: none or unknown. */
  tests?: { passed: number; failed: number; total: number };
  /** 021 FR-007: line coverage of that run, 0 to 100; absent: none or unknown. */
  coverage?: { pct: number; level: CoverageLevel };
  /** 021 FR-007: "Failed at {step}" or "Failed: {test}" with the error line as its tip; absent: none or unknown. */
  failure?: { text: string; tip: string };
  /** review and reviewed: the author. */
  author?: CardPerson;
  /** review: Required or Optional. */
  required?: boolean;
  /** reviewed: the vote of the user. */
  myVote?: CardVote;
  reviewers: CardReviewer[];
  /** Unresolved comment threads; absent when not read. */
  unresolvedComments?: number;
  /** 025 mine: the team rules and branch policy the PR breaks, errors first; absent: none or every rule off. */
  warnings?: PrWarning[];
  /** 025: the age and file count highlights, the rule in the text (tooltip); never block the PR; absent: none. */
  cautions?: Caution[];
  /** 025 review and reviewed: the rules the PR breaks as one note worded for a reviewer, one line each; absent: none. */
  reviewerNote?: string[];
  /** 054: the team rule warnings or reviewer note lines the user snoozed, soonest end first; absent: none. */
  snoozed?: CardSnoozed[];
  /** The six stations of the pull request. */
  stations: Station[];
}

/** What the button of a card needs to be drawn; the host adds what it posts when clicked. */
export interface CardAction {
  label: string;
  /** Still enabled, but drawn amber. */
  warn?: boolean;
}

/** The tone of a work item card from what is known of it: your move first, then finished, else in flight. */
export function toneOf(card: {
  yourMove: boolean;
  category: Classified;
  inFlight: boolean;
}): CardTone {
  if (card.yourMove) return "amber";
  if (card.category === "Completed") return "green";
  return card.inFlight ? "blue" : "neutral";
}

/** Required reviewers first, each group in its own order (FR-005). */
export function requiredFirst<T extends { required: boolean }>(reviewers: readonly T[]): T[] {
  return [...reviewers.filter((r) => r.required), ...reviewers.filter((r) => !r.required)];
}
