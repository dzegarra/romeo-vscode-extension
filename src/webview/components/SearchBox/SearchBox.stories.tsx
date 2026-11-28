import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { SearchBox } from "./SearchBox.tsx";

const meta = {
  title: "Controls/SearchBox",
  component: SearchBox,
  decorators: [width(280)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, padding: 8 },
  },
} satisfies Meta<typeof SearchBox>;
export default meta;
type Story = StoryObj<typeof meta>;

const HINTS = ["#16", "[agile] Pay with a saved card", "feature/16-store-cards"];

export const Empty: Story = { args: { value: "", placeholders: HINTS } };
export const NoBranchLinked: Story = {
  args: { value: "", placeholders: ["#36", "[cmmi] Pay with a saved card"] },
};
export const NoHints: Story = { args: { value: "" } };
export const Typed: Story = { args: { value: "store cards" } };
export const Focused: Story = {
  args: { value: "", placeholders: HINTS, focused: true },
};
export const NoMatch: Story = { args: { value: "refund", noMatch: true } };
