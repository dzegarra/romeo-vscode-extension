// What a click on a card posts (018 FR-008). Ported from the old project's webview-shared/cardActions.ts:
// the id in the head and a task row open the Details panel; a PR chip opens the pull request. The CI run
// is not here: it opens from 017's chip menu. Same shapes as the `openDetails` and `openPullRequest`
// messages of the page protocol (a test pins that). Pure.

import { prKey } from "../pullRequests/facts";

export type CardOpenMessage = { type: "openDetails"; id: number };
export type CardPullRequestMessage = { type: "openPullRequest"; key: string };

/** The id in the head of a card, and a task row: the Details panel of that work item. */
export const idClickMessage = (id: number): CardOpenMessage => ({ type: "openDetails", id });

/** The chip of a pull request: its page, by the key the facts use. */
export const chipClickMessage = (pr: { repoId: string; id: number }): CardPullRequestMessage => ({
  type: "openPullRequest",
  key: prKey(pr.repoId, pr.id),
});
