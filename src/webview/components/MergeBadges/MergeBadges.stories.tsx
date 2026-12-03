import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { MergeBadges } from "./MergeBadges.tsx";

const meta = {
  title: "Components/MergeBadges",
  component: MergeBadges,
  decorators: [
    (Story) => (
      <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-1)" }}>
        <Story />
      </span>
    ),
  ],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof MergeBadges>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The user's merge first, in amber, and the others as "+n". */
export const Mine: Story = {
  args: {
    merges: [{ id: 14052, mine: true }],
    more: 2,
  },
};
export const Others: Story = {
  args: {
    merges: [
      { id: 13989, mine: false },
      { id: 13994, mine: false },
    ],
  },
};
/** No merge known: nothing is drawn. */
export const None: Story = { args: { merges: [] } };
