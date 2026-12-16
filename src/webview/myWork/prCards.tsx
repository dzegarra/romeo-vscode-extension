import { memo } from "react";
import { PullRequestCard, type LinkedEntry, type LinkedWorkItem } from "../components/index.ts";
import type { PrWriteState } from "../components/PullRequestCard/PullRequestCard.tsx";
import type { CardModel, PullRequestCardModel, SidebarViewModel } from "../protocol.ts";
import { post } from "../vscode.ts";

// A pull request card as the page draws it (Now and PRs tabs): its actions post to the host.

export const prUnfoldKey = (key: string) => `pr:${key}`;

/** A work item a pull request links to: what the page holds of it, or why it draws less. */
export type LinkedLookup = (id: number) => LinkedEntry;

/**
 * The work items a pull request links to, by id: the cards of the view model (work, closed, working
 * on and their tasks), then the items the host read up front (`model.linked`). An id the page lacks
 * is still being read.
 */
export function linkedLookup(
  model: Pick<SidebarViewModel, "work" | "now" | "linked">,
): LinkedLookup {
  const byId = new Map<number, LinkedEntry>();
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
  const addCard = (c: CardModel) => {
    add(c);
    for (const t of c.tasks ?? []) add(t);
  };
  for (const g of model.work.groups) for (const c of [...g.cards, ...g.closed]) addCard(c);
  for (const c of model.now?.workingOn ?? []) addCard(c);
  for (const l of Object.values(model.linked ?? {})) {
    if (byId.has(l.id)) continue;
    byId.set(l.id, "status" in l ? { id: l.id, missing: l.status } : l);
  }
  return (id) => byId.get(id) ?? { id, missing: "reading" };
}

/** Where Restart merge or Retarget is, by PR key (020 US2): the page's own state, from `prWrite`. */
export type PrWrites = Readonly<Record<string, PrWriteState>>;

interface PrCardRowProps {
  c: PullRequestCardModel;
  compact: boolean;
  selected: boolean;
  level: number;
  linked?: LinkedLookup | undefined;
  write?: PrWriteState | undefined;
}

const sameEntry = (a: LinkedEntry, b: LinkedEntry): boolean => {
  const x = a as unknown as Record<string, unknown>;
  const y = b as unknown as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => x[k] === y[k]);
};

/** A card redraws only when its model, flags, write state or the linked items it shows changed. */
function samePrCardRow(a: PrCardRowProps, b: PrCardRowProps): boolean {
  if (
    a.c !== b.c ||
    a.compact !== b.compact ||
    a.selected !== b.selected ||
    a.level !== b.level ||
    a.write !== b.write ||
    !a.linked !== !b.linked
  )
    return false;
  if (!a.linked || !b.linked) return true;
  const ids = [...a.c.card.workItems, ...(a.c.verify ?? [])];
  return ids.every((id) => sameEntry(a.linked!(id), b.linked!(id)));
}

const PrCardRow = memo(function PrCardRow({
  c,
  compact,
  selected,
  level,
  linked: lookup,
  write,
}: PrCardRowProps) {
  const { key } = c;
  const linked = lookup ? c.card.workItems.map(lookup) : [];
  return (
    <PullRequestCard
      card={c.card}
      {...(c.runFoot ? { runFoot: c.runFoot } : {})}
      statusLabel={c.statusLabel}
      tone={c.tone}
      statusId={c.statusId}
      {...(c.autoComplete ? { autoComplete: true } : {})}
      {...(c.ciFailed ? { ciFailed: true } : {})}
      {...(c.next ? { next: c.next } : {})}
      {...(c.clock ? { clock: c.clock } : {})}
      {...(c.reviewNotes ? { reviewNotes: c.reviewNotes } : {})}
      {...(c.verify?.length && lookup ? { verify: c.verify.map(lookup) } : {})}
      {...(c.phases ? { phases: c.phases } : {})}
      {...(c.phasesPending ? { phasesPending: true } : {})}
      onReadPhases={() => post({ type: "readPrPhases", key })}
      {...(c.behind ? { behind: c.behind } : {})}
      {...(c.retarget ? { retarget: c.retarget } : {})}
      {...(write ? { write } : {})}
      onRestartMerge={() => post({ type: "restartMerge", key })}
      onRetarget={() => post({ type: "retarget", key })}
      onAddLabel={(label) => post({ type: "addSkipLabel", prKey: key, label })}
      {...(c.events ? { events: c.events } : {})}
      onDismissEvents={() => post({ type: "dismissPrEvents", key })}
      {...(c.updatedSinceVote ? { updatedSinceVote: true } : {})}
      {...(c.vote ? { vote: c.vote } : {})}
      linked={linked}
      level={level}
      density={compact ? "compact" : "normal"}
      selected={selected}
      onOpen={() => post({ type: "openPullRequest", key })}
      onCopyLink={() => post({ type: "copyPullRequestLink", key })}
      onOpenDetails={(id) => post({ type: "openDetails", id })}
      onReadLinked={(id) => post({ type: "readLinked", id })}
    />
  );
}, samePrCardRow);

export function prCardElement(
  c: PullRequestCardModel,
  opts: {
    compact: boolean;
    selected: boolean;
    level: number;
    linked?: LinkedLookup;
    writes?: PrWrites;
  },
) {
  return (
    <PrCardRow
      key={c.key}
      c={c}
      compact={opts.compact}
      selected={opts.selected}
      level={opts.level}
      linked={opts.linked}
      write={opts.writes?.[c.key]}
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
