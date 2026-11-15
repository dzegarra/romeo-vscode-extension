import { PullRequestCard } from "../components/index.ts";
import type { PullRequestCardModel } from "../protocol.ts";
import { post } from "../vscode.ts";

// A pull request card as the page draws it (Now and PRs tabs): its actions post to the host.

export const prUnfoldKey = (key: string) => `pr:${key}`;

export function prCardElement(
  c: PullRequestCardModel,
  opts: { compact: boolean; selected: boolean; level: number },
) {
  const { key, ...card } = c;
  return (
    <PullRequestCard
      key={key}
      {...card}
      pullRequestKey={key}
      level={opts.level}
      density={opts.compact ? "compact" : "normal"}
      selected={opts.selected}
      onOpen={() => post({ type: "openPullRequest", key })}
      onCopyLink={() => post({ type: "copyPullRequestLink", key })}
    />
  );
}

/** The card under an event (a work item or a pull request), when the event is on the card itself. */
export function cardElementOf(target: HTMLElement): HTMLElement | null {
  const row = target.closest<HTMLElement>('[role="treeitem"]');
  return row?.hasAttribute("data-density") ? row : null;
}

/** The unfold key of a card element: `wi:<id>` or `pr:<key>`. */
export function unfoldKeyOf(card: HTMLElement): string | undefined {
  const pr = card.dataset["prKey"];
  if (pr) return prUnfoldKey(pr);
  const id = card.dataset["id"];
  return id ? `wi:${id}` : undefined;
}
