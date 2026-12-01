import { PullRequestCard, type LinkedWorkItem } from "../components/index.ts";
import type { PullRequestCardModel, SidebarViewModel } from "../protocol.ts";
import { post } from "../vscode.ts";

// A pull request card as the page draws it (Now and PRs tabs): its actions post to the host.

export const prUnfoldKey = (key: string) => `pr:${key}`;

/** The work item a pull request links to, from the cards the page holds; none: the card draws less. */
export type LinkedLookup = (id: number | undefined) => LinkedWorkItem | undefined;

/** The work item cards of the view model by id (work, closed and working on). */
export function linkedLookup(model: SidebarViewModel): LinkedLookup {
  const byId = new Map<number, LinkedWorkItem>();
  const add = (c: {
    id: number;
    title: string;
    type: LinkedWorkItem["type"];
    state: LinkedWorkItem["state"];
    card?: { team?: LinkedWorkItem["team"] };
  }) => {
    if (byId.has(c.id)) return;
    byId.set(c.id, {
      id: c.id,
      title: c.title,
      type: c.type,
      state: c.state,
      ...(c.card?.team ? { team: c.card.team } : {}),
    });
  };
  for (const g of model.work.groups) for (const c of [...g.cards, ...g.closed]) add(c);
  for (const c of model.now?.workingOn ?? []) add(c);
  return (id) => (id === undefined ? undefined : byId.get(id));
}

export function prCardElement(
  c: PullRequestCardModel,
  opts: { compact: boolean; selected: boolean; level: number; linked?: LinkedLookup },
) {
  const { key } = c;
  const linked = opts.linked?.(c.card.workItem);
  return (
    <PullRequestCard
      key={key}
      card={c.card}
      statusLabel={c.statusLabel}
      tone={c.tone}
      statusId={c.statusId}
      {...(c.autoComplete ? { autoComplete: true } : {})}
      {...(c.ciFailed ? { ciFailed: true } : {})}
      {...(c.updatedSinceVote ? { updatedSinceVote: true } : {})}
      {...(c.vote ? { vote: c.vote } : {})}
      {...(linked ? { linked } : {})}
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
