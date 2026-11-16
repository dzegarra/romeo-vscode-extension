// The votes of a review (009 story 2, API-PR-2, API-PR-12): the four the user can give, their
// labels and what each one does, and **Reset vote** (0). Pure: the quick pick is in
// vscode/reviewActions.ts.

export type VoteValue = 10 | 5 | -5 | -10;
export type VoteKind = "approve" | "wait" | "reject";

interface VoteDef {
  value: VoteValue;
  /** The pick's label: the action. */
  label: string;
  /** What the card and the notice say after: "You approved". */
  voted: string;
  kind: VoteKind;
  /** What the vote does, shown under it in the pick (FR-004, constitution III). */
  effect: string;
}

export const VOTES: readonly VoteDef[] = [
  {
    value: 10,
    label: "Approve",
    voted: "You approved",
    kind: "approve",
    effect: "Approves the pull request as it is. The author sees your approval.",
  },
  {
    value: 5,
    label: "Approve with suggestions",
    voted: "You approved with suggestions",
    kind: "approve",
    effect: "Approves it and asks for small changes the author can make or ignore.",
  },
  {
    value: -5,
    label: "Wait for author",
    voted: "You are waiting for the author",
    kind: "wait",
    effect: "You are not approving yet: you wait for the author's changes.",
  },
  {
    value: -10,
    label: "Reject",
    voted: "You rejected it",
    kind: "reject",
    effect: "Rejects the pull request. The author sees your rejection.",
  },
];

const NO_VOTE = "No vote";

/** The pick's words for a vote; undefined for a value Azure DevOps could add one day. */
export function voteLabel(value: number): string | undefined {
  if (value === 0) return NO_VOTE;
  return VOTES.find((v) => v.value === value)?.label;
}

/** The same vote said after the fact (a card of the history, the notice after voting). */
export function votedText(value: number): string | undefined {
  return VOTES.find((v) => v.value === value)?.voted;
}

export function voteKind(value: number): VoteKind | undefined {
  return VOTES.find((v) => v.value === value)?.kind;
}

export interface VotePickItem {
  key: string;
  label: string;
  description?: string;
  detail: string;
}

/** The pick: the four votes, and **Reset vote** only when I have voted. */
export function votePickItems(current: number): VotePickItem[] {
  const items: VotePickItem[] = VOTES.map((v) => ({
    key: String(v.value),
    label: v.label,
    ...(v.value === current ? { description: "Your current vote" } : {}),
    detail: v.effect,
  }));
  if (current !== 0 && voteLabel(current) !== undefined)
    items.push({
      key: "0",
      label: "Reset vote",
      detail: "Takes your vote back: you are a reviewer who has not voted.",
    });
  return items;
}

/** The value of a pick's key; undefined for anything the pick did not offer. */
export function voteOf(key: string): number | undefined {
  if (key === "0") return 0;
  return VOTES.find((v) => String(v.value) === key)?.value;
}
