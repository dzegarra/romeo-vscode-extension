import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "./Button.tsx";

const meta = {
  title: "Primitives/Button",
  component: Button,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, width: 260 },
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {
  args: { variant: "primary", block: true, children: "Sign in" },
};
export const Secondary: Story = {
  args: { block: true, children: "Open settings" },
};
export const Ghost: Story = {
  args: {
    variant: "ghost",
    block: true,
    children: "Use a personal access token",
  },
};
export const Link: Story = {
  args: { variant: "link", icon: "plus", children: "New branch" },
};
export const Mini: Story = {
  args: { variant: "mini", icon: "git-pr", children: "Create PR" },
};
export const LinkDisabled: Story = {
  args: {
    variant: "link",
    icon: "plus",
    disabled: true,
    children: "New branch",
  },
};
export const Focused: Story = {
  args: { variant: "primary", focused: true, children: "Focused" },
};
export const Icon: Story = {
  args: { variant: "icon", icon: "refresh", label: "Refresh" },
};
export const IconExternal: Story = {
  args: { variant: "icon", icon: "external", label: "Open in browser" },
};

export const Busy: Story = {
  args: {
    variant: "icon",
    icon: "refresh",
    label: "Refresh",
    busy: true,
    busyLabel: "Refreshing…",
  },
};
/** Needs `prefers-reduced-motion: reduce` (ui-check emulates it): the glyph does not turn. */
export const BusyReducedMotion: Story = { args: Busy.args };
export const BusyFocused: Story = { args: { ...Busy.args, focused: true } };
/** Idle icon button focused. Hover has no story: ui-check hovers `Icon` (fill and `--fg` colour). */
export const IconFocused: Story = { args: { ...Icon.args, focused: true } };
