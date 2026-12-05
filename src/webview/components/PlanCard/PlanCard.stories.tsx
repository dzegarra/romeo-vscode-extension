import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { T } from "../../../../design/data.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import { PlanCard } from "./PlanCard.tsx";
import type { PlanCardModel, PlanItemModel, PlanParentModel } from "./planCardTypes.ts";

const group: PlanParentModel = {
  level: "group",
  id: 10,
  title: "Checkout revamp",
  type: T.Epic,
  category: "InProgress",
  hue: "var(--team-0)",
  tone: "committed",
  badges: [],
  open: false,
  days: "70% · 7d / 22d",
  daysTip: "70% done · 7d left of 22d total effort",
  count: "5 cards",
};
const card: PlanParentModel = {
  ...group,
  level: "card",
  id: 11,
  title: "One-page checkout",
  type: T.Feature,
  hue: "var(--team-1)",
  days: "40% · 4d",
  count: undefined as never,
};
const item: PlanItemModel = {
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

const meta = {
  title: "Cards/PlanCard",
  component: PlanCard,
  decorators: [width(300)],
  args: { model: group as PlanCardModel },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof PlanCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Epic: Story = { args: { model: group } };
export const EpicOpen: Story = { args: { model: { ...group, open: true } } };
export const EpicComfortable: Story = {
  args: {
    model: {
      ...group,
      density: "comfortable",
      height: 48,
      meta: "5 cards, 1 done · 32 items, 12 done",
    },
  },
};
export const EpicNew: Story = { args: { model: { ...group, tone: "new" } } };
export const EpicDone: Story = { args: { model: { ...group, tone: "done", days: "100%" } } };
export const Feature: Story = { args: { model: card } };
export const FeatureOpen: Story = { args: { model: { ...card, open: true } } };
export const FeatureNew: Story = { args: { model: { ...card, tone: "new" } } };
export const FeatureDone: Story = { args: { model: { ...card, tone: "done", days: "100%" } } };
export const FeatureComfortable: Story = {
  args: {
    model: { ...card, density: "comfortable", height: 44, meta: "6 items, 4 done · User 2" },
  },
};
export const FeatureWithBadges: Story = {
  args: { model: { ...card, badges: ["late", "sprint", "same"], error: true } },
};
export const NotPlanned: Story = { args: { model: { ...card, unplanned: true, days: "" } } };
export const NoGroup: Story = {
  args: { model: { ...group, id: undefined, title: "No group", count: undefined as never } },
};
export const EagleView: Story = { args: { model: { ...card, eagle: true } } };
export const NarrowTitleOnly: Story = {
  args: { model: { ...group, width: 150, title: "Checkout revamp" } },
};
/** An item goes to PlanCardItem. */
export const Item: Story = { args: { model: item } };
