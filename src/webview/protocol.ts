// The contract between the extension host and the sidebar page (004/FR-013, T014): the view
// model the host posts, and the messages the page posts back. Plain data only.

import type { BannerProps } from "./components/Banner/Banner.tsx";
import type { SprintGroupHeaderProps } from "./components/SprintGroupHeader/SprintGroupHeader.tsx";
import type { SectionCategory } from "./components/StatusSection/sections.ts";
import type { ViewStateProps } from "./components/ViewState/ViewState.tsx";
import type { WorkItemCardProps } from "./components/WorkItemCard/WorkItemCard.tsx";

/** A card as data: the component's props without callbacks and UI state. */
export type CardModel = Omit<
  WorkItemCardProps,
  | "onOpen"
  | "onToggle"
  | "onCopyLink"
  | "onSelectId"
  | "selected"
  | "focused"
  | "hovered"
  | "level"
  | "expanded"
  | "changedAt"
>;

export interface SectionModel {
  category: SectionCategory;
  cards: CardModel[];
}

export interface GroupModel {
  /** Stable across refreshes: the key of the group's fold state. */
  key: string;
  header: Omit<SprintGroupHeaderProps, "collapsed" | "onToggle">;
  sections: SectionModel[];
  closed: CardModel[];
}

export type ViewStateModel = Omit<ViewStateProps, "onAction" | "focusFirst">;

export interface MyWorkViewModel {
  /** Set when there is nothing to list: the whole view is this state. */
  viewState?: ViewStateModel;
  banner?: Omit<BannerProps, "onAction"> & { command?: string };
  groups: GroupModel[];
  /** Base URL of the work item pages: `<base><id>` (FR-012). */
  itemUrl?: string;
}

/** Host → page. */
export type HostMessage = { type: "state"; model: MyWorkViewModel };

/** Page → host. The host validates every message before acting on it. */
export type PageMessage =
  | { type: "ready" }
  | { type: "open"; id: number }
  | { type: "copyLink"; id: number }
  | { type: "refresh" }
  | { type: "command"; command: string };

/** The commands a page may ask for (anything else is ignored). */
export const PAGE_COMMANDS = [
  "ado.signIn",
  "ado.usePat",
  "ado.removePat",
  "ado.chooseProject",
  "ado.chooseTeams",
  "ado.openSettings",
  "ado.openOrganization",
  "ado.refresh",
] as const;

export function isPageMessage(m: unknown): m is PageMessage {
  if (typeof m !== "object" || m === null) return false;
  const o = m as Record<string, unknown>;
  switch (o["type"]) {
    case "ready":
    case "refresh":
      return true;
    case "open":
    case "copyLink":
      return typeof o["id"] === "number" && Number.isInteger(o["id"]) && o["id"] > 0;
    case "command":
      return (
        typeof o["command"] === "string" &&
        (PAGE_COMMANDS as readonly string[]).includes(o["command"])
      );
    default:
      return false;
  }
}
