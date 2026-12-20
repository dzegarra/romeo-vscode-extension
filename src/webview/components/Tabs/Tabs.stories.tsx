import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Tabs, type TabItem } from "./Tabs.tsx";

const tabs: TabItem[] = [
  { value: "now", label: "Now", count: 3, highlight: true },
  { value: "work", label: "Work", count: 12 },
  { value: "prs", label: "PRs" },
];

const meta = {
  title: "Primitives/Tabs",
  component: Tabs,
  args: { tabs, value: "now" },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, width: 300 },
  },
} satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => {
    const [value, setValue] = useState(args.value);
    return <Tabs {...args} value={value} onValueChange={setValue} />;
  },
};
export const Capped: Story = {
  args: { value: "work", tabs: [tabs[0]!, { ...tabs[1]!, count: "9+" }, tabs[2]!] },
};
export const Disabled: Story = {
  args: { tabs: [tabs[0]!, tabs[1]!, { ...tabs[2]!, disabled: true }] },
};
