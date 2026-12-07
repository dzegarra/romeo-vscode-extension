import { memo } from "react";
import type { CardDensity } from "../../core/cards/models.ts";
import { WorkItemCard } from "../components/index.ts";
import type { CardModel } from "../protocol.ts";
import { post } from "../vscode.ts";

export interface SidebarWorkItemCardProps {
  /** The card as the host sends it: its `card` model, process markers and menu level. */
  item: CardModel;
  density: CardDensity;
  /** The tree level of the row (the queue's first row, or a tree level of the page). */
  level?: number;
  selected?: boolean;
  /** Bumped by the page when a refresh changed this item (the card flashes once). */
  changedAt?: number;
  /** A click on the card or Enter: select it and open it. */
  onOpen: () => void;
  /** The task list is driven by the page (Expand all, Collapse all, a remembered choice). */
  tasksOpen?: boolean;
  onToggleTasks?: () => void;
}

/**
 * The one card of the Work and Now tabs (019 FR-010): the 018 WorkItemCard with the sidebar's
 * actions wired to the host (details, pull request, copy link, change state). The page decides the
 * density, the selection and, when it wants to drive them, which task lists are open. A card
 * without a model draws nothing.
 */
export const SidebarWorkItemCard = memo(function SidebarWorkItemCard(p: SidebarWorkItemCardProps) {
  const { item: c } = p;
  if (!c.card) return null;
  return (
    <WorkItemCard
      card={c.card}
      type={c.type}
      state={c.state}
      {...(c.menuLevel ? { menuLevel: c.menuLevel } : {})}
      {...(c.changed ? { changed: true } : {})}
      {...(p.changedAt === undefined ? {} : { changedAt: p.changedAt })}
      {...(p.level === undefined ? {} : { level: p.level })}
      density={p.density}
      selected={p.selected ?? false}
      onOpen={p.onOpen}
      onOpenDetails={(id) => post({ type: "openDetails", id })}
      onOpenPullRequest={(key) => post({ type: "openPullRequest", key })}
      {...(c.tasks ? { tasks: c.tasks } : {})}
      onCopyLink={() => post({ type: "copyLink", id: c.id })}
      {...(c.card.readOnly ? {} : { onChangeState: () => post({ type: "changeState", id: c.id }) })}
      {...(p.tasksOpen === undefined ? {} : { tasksOpen: p.tasksOpen })}
      {...(p.onToggleTasks ? { onToggleTasks: p.onToggleTasks } : {})}
    />
  );
});
