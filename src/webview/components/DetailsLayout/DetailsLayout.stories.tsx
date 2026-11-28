import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import type { HeaderModel, StateOption } from "../../detailsProtocol.ts";
import { T } from "../../../../design/data.ts";
import { DetailsHeader } from "../DetailsHeader/DetailsHeader.tsx";
import { StateBar } from "../StateBar/StateBar.tsx";
import { DetailsLayout, DetailsPageState } from "./DetailsLayout.tsx";
import f from "./DetailsLayoutStories.module.css";

const block = (height: number, label: string): ReactNode => (
  <div className={f.block} style={{ height }}>
    {label}
  </div>
);
const header = (
  <>
    {block(72, "Header")}
    {block(40, "State bar")}
  </>
);
const main = (
  <>
    {block(160, "Description")}
    {block(96, "Branches")}
    {block(120, "Tasks")}
  </>
);
const side = (
  <>
    {block(96, "Before completion")}
    {block(140, "Details")}
  </>
);

const meta = {
  title: "Details/DetailsLayout",
  component: DetailsLayout,
  parameters: {
    layout: "fullscreen",
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, padding: 0, each: true },
  },
  args: { header, children: main, side, canGoBack: false },
} satisfies Meta<typeof DetailsLayout>;
export default meta;
type Story = StoryObj<typeof meta>;
const hidden = { boardsUI: { hide: true } };

/** Beside each other at 1100 px. */
export const TwoColumns: Story = { decorators: [width(1100)] };
/** Under 900 px the side column falls below the main one. */
export const OneColumn: Story = {
  decorators: [width(640)],
  parameters: hidden,
};
export const Pinned: Story = {
  args: {
    pinned: true,
    onPin: () => {},
    pinLabel: "Unpin: let #24 be replaced",
  },
  decorators: [width(1100)],
  parameters: hidden,
};
export const WithBack: Story = {
  args: {
    canGoBack: true,
    backLabel: "Back to #23",
    onBack: () => {},
    onPin: () => {},
    pinLabel: "Pin: keep #24 in its own tab",
  },
  decorators: [width(1100)],
  parameters: hidden,
};

const pageState = {
  canGoBack: true,
  backLabel: "Back to #23",
  onBack: () => {},
};
export const Loading: StoryObj<typeof DetailsPageState> = {
  render: (args) => <DetailsPageState {...args} />,
  args: { ...pageState, status: "loading" },
  decorators: [width(640)],
  parameters: hidden,
};
/** Under the breakpoint the skeleton is one column, as the page. */
export const LoadingNarrow: StoryObj<typeof DetailsPageState> = {
  render: (args) => <DetailsPageState {...args} />,
  args: { ...pageState, status: "loading" },
  decorators: [width(420)],
  parameters: hidden,
};
export const LoadingWide: StoryObj<typeof DetailsPageState> = {
  render: (args) => <DetailsPageState {...args} />,
  args: {
    status: "loading",
    onPin: () => {},
    pinLabel: "Pin: keep this item in its own tab",
  },
  decorators: [width(1100)],
  parameters: hidden,
};
export const Unreadable: StoryObj<typeof DetailsPageState> = {
  render: (args) => <DetailsPageState {...args} />,
  args: { ...pageState, status: "unreadable", id: 99 },
  decorators: [width(640)],
  parameters: hidden,
};
export const SignedOut: StoryObj<typeof DetailsPageState> = {
  render: (args) => <DetailsPageState {...args} />,
  args: { status: "signedOut" },
  decorators: [width(640)],
  parameters: hidden,
};

const FULL: HeaderModel = {
  breadcrumb: [{ id: 23, type: T.Feature, title: "One-page checkout" }],
  type: T.Pbi,
  id: 24,
  title: "Pay with a saved card",
  badges: [
    { label: "Effort", value: "8" },
    { label: "Business Value", value: "200" },
  ],
  tags: ["payments", "ui"],
  area: { name: "Web", path: "Example Project\\Payments\\Web" },
  iteration: {
    name: "Sprint 3",
    path: "Example Project\\Release 1\\Sprint 3",
    current: true,
  },
  assignee: { name: "You" },
  webUrl: "https://dev.azure.com/example-org/example/_workitems/edit/24",
  designLinks: [
    { label: "Checkout flow", url: "https://figma.com/file/example-1" },
    {
      label: "Saved cards: empty state",
      url: "https://figma.com/file/example-2",
    },
  ],
};
const state = (name: string, category: string, color: string, confirm = false): StateOption => ({
  name,
  category,
  color,
  current: name === "Committed",
  confirm,
  tooltip: name === "Committed" ? "#24 is in Committed" : `Move #24 from Committed to ${name}`,
});
const states = [
  state("New", "Proposed", "#b2b2b2"),
  state("Approved", "Proposed", "#b2b2b2"),
  state("Committed", "InProgress", "#007acc"),
  state("Done", "Completed", "#339933", true),
];
/** The real header and state bar in the header slot, to check the page's vertical rhythm. */
export const Composed: Story = {
  args: {
    canGoBack: true,
    backLabel: "Back to #23",
    onBack: () => {},
    onPin: () => {},
    pinLabel: "Pin: keep #24 in its own tab",
    header: (
      <>
        <DetailsHeader header={FULL} />
        <StateBar states={states} />
      </>
    ),
  },
  decorators: [width(1100)],
  parameters: hidden,
};
