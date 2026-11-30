import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { componentDocs, width } from "../storyFrames.tsx";
import readme from "./README.md?raw";
import { ActionBar } from "./ActionBar.tsx";

const meta = {
  title: "Controls/ActionBar",
  component: ActionBar,
  decorators: [width(520)],
  args: { onAction: fn() },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, width: 520 },
  },
} satisfies Meta<typeof ActionBar>;
export default meta;
type Story = StoryObj<typeof meta>;

const MORE = ["reload"] as const;

export const CreateBranch: Story = {
  args: { actions: { primary: { action: "createBranch" }, more: [...MORE] } },
};
export const Checkout: Story = {
  args: {
    actions: {
      checkout: {
        branch: "feature/24-example",
        menu: ["deleteBranch"],
        primary: true,
      },
      more: [...MORE],
    },
  },
};
export const CheckoutMenu: Story = {
  args: { ...Checkout.args!, defaultOpen: "checkout" },
  decorators: [(S) => <div style={{ minHeight: 80 }}>{S()}</div>],
};
export const CreatePullRequest: Story = {
  args: {
    actions: {
      primary: { action: "createPullRequest" },
      checkout: { branch: "feature/24-example", menu: ["deleteBranch"] },
      more: [...MORE],
    },
    checkedOut: true,
  },
};
export const Publish: Story = {
  args: {
    actions: {
      primary: { action: "publish", prId: 57 },
      checkout: { branch: "feature/24-example", menu: ["deleteBranch"] },
      more: ["openPullRequest", ...MORE],
    },
  },
};
export const OpenPullRequest: Story = {
  args: {
    actions: {
      primary: { action: "openPullRequest", prId: 57 },
      checkout: { branch: "feature/24-example", menu: ["deleteBranch"] },
      more: [...MORE],
    },
  },
};
export const OpenPullRequestMore: Story = {
  args: { ...OpenPullRequest.args!, defaultOpen: "more" },
  decorators: [(S) => <div style={{ minHeight: 190 }}>{S()}</div>],
};
// The Details header puts the bar at the right edge of the panel, so the ⋯ menu (right-aligned to
// ⋯, about 220 px) opens leftwards inside it: the stories do the same.
const atRight = (minHeight: number) => (S: () => React.ReactElement) =>
  (
    // The bar at the right edge of a 300 px panel, as in the Details header: ⋯ opens leftwards.
    <div
      style={{
        minHeight,
        width: 300,
        maxWidth: "100%",
        display: "flex",
        justifyContent: "flex-end",
        alignItems: "flex-start",
      }}
    >
      {S()}
    </div>
  );
export const AllActionsMore: Story = {
  args: { ...CreateBranch.args!, defaultOpen: "more" },
  decorators: [atRight(200)],
};
export const AllActionsMoreNarrow: Story = {
  args: { ...CreatePullRequest.args!, narrow: true, defaultOpen: "more" },
  decorators: [atRight(270)],
};
// An item not in my list: no next step, ⋯ holds All actions…, a separator and Reload.
export const NotInMyList: Story = {
  args: { actions: { more: [...MORE] }, defaultOpen: "more" },
  decorators: [atRight(160)],
};
export const RunningCreateBranch: Story = {
  args: { ...CreateBranch.args!, running: "createBranch" },
};
export const RunningCheckout: Story = {
  args: { ...Checkout.args!, running: "checkout" },
};
// Disabled: the whole bar is dimmed, ⋯ (with All actions…) included, and its menu does not open.
export const Disabled: Story = {
  args: { ...CreateBranch.args!, disabled: true },
};
export const OnlyMore: Story = {
  args: { actions: { more: [...MORE] } },
};
