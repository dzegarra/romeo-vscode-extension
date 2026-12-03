import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { SCRUM, SCRUM_PRS } from "../../../../design/data.ts";
import { CleanRow } from "../CleanRow/CleanRow.tsx";
import { designPropsOf } from "../../myWork/prCardDesign.ts";
import { PullRequestCard } from "../PullRequestCard/PullRequestCard.tsx";
import { SidebarView } from "../SidebarView/SidebarView.tsx";
import { cardProps } from "../WorkItemCard/storyCards.ts";
import { WorkItemCard } from "../WorkItemCard/WorkItemCard.tsx";
import { componentDocs, width } from "../storyFrames.tsx";
import { NeedsYouGroup, NeedsYouQueue } from "./NeedsYouQueue.tsx";

const meta = {
  title: "Rows/NeedsYouQueue",
  component: NeedsYouQueue,
  decorators: [
    (Story) => (
      <SidebarView>
        <div style={{ padding: "8px 12px" }}>
          <Story />
        </div>
      </SidebarView>
    ),
  ],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof NeedsYouQueue>;
export default meta;
type Story = StoryObj<typeof meta>;

const [required, optional] = SCRUM_PRS.reviews;
const [changes, ciFailed, , , ready] = SCRUM_PRS.mine;
const store = SCRUM.groups[0]!.cards[0]!;
const compact = { density: "compact" } as const;

const review = (
  <NeedsYouGroup key="review" verb="review">
    <PullRequestCard key="required" {...designPropsOf(required!)} {...compact} />
    <PullRequestCard key="optional" {...designPropsOf(optional!)} {...compact} />
  </NeedsYouGroup>
);
const unblock = (
  <NeedsYouGroup key="unblock" verb="unblock">
    <PullRequestCard key="changes" {...designPropsOf(changes!)} {...compact} />
    <PullRequestCard key="ciFailed" {...designPropsOf(ciFailed!)} {...compact} />
  </NeedsYouGroup>
);
const finish = (
  <NeedsYouGroup key="finish" verb="finish" hint="PR merged · every task closed">
    <WorkItemCard {...cardProps(store)} {...compact} level={2} />
  </NeedsYouGroup>
);
const ship = (
  <NeedsYouGroup key="ship" verb="ship" hint="Nothing blocks">
    <PullRequestCard {...designPropsOf(ready!)} {...compact} />
  </NeedsYouGroup>
);

export const AllVerbs: Story = {
  render: () => (
    <NeedsYouQueue>
      {review}
      {unblock}
      {finish}
      {ship}
      <CleanRow key="clean" count={2} />
    </NeedsYouQueue>
  ),
};
export const ReviewOnly: Story = {
  render: () => <NeedsYouQueue>{review}</NeedsYouQueue>,
};
export const UnblockOnly: Story = {
  render: () => <NeedsYouQueue>{unblock}</NeedsYouQueue>,
};
export const FinishOnly: Story = {
  render: () => <NeedsYouQueue>{finish}</NeedsYouQueue>,
};
export const ShipOnly: Story = {
  render: () => <NeedsYouQueue>{ship}</NeedsYouQueue>,
};
export const CleanOnly: Story = {
  render: () => (
    <NeedsYouQueue>
      <CleanRow count={1} />
    </NeedsYouQueue>
  ),
};
export const Empty: Story = { args: {} };
export const Loading: Story = { args: { loading: true } };
export const ReviewsFailed: Story = {
  render: () => (
    <NeedsYouQueue missing={["reviews"]} onRetry={() => {}}>
      {unblock}
      {ship}
    </NeedsYouQueue>
  ),
};
export const EverythingFailed: Story = {
  args: { missing: ["reviews", "pullRequests", "branches"], onRetry: () => {} },
};
/** Branches failed because the PR list did: its line has no Retry (the list's Retry reads both). */
export const BranchesNoRetry: Story = {
  args: {
    missing: ["pullRequests", "branches"],
    noRetry: ["branches"],
    onRetry: () => {},
  },
};
/** Two failed sources: Retry on one, the other being read again. */
export const RetryOneRunning: Story = {
  args: {
    missing: ["reviews", "pullRequests"],
    retrying: ["pullRequests"],
    onRetry: () => {},
  },
};
/** Retrying under 340 px of sidebar: only the turning glyph (the word stays for screen readers and as the tooltip). */
export const Retrying260: Story = {
  args: { ...RetryOneRunning.args, retrying: ["reviews"] },
  decorators: [width(260)],
};
export const Retrying300: Story = {
  args: Retrying260.args,
  decorators: [width(300)],
};
/** From 340 px the glyph and the word. */
export const Retrying340: Story = {
  args: Retrying260.args,
  decorators: [width(340)],
};
