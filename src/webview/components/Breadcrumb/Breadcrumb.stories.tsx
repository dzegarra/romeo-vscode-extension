import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CUSTOM, SCRUM_24 } from "../../../../design/data.ts";
import { Breadcrumb } from "./Breadcrumb.tsx";

const meta = {
  title: "Rows/Breadcrumb",
  component: Breadcrumb,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", width: 300 },
  },
} satisfies Meta<typeof Breadcrumb>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Scrum: Story = { args: { items: SCRUM_24.breadcrumb! } };
export const InheritedProcess: Story = {
  args: { items: CUSTOM.groups[0]!.cards[0]!.breadcrumb! },
};
