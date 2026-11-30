import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import readme from "./README.md?raw";
import { ACTIVE, CLOSED, COMMITTED, DONE, NEW, S } from "../../../../design/data.ts";
import { componentDocs } from "../storyFrames.tsx";
import { StateButton } from "./StateButton.tsx";

const REMOVED = S("Removed", "Removed", "#e5484d");
const RESOLVED = S("Resolved", "Resolved", "#ff9d00");
const QA = S("Ready for QA", "Unknown");
const GONE = S("Retired", "Unknown");

const meta = {
  title: "Markers/StateButton",
  component: StateButton,
  args: { state: COMMITTED, onChangeState: fn() },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof StateButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Rest: Story = {};
export const Hover: Story = { args: { hovered: true } };
export const Pressed: Story = { args: { hovered: true, pressed: true } };
/** Somebody else's item: a label, never a border or a background. */
export const Label: Story = { args: { readOnly: true, onChangeState: undefined } };
export const LabelHovered: Story = { args: { readOnly: true, hovered: true } };
/** The process no longer has the state: hollow dot, dashed border. */
export const Unknown: Story = { args: { state: GONE } };
export const UnknownHover: Story = { args: { state: GONE, hovered: true } };
export const UnknownLabel: Story = { args: { state: GONE, readOnly: true } };
const EVERY = [NEW, ACTIVE, COMMITTED, RESOLVED, DONE, CLOSED, REMOVED];

/** Every state as a button (your items), then as a label, then a state the process no longer has. */
export const EveryState: Story = {
  render: (a) => (
    <>
      {EVERY.map((state) => (
        <StateButton key={state.name} {...a} state={state} />
      ))}
      {EVERY.map((state) => (
        <StateButton key={`${state.name}-label`} state={state} readOnly />
      ))}
      <StateButton state={QA} readOnly />
    </>
  ),
};
