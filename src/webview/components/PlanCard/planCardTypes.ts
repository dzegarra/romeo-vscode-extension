import type { PointerEvent } from "react";
import type { Shade } from "../../../core/planner/colours.ts";
import type { PlanItem } from "../../plannerProtocol.ts";
import type { Category, TypeInfo } from "../types.ts";

/** One line, or two with `meta` on the second. */
export type PlanDensity = "compact" | "comfortable";

/** What every card has: the type for its RefBadge, the hue, the shade and the badges. */
interface PlanCardBase {
  /** The type of the item (name, colour, icon of the process): drawn by the RefBadge. */
  type: TypeInfo;
  /** The state category of the item: colours the RefBadge. */
  category?: Category;
  /** The hue of the grouping in use (group, team, person...), already adapted to the theme. */
  hue: string;
  /** Readiness: New lighter (an item dashed), Committed stronger, Done faded; or risk. Default: the tone. */
  shade?: Shade;
  tone: PlanItem["tone"];
  badges: readonly PlanItem["badges"][number][];
  /** One of the badges is an error: red ring. */
  error?: boolean;
  /** Not planned: dashed amber at the width of its own border. */
  unplanned?: boolean;
  width?: number;
  /** The column is narrower than 160 px: a parent shows only its caret and title, an item only its title (3 lines). */
  eagle?: boolean;
  /** A requirement or a bug on a compact board: 24 px, its title alone on one line. */
  compact?: boolean;
}

/** A group (the filled card) or a card level (outlined): the card is the fold button, and the header of its box when open. */
export interface PlanParentModel extends PlanCardBase {
  level: "group" | "card";
  /** None: the "no group" card, which has no RefBadge. */
  id?: number;
  title: string;
  open: boolean;
  /** "70% · 7d" or "70% · 7d / 22d", or empty. */
  days: string;
  daysTip?: string;
  /** Height in pixels, from the layout: group 28 / 48, card 24 / 48. */
  height?: number;
  density?: PlanDensity;
  /** The second line of a comfortable card. */
  meta?: string;
  /** "5 cards": a group in compact; empty for one of a single sprint. */
  count?: string;
  /** A requirement or bug in the hand is over this card (033 FR-007): outlined in blue, in red when it would be refused. */
  dropTarget?: "ok" | "refused";
}

/** Work assigned outside (045/FR-019): the assignee takes no part in the card's team sprint. */
export interface OutsideMark {
  /** "Rosa is not a member of Team B" or "Juan has no capacity in Team B · Sprint 3". */
  text: string;
  /** "Add Rosa to this sprint". */
  action: string;
  /** The person is already added (an edit held until Apply). */
  added?: boolean;
  /** Adds the person to this sprint only; left out where the page cannot edit. */
  onAdd?: () => void;
}

/** A requirement or a bug: a grey card with a border of the hue. */
export interface PlanItemModel extends PlanCardBase {
  level: "requirement" | "bug";
  id: number;
  title: string;
  activity?: string;
  /** PBI estimates: the assignee has no hours in this activity in the sprint; the mark says "No capacity in <activity>" (035/FR-014). */
  noCapacity?: string;
  /** The mark of work assigned outside (045/FR-019). */
  outside?: OutsideMark;
  /** "3d", or "–"; a bug: the time spent on it. */
  effort: string;
  effortTip?: string;
  /** The assignee's name; none: unassigned. */
  who?: string;
  /** The pick of the card (Shift + click): a blue ring. */
  picked?: boolean;
  /** Its estimate card is open. */
  selected?: boolean;
  /** Its write waits for Azure DevOps: `move` faded with marching ants, `link` an outline only. */
  pending?: "move" | "link";
  /** The pending item shows a spinner instead of its days. */
  spinner?: boolean;
  /** It is in the hand of a drag: its place stays, dashed and faded. */
  dragging?: boolean;
  /** With `dragging`: it marks the place a previewed suggestion would take it from, so it is less faded. */
  held?: boolean;
}

export type PlanCardModel = PlanParentModel | PlanItemModel;

export interface PlanCardCallbacks {
  /** A click on a group or card level folds or unfolds it. */
  onToggle?: (id: number | undefined) => void;
  /** The id of an item was clicked: opens the work item. */
  onOpen?: (id: number) => void;
  /** A click on an item card, not on its buttons; `shift`: Shift was held, the card is picked. */
  onSelect?: (id: number, shift: boolean) => void;
  /** The pointer went down on a card: the page starts a drag. Left out: the card cannot be dragged. */
  onDragStart?: (id: number, event: PointerEvent<HTMLElement>) => void;
  /** The plan is locked: `onDragStart` still hears the press, but the card does not look draggable (059/FR-011). */
  dragLocked?: boolean;
}
