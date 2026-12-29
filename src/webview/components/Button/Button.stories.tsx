import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "./Button.tsx";
import { Segments } from "./Segments.tsx";
import { useState } from "react";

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
/** Solid amber, only for the way out of a mode (059 FR-003). */
export const Warning: Story = {
  args: { variant: "warning", compact: true, icon: "check", children: "Done" },
};
export const WarningFocused: Story = { args: { ...Warning.args, focused: true } };
export const WarningDisabled: Story = { args: { ...Warning.args, disabled: true } };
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
export const Compact: Story = {
  args: { variant: "secondary", compact: true, icon: "git-pr", children: "Create PR" },
};
export const Raw: Story = {
  args: { variant: "raw", inline: true, children: "Sprint 3 ▾" },
};
export const LinkInline: Story = {
  args: { variant: "link", inline: true, children: "Show all" },
};
export const GhostCompact: Story = {
  args: { variant: "ghost", compact: true, icon: "plus", children: "Add" },
};
export const Pressed: Story = {
  args: { variant: "icon", icon: "filter", label: "Filter", pressed: true },
};
export const BusyText: Story = {
  args: { variant: "primary", busy: true, busyLabel: "Saving…", children: "Save" },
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
export const IconCompact: Story = {
  args: { variant: "icon", compact: true, icon: "x", label: "Close" },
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

export const SegmentsRow: StoryObj = {
  render: () => {
    const [v, setV] = useState("mine");
    return (
      <Segments
        label="Scope"
        value={v}
        onChange={setV}
        options={[
          { value: "mine", label: "Mine", icon: "user" },
          { value: "team", label: "Team" },
          { value: "all", label: "All", disabled: true },
        ]}
      />
    );
  },
};
