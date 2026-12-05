import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { componentDocs } from "../storyFrames.tsx";
import { ReleaseStrip } from "./ReleaseStrip.tsx";

const d = (iso: string): Day => parseDay(iso) as Day;

const meta = {
  title: "Layout/ReleaseStrip",
  component: ReleaseStrip,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 1200, padding: "8px 20px", boxSizing: "border-box" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ReleaseStrip>;
export default meta;
type Story = StoryObj<typeof meta>;

const base = {
  start: d("2026-11-16"),
  end: d("2027-02-07"),
  today: d("2026-12-10"),
  createdUntil: d("2027-01-08"),
  from: d("2026-11-16"),
  to: d("2026-12-30"),
  startLabel: "Nov 16",
  endLabel: "Feb 7",
  createdLabel: "sprints created until Jan 8",
};

export const Default: Story = { args: base };

export const WithMarks: Story = {
  args: {
    ...base,
    marks: [
      { day: d("2026-12-18"), label: "Code freeze" },
      { day: d("2027-01-22"), label: "Beta" },
      { day: d("2027-02-07"), label: "Release" },
    ],
  },
};

/** Every sprint exists: no projected part, no "created until". */
export const AllCreated: Story = {
  args: { ...base, createdUntil: undefined, createdLabel: undefined },
};
