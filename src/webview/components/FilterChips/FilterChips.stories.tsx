import type { Meta, StoryObj } from "@storybook/react-vite";
import type { Filter } from "../../../core/find/filters.ts";
import { Board } from "../BoardFilter/storyBoard.tsx";
import { componentDocs, width } from "../storyFrames.tsx";
import readme from "./README.md?raw";

const meta = {
  title: "Controls/FilterChips",
  component: Board,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [width(700)],
} satisfies Meta<typeof Board>;
export default meta;
type Story = StoryObj<typeof meta>;

const light = { globals: { theme: "light" } };

export const One: Story = { args: { filters: [{ property: "type", values: ["Bug"] }] } };

const several: Filter[] = [
  { property: "type", values: ["Feature", "Bug"] },
  { property: "tags", values: ["api", "web", "billing", "data", "docs"] },
  { property: "badges", values: ["late", "sprint"] },
  { property: "effort", values: [], none: true, from: 5, to: 8 },
];
export const Several: Story = { args: { filters: several } };
export const SeveralLight: Story = { args: Several.args!, ...light };

export const Wrapped: Story = {
  args: {
    filters: [
      ...several,
      { property: "state", values: ["Committed", "Done"] },
      { property: "assignee", values: ["You", "User 2", "u4"] },
    ],
  },
};
export const WrappedLight: Story = { args: Wrapped.args!, ...light };

export const ManyBadges: Story = {
  args: { filters: [{ property: "badges", values: ["late", "sprint", "same", "noSprint"] }] },
};

/** A chip is 344 px at most; its tooltip has the full text. */
export const LongValue: Story = {
  args: {
    filters: [
      {
        property: "tags",
        values: ["checkout and payments for saved cards and wallets", "customer request"],
      },
      { property: "type", values: ["Bug"] },
    ],
  },
};
export const FromOnly: Story = { args: { filters: [{ property: "effort", values: [], from: 5 }] } };
