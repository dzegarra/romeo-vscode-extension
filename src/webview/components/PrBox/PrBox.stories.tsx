import type { Meta, StoryObj } from "@storybook/react-vite";
import { Fragment, useState } from "react";
import readme from "./README.md?raw";
import { SCRUM_PRS } from "../../../../design/data.ts";
import { designPropsOf } from "../../myWork/prCardDesign.ts";
import { Button } from "../Button/Button.tsx";
import { DensityToggle, type Density } from "../DensityToggle/DensityToggle.tsx";
import { PullRequestCard } from "../PullRequestCard/PullRequestCard.tsx";
import { componentDocs, inTree } from "../storyFrames.tsx";
import { LateSub, OptionalDivider, PrBox, type PrBoxProps } from "./PrBox.tsx";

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
    style={{
      display: "flex",
      flexDirection: "column",
      gap: "var(--space-2)",
      margin: 0,
      padding: 0,
    }}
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
    sub: <LateSub overdue={1} dueSoon={1} />,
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

// ---- The reviews box (020 US3, board prs-020-1): late counts, optional options, the divider
const lateSub = <LateSub overdue={1} dueSoon={1} />;
const clocks = [
  { pct: 100, tone: "overdue" as const, at: "overdue since Mon 10:00" },
  { pct: 85, tone: "soon" as const, at: "due tomorrow 14:30" },
] as const;
const reviewCards = (density: Density, withOptional: boolean) => (
  <ul
    role="group"
    style={{
      display: "flex",
      flexDirection: "column",
      gap: "var(--space-2)",
      margin: 0,
      padding: 0,
    }}
  >
    {[first, second].map((c, i) => (
      <Fragment key={c!.key}>
        {withOptional && i === 1 ? <OptionalDivider key="d" /> : null}
        <PullRequestCard
          {...designPropsOf(i === 1 && !withOptional ? { ...c!, required: true } : c!)}
          {...(!(withOptional && i === 1) ? { clock: clocks[i]! } : {})}
          density={density}
          level={2}
        />
      </Fragment>
    ))}
  </ul>
);
export const ReviewsLate: Story = {
  args: { ...base, sub: lateSub, children: reviewCards("normal", false) },
};
export const ReviewsLateCompact: Story = {
  args: {
    ...base,
    tools: <Toggle value="compact" />,
    sub: lateSub,
    children: reviewCards("compact", false),
  },
};
export const ReviewsOptionalShown: Story = {
  args: {
    ...base,
    sub: <LateSub overdue={1} />,
    options: <Button variant="mini">Hide optional</Button>,
    children: reviewCards("normal", true),
  },
};
