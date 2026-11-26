import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { T } from "../../../../design/data.ts";
import type { HeaderModel } from "../../detailsProtocol.ts";
import { DetailsHeader } from "./DetailsHeader.tsx";

const meta = {
  title: "Details/DetailsHeader",
  component: DetailsHeader,
  decorators: [width(1100)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof DetailsHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

const FULL: HeaderModel = {
  breadcrumb: { id: 23, type: T.Feature, title: "One-page checkout" },
  type: T.Pbi,
  id: 24,
  title: "Pay with a saved card",
  badges: [
    { label: "Effort", value: "8" },
    { label: "Business Value", value: "200" },
  ],
  tags: ["payments", "ui"],
  sprint: { name: "Sprint 3", current: true },
  assignee: { name: "You" },
  webUrl: "https://dev.azure.com/example-org/example/_workitems/edit/24",
  designLinks: [
    { label: "Checkout flow", url: "https://figma.com/file/example-1" },
    { label: "Saved cards: empty state", url: "https://figma.com/file/example-2" },
  ],
};

export const Full: Story = { args: { header: FULL } };
export const Narrow640: Story = { args: { header: FULL }, decorators: [width(640)] };
export const NoParent: Story = { args: { header: { ...FULL, breadcrumb: undefined } } };
export const NoAssignee: Story = {
  args: {
    header: {
      ...FULL,
      breadcrumb: undefined,
      type: T.Bug,
      id: 32,
      title: "Card picker crashes on empty list",
      assignee: undefined,
      badges: [],
      tags: ["regression"],
      sprint: { name: "Sprint 3", current: false },
      designLinks: [],
    },
  },
};
export const NoBadges: Story = {
  args: { header: { ...FULL, badges: [], sprint: undefined, designLinks: [] } },
};
export const DesignLinks: Story = {
  args: { header: { ...FULL, breadcrumb: undefined, badges: [], tags: [], sprint: undefined } },
};
export const LongTitle: Story = {
  args: {
    header: {
      ...FULL,
      title: "Show the saved cards of a customer who signed in with another identity provider",
      assignee: { name: "User 2" },
      badges: [],
      tags: [],
      sprint: undefined,
      designLinks: [],
    },
  },
  decorators: [width(420)],
};
