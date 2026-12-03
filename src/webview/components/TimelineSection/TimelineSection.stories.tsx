import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { Section, TimelineRow as TimelineRowModel } from "../../../core/timeline/types.ts";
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
      <TimelineSection section={{ ...waiting, folded: false, summary: "2 waiting" }}>
        <div
          style={{
            ...gridVars(DEFAULT_DAY_WIDTH, AXIS?.days.length ?? 12),
            ["--label-width" as string]: "300px",
          }}
        >
          {REVIEWS.map((r) => (
            <TimelineRow key={r.id} row={r} density="normal" dayCount={AXIS?.days.length ?? 12} />
          ))}
        </div>
      </TimelineSection>
      <TimelineSection section={{ ...waiting, folded: true, summary: "2 waiting" }} />
      <TimelineSection section={{ ...waiting, folded: true, summary: "none waiting" }} />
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
      <TimelineSection section={head} onFold={() => setHead((h) => ({ ...h, folded: !h.folded }))}>
        {rows}
      </TimelineSection>
    );
  },
};

const reviewedHead = { id: "reviewed", title: "Reviewed by you" } as const;
const reviewedRow = (id: number, tone: "ok" | "warn", note: string): TimelineRowModel => ({
  id: `vrepo/${id}`,
  kind: "review",
  label: {
    ref: { kind: "pr", id, prState: "merged" },
    title: `Pull request ${id}`,
    meta: "User 2",
  },
  spans: [
    { from: 0.5, to: 2, kind: "phase", waiting: true, label: "Waited for your review" },
    { from: 2, to: 3.5, kind: "phase", afterVote: true, label: "After your vote" },
  ],
  marks: [{ at: 2, kind: "vote", tone, count: 1, tooltip: ["You approved"] }],
  faded: true,
  note: { text: note, tone: "closed" },
  expandable: false,
});
const reviewedRows = (
  <div style={{ ...gridVars(17, 12), ["--label-width" as string]: "96px" }}>
    {[reviewedRow(70, "ok", "✓ merged Mon 3"), reviewedRow(71, "warn", "abandoned Mon 3")].map(
      (r) => (
        <TimelineRow key={r.id} row={r} density="normal" dayCount={12} />
      ),
    )}
  </div>
);
/** 022: "Reviewed by you" is folded at first. */
export const ReviewedByYouFolded: Story = {
  args: { section: { ...reviewedHead, folded: true, summary: "2 reviewed" } },
};
export const ReviewedByYouOpen: Story = {
  args: { section: { ...reviewedHead, folded: false, summary: "2 reviewed" } },
  render: (args) => <TimelineSection {...args}>{reviewedRows}</TimelineSection>,
};
