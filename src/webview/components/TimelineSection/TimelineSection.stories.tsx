import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { Section } from "../../../core/timeline/types.ts";
import { TimelineSection } from "./TimelineSection.tsx";
import { TimelineRow } from "../TimelineRow/TimelineRow.tsx";
import { AXIS, REVIEWS } from "../../timeline/fixtures.ts";
import { DEFAULT_DAY_WIDTH, gridVars } from "../TimelineAxis/grid.ts";

const meta = {
  title: "Rows/TimelineSection",
  component: TimelineSection,
  parameters: { docs: { description: { component: componentDocs(readme) } } },
} satisfies Meta<typeof TimelineSection>;
export default meta;
type Story = StoryObj<typeof meta>;

const Row = ({ h }: { h: number }) => (
  <div
    style={{
      height: h,
      boxSizing: "border-box",
      borderBottom: "1px solid var(--hairline)",
      padding: "0 var(--space-3)",
      display: "flex",
      alignItems: "center",
      color: "var(--fg-muted)",
      font: "12px var(--font-sans)",
    }}
  >
    Row
  </div>
);
const rows = [54, 46, 54].map((h, i) => <Row key={i} h={h} />);

const base = {
  id: "inProgress",
  title: "In progress",
  folded: false,
  summary: "",
} as const;
type Head = Pick<Section, "id" | "title" | "folded" | "summary">;

export const Open: Story = {
  args: {
    section: { ...base, summary: "4 items · 1 needs you" },
    children: rows,
  },
};

export const Folded: Story = {
  args: { section: { ...base, folded: true, summary: "4 items · 2 need you" } },
};

export const Done: Story = {
  render: () => (
    <>
      <TimelineSection
        section={{
          id: "done",
          title: "Done",
          folded: false,
          summary: "2 Done · 1 Removed",
        }}
      >
        {rows.slice(0, 2)}
      </TimelineSection>
      <TimelineSection
        section={{
          id: "done",
          title: "Done",
          folded: true,
          summary: "3 finished · 1 dropped",
        }}
      />
    </>
  ),
  args: { section: base },
};

const waiting = { id: "waiting", title: "Waiting for review" } as const;
export const Waiting: Story = {
  render: () => (
    <>
      <TimelineSection
        section={{ ...waiting, folded: false, summary: "2 waiting" }}
      >
        <div
          style={{
            ...gridVars(DEFAULT_DAY_WIDTH, AXIS?.days.length ?? 12),
            ["--label-width" as string]: "300px",
          }}
        >
          {REVIEWS.map((r) => (
            <TimelineRow
              key={r.id}
              row={r}
              density="normal"
              dayCount={AXIS?.days.length ?? 12}
            />
          ))}
        </div>
      </TimelineSection>
      <TimelineSection
        section={{ ...waiting, folded: true, summary: "2 waiting" }}
      />
      <TimelineSection
        section={{ ...waiting, folded: true, summary: "none waiting" }}
      />
    </>
  ),
  args: { section: base },
};

export const Empty: Story = {
  args: { section: { ...base, summary: "No items" } },
};

export const Interactive: Story = {
  args: { section: base },
  render: () => {
    const [head, setHead] = useState<Head>({ ...base, summary: "3 items" });
    return (
      <TimelineSection
        section={head}
        onFold={() => setHead((h) => ({ ...h, folded: !h.folded }))}
      >
        {rows}
      </TimelineSection>
    );
  },
};
