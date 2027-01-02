import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import readme from "./README.md?raw";
import { T } from "../../../../design/data.ts";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import { PlanCard } from "../PlanCard/PlanCard.tsx";
import { componentDocs, width } from "../storyFrames.tsx";
import { SuggestionPins, type Pin } from "./SuggestionPins.tsx";

const card: PlanItemModel = {
  level: "requirement",
  id: 1042,
  title: "Pay with a saved card",
  type: T.Pbi,
  category: "InProgress",
  hue: "var(--team-0)",
  tone: "committed",
  badges: [],
  effort: "3d",
  who: "User 2",
  width: 200,
};

const number = (n: number, x: number, selected = false): Pin => ({
  kind: "number",
  n,
  key: `k${String(n)}`,
  x,
  y: 15,
  selected,
  title: `Suggestion ${String(n)} · #1042 waits for #1077`,
});
const bulb: Pin = {
  kind: "bulb",
  count: 3,
  keys: ["k2", "k3", "k4"],
  x: 194,
  y: 15,
  title: "3 suggestions inside: click to list them",
};

const meta = {
  title: "Planner/SuggestionPins",
  component: SuggestionPins,
  decorators: [
    (Story) => (
      <div style={{ position: "relative", height: 100 }}>
        <div style={{ position: "absolute", left: 24, top: 24 }}>
          <PlanCard model={card} />
        </div>
        <Story />
      </div>
    ),
    width(300),
  ],
  args: { pins: [number(1, 215)], onSelect: fn(), onBulb: fn() },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof SuggestionPins>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Number: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: /^Suggestion 1/ }));
    await expect(args.onSelect).toHaveBeenCalledWith("k1");
  },
};
export const Selected: Story = { args: { pins: [number(1, 215, true), number(2, 195)] } };
export const LightBulb: Story = {
  args: { pins: [bulb] },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: /3 suggestions/ }));
    await expect(args.onBulb).toHaveBeenCalledWith(["k2", "k3", "k4"]);
  },
};
export const OnAFadedCard: Story = {
  decorators: [
    (Story) => (
      <>
        <style>{"[data-card-id] { opacity: 0.35; }"}</style>
        <Story />
      </>
    ),
  ],
};
export const OutsideTheScreen: Story = {
  args: { pins: [number(1, 215), number(9, 900)], clip: { x0: 0, x1: 300, y0: 0, y1: 100 } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText("9")).toBeNull();
  },
};
