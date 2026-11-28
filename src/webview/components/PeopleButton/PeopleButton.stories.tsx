import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { PeopleButton } from "./PeopleButton.tsx";

const meta = {
  title: "Controls/PeopleButton",
  component: PeopleButton,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 24, padding: 8 },
  },
} satisfies Meta<typeof PeopleButton>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Nobody chosen: the count is drawn, 0 too. */
export const NoneChosen: Story = { args: { count: 0 } };

/** People and the members of ticked teams, once each. */
export const Chosen: Story = { args: { count: 4 } };

/** The picker is open: drawn pressed. */
export const Open: Story = { args: { count: 4, open: true } };

/** Not connected. */
export const Disabled: Story = { args: { count: 0, disabled: true } };
