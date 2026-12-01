import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { ZzBadge } from "./ZzBadge.tsx";

const meta = {
  title: "Primitives/ZzBadge",
  component: ZzBadge,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof ZzBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ThreeDays: Story = {
  args: { text: "zZ 3d", title: "No change for 3 working days" },
};
export const TwelveDays: Story = {
  args: { text: "zZ 12d", title: "No change for 12 working days" },
};
