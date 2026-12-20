import type { Meta, StoryObj } from "@storybook/react-vite";
import { MenuItem } from "../Menu/Menu.tsx";
import { SplitButton } from "./SplitButton.tsx";

const meta = {
  title: "Primitives/SplitButton",
  component: SplitButton,
  args: {
    children: "Checkout",
    icon: "git-branch",
    menuLabel: "Branch actions",
    menu: (
      <MenuItem icon="trash" destructive>
        Delete branch…
      </MenuItem>
    ),
  },
  parameters: { boardsUI: { layout: "row", height: 120 } },
} satisfies Meta<typeof SplitButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NextStep: Story = {};
export const Secondary: Story = { args: { variant: "secondary" } };
export const Busy: Story = { args: { busy: true, busyLabel: "Checking out…" } };
export const Disabled: Story = { args: { disabled: true } };
export const Open: Story = { args: { defaultOpen: true } };
