import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { RANGE_TARGETS, TARGET, TARGETS } from "../ReleaseMoveDialog/releaseFixtures.stories.ts";
import { componentDocs } from "../storyFrames.tsx";
import readme from "./README.md?raw";
import { TargetPicker, type TargetPickerProps } from "./TargetPicker.tsx";

/** Holds the choice, as the dialog does. */
function Demo(props: TargetPickerProps) {
  const [value, setValue] = useState(props.value);
  return (
    <div style={{ width: 592, maxWidth: "100%", minHeight: props.defaultOpen ? 420 : undefined }}>
      <TargetPicker {...props} value={value} onChange={setValue} />
    </div>
  );
}

const meta = {
  title: "Planner/TargetPicker",
  component: Demo,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  args: { targets: TARGETS },
} satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Chosen: Story = { args: { value: TARGET } };
/** A sprint shows its path without the project. */
export const ChosenSprint: Story = { args: { value: `${TARGET}\\Sprint 9` } };
/** It opens at the first iteration that is not past. */
export const Open: Story = { args: { defaultOpen: true } };
export const OpenChosen: Story = { args: { defaultOpen: true, value: TARGET } };
/** A date range over sprints alone. */
export const Range: Story = { args: { targets: RANGE_TARGETS, defaultOpen: true } };
export const Search: Story = { args: { defaultOpen: true, defaultQuery: "sprint 1" } };
export const NoMatch: Story = { args: { defaultOpen: true, defaultQuery: "sprint 40" } };
export const Loading: Story = { args: { targets: undefined } };
export const NoIteration: Story = {
  args: { targets: TARGETS.map((t) => ({ ...t, pickable: false })) },
};
