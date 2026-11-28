import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { ScopeToggle, type ScopeValue } from "./ScopeToggle.tsx";

const meta = {
  title: "Controls/ScopeToggle",
  component: ScopeToggle,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 24, padding: 8 },
  },
} satisfies Meta<typeof ScopeToggle>;
export default meta;
type Story = StoryObj<typeof meta>;

function Live(args: React.ComponentProps<typeof ScopeToggle>) {
  const [value, setValue] = useState<ScopeValue>(args.value);
  return <ScopeToggle {...args} value={value} onChange={setValue} />;
}

/** The default: only your work. */
export const Mine: Story = { args: { value: "mine" }, render: (a) => <Live {...a} /> };

/** Whole team: the arrow keys move and choose. */
export const WholeTeam: Story = { args: { value: "team" }, render: (a) => <Live {...a} /> };

/** Not connected: dim, nothing changes, the reason is the tooltip. */
export const Disabled: Story = {
  args: { value: "mine", disabled: true, disabledReason: "Sign in to see the whole team" },
};

/** Keyboard focus on the value that is not on (hover it for the hover look). */
export const Focused: Story = {
  args: { value: "mine" },
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLButtonElement>('button[aria-checked="false"]')?.focus();
  },
};
