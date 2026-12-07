import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import readme from "./README.md?raw";
import { T } from "../../../../design/data.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { EstimateCard } from "../EstimateCard/EstimateCard.tsx";
import { PlanCardItem } from "./PlanCardItem.tsx";

const pbi: PlanItemModel = {
  level: "requirement",
  id: 1042,
  title: "Pay with a saved card",
  type: T.Pbi,
  category: "InProgress",
  hue: "var(--team-0)",
  tone: "committed",
  badges: [],
  skill: "FE",
  effort: "3d",
  who: "User 2",
};
const bug: PlanItemModel = {
  ...pbi,
  level: "bug",
  id: 1077,
  title: "Total drops the cents on a refund",
  type: T.Bug,
  effort: "2h",
  effortTip: "Time logged on it",
  skill: undefined as never,
  who: undefined as never,
};

const meta = {
  title: "Cards/PlanCardItem",
  component: PlanCardItem,
  decorators: [width(300)],
  args: { model: pbi },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof PlanCardItem>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Pbi: Story = {};
export const Bug: Story = { args: { model: bug } };
export const New: Story = { args: { model: { ...pbi, tone: "new", category: "Proposed" } } };
export const Done: Story = { args: { model: { ...pbi, tone: "done", category: "Completed" } } };
export const Unassigned: Story = {
  args: { model: { ...pbi, who: undefined as never, effort: "–" } },
};
export const Badges: Story = {
  args: { model: { ...pbi, badges: ["late", "sprint", "same"], error: true } },
};
export const NoCapacity: Story = {
  args: { model: { ...pbi, skill: "Design", noCapacity: "Design", effort: "3" } },
};
export const NotPlanned: Story = { args: { model: { ...pbi, unplanned: true, effort: "–" } } };
export const LongTitle: Story = {
  args: {
    model: {
      ...pbi,
      title: "Pay with a saved card on the one-page checkout when the cart has a gift",
    },
  },
};
export const Selectable: Story = { args: { onSelect: () => undefined, onOpen: () => undefined } };
export const Selected: Story = { args: { model: { ...pbi, selected: true } } };
export const Picked: Story = {
  args: { model: { ...pbi, picked: true }, onSelect: () => undefined },
};
/** Picked and in the hand of a drag with the others: its place stays, dashed and faded. */
export const PickedDragged: Story = {
  args: { model: { ...pbi, picked: true, dragging: true }, onSelect: () => undefined },
};
export const PendingMove: Story = { args: { model: { ...pbi, pending: "move" } } };
export const PendingSpinner: Story = {
  args: { model: { ...pbi, pending: "move", spinner: true } },
};
export const PendingLink: Story = { args: { model: { ...pbi, pending: "link" } } };
export const NarrowColumn: Story = {
  decorators: [],
  args: { model: { ...pbi, width: 140, badges: ["late", "same"] } },
};
export const EagleView: Story = {
  args: {
    model: { ...pbi, eagle: true, width: 120, title: "Pay with a saved card on the checkout page" },
  },
};

/** The hover look forced: a story cannot hover. A hidden handle (tabindex -1) stays hidden. */
const forceHover = (Story: () => ReactNode) => (
  <div style={{ width: 280, paddingRight: 10 }}>
    <style>{`[data-link-handle]:not([tabindex="-1"]) { opacity: 1 !important; }`}</style>
    <Story />
  </div>
);
/** The handle of a new link shows on hover (forced here) on the right border, half outside. */
export const LinkHandle: Story = {
  decorators: [forceHover],
  args: { linkHandle: { onStart: () => undefined } },
};
/** While a link is dragged the handle hides. */
export const LinkHandleHidden: Story = {
  decorators: [forceHover],
  args: { linkHandle: { onStart: () => undefined }, hideLinkHandle: true },
};
/** Locked: no `linkHandle`, no handle. */
export const LinkLocked: Story = { decorators: [forceHover] };

const room = (Story: () => ReactNode) => <div style={{ paddingBottom: 96 }}>{Story()}</div>;
/** 035/FR-016, editing: a click on the estimate shows the button; its editor opens under the card. */
export const EstimateEditable: Story = { args: { onEstimate: () => undefined } };
/** The editor open: Enter writes if the value changed, Esc closes. */
export const EstimateEditorOpen: Story = {
  decorators: [room],
  args: {
    onEstimate: () => undefined,
    estimateEditor: <EstimateCard value={3} label="Story Points" />,
  },
};
/** Enter sent the value: the input is locked until the write is over. */
export const EstimateEditorWriting: Story = {
  decorators: [room],
  args: {
    onEstimate: () => undefined,
    estimateEditor: <EstimateCard value={3} draft="5" label="Story Points" writing />,
  },
};
