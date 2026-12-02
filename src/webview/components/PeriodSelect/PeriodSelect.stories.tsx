import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import {
  COMPLETED_PERIODS,
  PeriodSelect,
  REVIEWED_PERIODS,
  type PeriodSelectProps,
} from "./PeriodSelect.tsx";

const meta = {
  title: "Controls/PeriodSelect",
  component: PeriodSelect,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 12, padding: 8 },
  },
} satisfies Meta<typeof PeriodSelect>;
export default meta;
type Story = StoryObj<typeof meta>;

function Live(props: PeriodSelectProps) {
  const [value, setValue] = useState(props.value);
  return <PeriodSelect {...props} value={value} onChange={setValue} />;
}
const live: Story["render"] = (args) => <Live {...(args as PeriodSelectProps)} />;

export const ReviewedHidden: Story = {
  render: live,
  args: { title: "Reviewed period", options: REVIEWED_PERIODS, value: "hidden" },
};
export const ReviewedWeek: Story = {
  render: live,
  args: { title: "Reviewed period", options: REVIEWED_PERIODS, value: "week" },
};
export const CompletedDay: Story = {
  render: live,
  args: { title: "Completed period", options: COMPLETED_PERIODS, value: "day" },
};
export const CompletedHidden: Story = {
  render: live,
  args: { title: "Completed period", options: COMPLETED_PERIODS, value: "hidden" },
};
export const Disabled: Story = {
  args: { title: "Completed period", options: COMPLETED_PERIODS, value: "week", disabled: true },
};
