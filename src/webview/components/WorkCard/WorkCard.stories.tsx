import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, inList, width } from "../storyFrames.tsx";
import type { CardShell } from "../../../core/cards/models.ts";
import { WorkCard } from "./WorkCard.tsx";

const shell = (overrides: Partial<CardShell> = {}): CardShell => ({
  key: "24",
  workItem: 24,
  tone: "neutral",
  ...overrides,
});

const meta = {
  title: "Cards/WorkCard",
  component: WorkCard,
  args: { card: shell(), density: "normal", label: "Pay with a saved card" },
  argTypes: { density: { control: "inline-radio", options: ["normal", "compact"] } },
  render: (args) => (
    <WorkCard {...args}>
      <strong>Pay with a saved card</strong>
      <span>Any part of the card goes here</span>
    </WorkCard>
  ),
  decorators: [inList, width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof WorkCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = {};
/** Your move: the amber tone. */
export const Amber: Story = { args: { card: shell({ tone: "amber" }) } };
export const Blue: Story = { args: { card: shell({ tone: "blue" }) } };
export const Red: Story = { args: { card: shell({ tone: "red" }) } };
/** Completed: green and faded. */
export const Faded: Story = { args: { card: shell({ tone: "green", faded: true }) } };
/** Removed: dashed. */
export const Removed: Story = { args: { card: shell({ dashed: true, faded: true }) } };
/** Its item is in the Details panel. */
export const Selected: Story = { args: { selected: true, selectable: true } };
/** The first card of the Now queue: the amber double frame. */
export const Current: Story = { args: { card: shell({ tone: "amber", current: true }) } };
/** Hover it: only a card that a click selects or unfolds reacts to the pointer. */
export const Selectable: Story = { args: { selectable: true } };
export const Highlighted: Story = { args: { highlighted: true } };
/** 48 px, one fixed height. */
export const Compact: Story = { args: { density: "compact" } };
export const CompactSelected: Story = { args: { density: "compact", selected: true } };
export const CompactCurrent: Story = {
  args: { density: "compact", card: shell({ tone: "amber", current: true }) },
};
export const CompactFaded: Story = {
  args: { density: "compact", card: shell({ tone: "green", faded: true }) },
};
export const Loading: Story = { args: { skeleton: 3 } };
export const LoadingFourLines: Story = { args: { skeleton: 4 } };

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
/** Finished just now: the confetti is at its strongest (0.30), the card not faded. */
export const ConfettiJustFinished: Story = {
  args: { card: shell({ tone: "green", faded: true, finishedAt: minutesAgo(0) }) },
};
/** Finished 45 minutes ago of 60: the confetti is fainter. */
export const ConfettiFading: Story = {
  args: { card: shell({ tone: "green", faded: true, finishedAt: minutesAgo(45) }) },
};
/** Finished two hours ago: no confetti, the card is faded again. */
export const ConfettiGone: Story = {
  args: { card: shell({ tone: "green", faded: true, finishedAt: minutesAgo(120) }) },
};
