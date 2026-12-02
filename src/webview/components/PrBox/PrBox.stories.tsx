import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { SCRUM_PRS } from "../../../../design/data.ts";
import { designPropsOf } from "../../myWork/prCardDesign.ts";
import { Button } from "../Button/Button.tsx";
import { DensityToggle, type Density } from "../DensityToggle/DensityToggle.tsx";
import { PullRequestCard } from "../PullRequestCard/PullRequestCard.tsx";
import { componentDocs, inTree } from "../storyFrames.tsx";
import { PrBox, type PrBoxProps } from "./PrBox.tsx";

const meta = {
  title: "Components/PrBox",
  component: PrBox,
  decorators: [inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof PrBox>;
export default meta;
type Story = StoryObj<typeof meta>;

const [first, second] = SCRUM_PRS.reviews as [...typeof SCRUM_PRS.reviews];

function Toggle({ value = "normal" }: { value?: Density }) {
  const [v, setV] = useState(value);
  return <DensityToggle value={v} onChange={setV} />;
}
const options = <Button variant="mini">Show optional (1)</Button>;

const cards = (density: Density) => (
  <ul
    role="group"
    style={{ display: "flex", flexDirection: "column", gap: 10, margin: 0, padding: 0 }}
  >
    {[first, second].map((c) => (
      <PullRequestCard key={c!.key} {...designPropsOf(c!)} density={density} level={2} />
    ))}
  </ul>
);

const base: PrBoxProps = {
  title: "Waiting for your review",
  count: 2,
  empty: "Nothing waits for your review.",
  tools: <Toggle />,
  options,
};

export const Cards: Story = { args: { ...base, children: cards("normal") } };
export const CardsCompact: Story = {
  args: { ...base, tools: <Toggle value="compact" />, children: cards("compact") },
};
export const WithSubLine: Story = {
  args: {
    ...base,
    sub: (
      <>
        <span style={{ color: "var(--danger)", fontWeight: 600 }}>1 overdue</span>
        <span style={{ color: "var(--fg-subtle)" }}>·</span>
        <span style={{ color: "var(--warning-fg)", fontWeight: 600 }}>1 due soon</span>
      </>
    ),
    children: cards("normal"),
  },
};
export const Loading: Story = { args: { ...base, count: undefined, loading: true } };
export const LoadingCompact: Story = {
  args: {
    ...base,
    tools: <Toggle value="compact" />,
    count: undefined,
    loading: true,
    density: "compact",
  },
};
export const Empty: Story = { args: { ...base, count: 0 } };
export const Failed: Story = {
  args: {
    ...base,
    count: undefined,
    failed: "Could not read the PRs waiting for your review: the server did not answer.",
    onRetry: () => {},
  },
};
export const FailedRetrying: Story = {
  args: { ...Failed.args!, onRetry: undefined, retrying: true },
};
