import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { PlannerLegend } from "./PlannerLegend.tsx";

const meta = {
  title: "Layout/PlannerLegend",
  component: PlannerLegend,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 600 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlannerLegend>;
export default meta;
type Story = StoryObj<typeof meta>;

const hues = [
  { hue: "#5AA2FF", name: "Checkout" },
  { hue: "#A98BFF", name: "Search" },
  { hue: "#39C5B0", name: "Onboarding" },
  { hue: "#E58AC8", name: "Billing" },
];

export const Open: Story = { args: { hues, groupName: "Epic" } };

/** More Epics than the list shows. */
export const ManyEpics: Story = {
  args: {
    hues: Array.from({ length: 12 }, (_, i) => ({
      hue: hues[i % hues.length]!.hue,
      name: `Epic ${i + 1}`,
    })),
  },
};

export const ColoursOff: Story = { args: { hues, colourByEpic: false } };
