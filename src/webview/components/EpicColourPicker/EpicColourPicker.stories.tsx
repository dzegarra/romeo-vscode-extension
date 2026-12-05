import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { EpicColourPicker } from "./EpicColourPicker.tsx";

const meta = {
  title: "Controls/EpicColourPicker",
  component: EpicColourPicker,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 600, minHeight: 90, padding: 8 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EpicColourPicker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {
  args: { name: "Checkout", hue: "#5AA2FF", custom: false, size: 14 },
};

/** The automatic colour: "Back to automatic" is disabled. */
export const Automatic: Story = { args: { ...Closed.args, open: true } };

/** The user chose a colour: it has the ring and "Back to automatic" is on. */
export const Chosen: Story = { args: { ...Closed.args, hue: "#39C5B0", custom: true, open: true } };
