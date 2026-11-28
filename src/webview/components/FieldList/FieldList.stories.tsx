import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { useState } from "react";
import type { FieldsModel } from "../../detailsProtocol.ts";
import { FieldList, type FieldListProps } from "./FieldList.tsx";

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

const text = (label: string, v: string) => ({
  label,
  value: { kind: "text" as const, text: v },
});
const person = (label: string, name: string, dateText?: string, dateFull?: string) => ({
  label,
  value: {
    kind: "person" as const,
    name,
    ...(dateText ? { dateText } : {}),
    ...(dateFull ? { dateFull } : {}),
  },
});

const SCRUM: FieldsModel = {
  groups: [
    {
      label: "Details",
      rows: [
        text("Priority", "2"),
        text("Effort", "8"),
        text("Business Value", "200"),
        text("Value Area", "Business"),
      ],
    },
    {
      label: "History",
      rows: [
        person("Created", "User 2", "16 Nov", "Monday 16 November 2026, 09:12:00"),
        person("Changed", "You", "3 h ago", "Friday 27 November 2026, 11:20:07"),
      ],
    },
  ],
  more: [
    text("Backlog Priority", "1999"),
    text("Board Column", "Committed"),
    text("Board Column Done", "No"),
    {
      label: "State Change Date",
      value: {
        kind: "date",
        text: "Mon, 09:02",
        full: "Monday 23 November 2026, 09:02:14",
      },
    },
    person("Authorized As", "You"),
    text("Comment Count", "2"),
  ],
};

/** A story that keeps the fold, as the page does. */
const Folding = (args: FieldListProps) => {
  const [expanded, setExpanded] = useState(args.expanded ?? false);
  return <FieldList {...args} expanded={expanded} onExpandedChange={setExpanded} />;
};

/** Folded: the form's groups and "Show 6 more fields". */
export const Folded: Story = {
  render: (a) => <Folding {...a} />,
  args: { fields: SCRUM },
};
/** Unfolded: a "Not on the form" group and "Show fewer fields". */
export const Unfolded: Story = {
  render: (a) => <Folding {...a} />,
  args: { fields: SCRUM, expanded: true },
};
/** Every field with a value is on the form: no button. */
export const NoMore: Story = {
  args: {
    fields: {
      groups: [
        {
          label: "History",
          rows: [person("Created", "You", "2 Oct", "Friday 2 October 2026, 16:40:00")],
        },
      ],
      more: [],
    },
  },
};
/** The form can't be read: one plain list, no subheading, no button. */
export const PlainList: Story = {
  args: {
    fields: {
      groups: [
        {
          label: "",
          rows: [
            text("Effort", "8"),
            person("Created", "User 2", "16 Nov", "Monday 16 November 2026, 09:12:00"),
          ],
        },
      ],
      more: [],
    },
  },
};
export const LongValue: Story = {
  args: {
    fields: {
      groups: [
        {
          label: "Planning",
          rows: [
            text(
              "Release Notes Title",
              "Shop\\Platform\\Payments\\Checkout\\SavedCardsAndWalletIntegrationWithRegionalProviders",
            ),
            text("Effort", "8"),
          ],
        },
      ],
      more: [],
    },
  },
};
export const FullWidth: Story = {
  render: (a) => <Folding {...a} />,
  decorators: [width(640)],
  args: { fields: SCRUM, expanded: true },
};
export const Empty: Story = { args: { fields: { groups: [], more: [] } } };
