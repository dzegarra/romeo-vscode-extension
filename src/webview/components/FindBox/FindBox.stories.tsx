import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { FindBox, type FindBoxProps } from "./FindBox.tsx";

/** Holds the typed text, so a story can be typed in. */
function Box(props: FindBoxProps) {
  const [value, setValue] = useState(props.value);
  return <FindBox {...props} value={value} onChange={setValue} onClear={() => setValue("")} />;
}

const nothing = () => undefined;
const meta = {
  title: "Controls/FindBox",
  component: FindBox,
  decorators: [width(320)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, padding: 8 },
  },
  args: {
    value: "",
    onChange: nothing,
    onClear: nothing,
    onEscape: nothing,
    onNext: nothing,
    onPrevious: nothing,
  },
  render: (args) => <Box {...args} />,
} satisfies Meta<typeof FindBox>;
export default meta;
type Story = StoryObj<typeof meta>;

const light = { globals: { theme: "light" } };
const focused: Pick<Story, "play"> = {
  play: async ({ canvasElement }) => canvasElement.querySelector("input")?.focus(),
};
const found = (count: number, position = 0, undrawn = false) => ({ count, position, undrawn });
const chain = { id: 60295, chain: true };

export const Empty: Story = {};
export const EmptyLight: Story = { ...light };
/** Under 2 characters: no count yet. */
export const Typing: Story = { args: { value: "s" }, ...focused };
export const Matches: Story = { args: { value: "saved", result: found(12) }, ...focused };
export const CurrentMatch: Story = { args: { value: "saved", result: found(12, 3) } };
export const CurrentMatchLight: Story = { args: CurrentMatch.args!, ...light };
export const NoMatch: Story = { args: { value: "savd", result: found(0) } };
export const NoMatchLight: Story = { args: NoMatch.args!, ...light };
export const NotShown: Story = { args: { value: "1290", result: found(0, 0, true) } };
export const ChainAlone: Story = { args: { focus: chain, result: found(6, 1) } };
export const ChainAndText: Story = { args: { value: "api", focus: chain, result: found(3, 2) } };
export const ChainAndTextLight: Story = { args: ChainAndText.args!, ...light };
export const IdChip: Story = {
  args: { focus: { id: 58790, chain: false }, result: found(1, 1) },
};
export const Disabled: Story = { args: { disabled: true } };

/** 250 px, the Release planner at 700 px with every button: the chain chip keeps its icon and id. */
export const Narrow: Story = { args: ChainAndText.args!, decorators: [width(250)] };
export const NarrowNotShown: Story = { args: NotShown.args!, decorators: [width(250)] };
