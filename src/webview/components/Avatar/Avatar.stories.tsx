import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Avatar } from "./Avatar.tsx";

const meta = {
  title: "Primitives/Avatar",
  component: Avatar,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const You: Story = { args: { name: "You" } };
export const Colleague: Story = { args: { name: "User 2" } };
export const OtherColleague: Story = { args: { name: "User 3" } };
export const Unassigned: Story = {};
export const SmallYou: Story = { args: { name: "You", size: "sm" } };
export const SmallColleague: Story = { args: { name: "User 2", size: "sm" } };
/** A name that starts with punctuation: initials from letters only. */
export const PunctuationName: Story = { args: { name: "<b>Eve</b>" } };
/** No letter or digit at all: the generic glyph. */
export const NoLetters: Story = { args: { name: "<<>>" } };
