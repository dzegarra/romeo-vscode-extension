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

const MORE = ["reload", "openWeb"] as const;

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
export const RunningCreateBranch: Story = {
  args: { ...CreateBranch.args!, running: "createBranch" },
};
export const RunningCheckout: Story = {
  args: { ...Checkout.args!, running: "checkout" },
};
export const Disabled: Story = {
  args: { ...CreateBranch.args!, disabled: true },
};
export const OnlyMore: Story = {
  args: { actions: { more: [...MORE] } },
};
