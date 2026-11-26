import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { FieldList } from "./FieldList.tsx";

const meta = {
  title: "Details/FieldList",
  component: FieldList,
  decorators: [width(320)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof FieldList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ScrumFields: Story = {
  args: {
    fields: [
      { label: "Area", value: "Shop\\Checkout" },
      { label: "Iteration", value: "Shop\\Sprint 3" },
      { label: "Effort", value: "8" },
      { label: "Business Value", value: "200" },
      { label: "Value Area", value: "Business" },
      { label: "Reason", value: "Moved to Committed" },
      { label: "Created", value: "18 Dec 2025 by User 2" },
      { label: "Changed", value: "16 Nov by You" },
    ],
  },
};

export const AgileFields: Story = {
  args: {
    fields: [
      { label: "Area", value: "Shop\\Checkout" },
      { label: "Iteration", value: "Shop\\Sprint 3" },
      { label: "Story Points", value: "5" },
      { label: "Priority", value: "2" },
      { label: "Value Area", value: "Business" },
      { label: "Reason", value: "Implementation started" },
      { label: "Created", value: "18 Dec 2025 by User 2" },
      { label: "Changed", value: "16 Nov by You" },
    ],
  },
};

export const LongAreaPath: Story = {
  args: {
    fields: [
      {
        label: "Area",
        value:
          "Shop\\Platform\\Payments\\Checkout\\SavedCardsAndWalletIntegrationWithRegionalProviders",
      },
      { label: "Iteration", value: "Shop\\Sprint 3" },
      { label: "Changed", value: "16 Nov by You" },
    ],
  },
};

export const FullWidth: Story = {
  decorators: [width(640)],
  args: ScrumFields.args,
};

export const Empty: Story = {
  args: { fields: [] },
};
