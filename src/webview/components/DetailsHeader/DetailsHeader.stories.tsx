import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { T } from "../../../../design/data.ts";
import type { HeaderModel } from "../../detailsProtocol.ts";
import type { ActionsModel } from "../../detailsProtocol.ts";
import { ActionBar } from "../ActionBar/ActionBar.tsx";
import { DetailsHeader } from "./DetailsHeader.tsx";

const meta = {
  title: "Details/DetailsHeader",
  component: DetailsHeader,
  decorators: [width(1100)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof DetailsHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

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

export const Full: Story = { args: { header: FULL } };
const CRUMBS3: HeaderModel["breadcrumb"] = [
  { id: 11, type: T.Epic, title: "Checkout that keeps customers" },
  { id: 18, type: T.Feature, title: "Saved payment methods" },
  { id: 23, type: T.Pbi, title: "Store a card after the first payment" },
];
/** Every ancestor, top first; a crumb opens its item. */
export const ThreeLevels: Story = {
  args: {
    header: { ...FULL, breadcrumb: CRUMBS3, type: T.Task, id: 25 },
    onOpen: () => {},
  },
};
/** Tooltips open: the iteration's path (and, below, the area's). */
export const NoSprintRoot: Story = {
  args: {
    header: {
      ...FULL,
      breadcrumb: [],
      assignee: undefined,
      iteration: {
        name: "Example Project",
        path: "Example Project",
        current: false,
      },
      area: { name: "Example Project", path: "Example Project" },
      badges: [],
      tags: [],
      designLinks: [],
    },
  },
};
/** The sub-header line wraps when narrow. */
export const NarrowWraps: Story = {
  args: { header: FULL },
  decorators: [width(300)],
};
export const Narrow640: Story = {
  args: { header: FULL },
  decorators: [width(640)],
};
export const NoParent: Story = {
  args: { header: { ...FULL, breadcrumb: [] } },
};
export const NoAssignee: Story = {
  args: {
    header: {
      ...FULL,
      breadcrumb: [],
      type: T.Bug,
      id: 32,
      title: "Card picker crashes on empty list",
      assignee: undefined,
      badges: [],
      tags: ["regression"],
      iteration: {
        name: "Sprint 2",
        path: "Example Project\\Release 1\\Sprint 2",
        current: false,
      },
      designLinks: [],
    },
  },
};
export const NoBadges: Story = {
  args: {
    header: {
      ...FULL,
      badges: [],
      iteration: undefined,
      area: undefined,
      designLinks: [],
    },
  },
};
export const DesignLinks: Story = {
  args: {
    header: {
      ...FULL,
      breadcrumb: [],
      badges: [],
      tags: [],
      iteration: undefined,
      area: undefined,
    },
  },
};
export const LongTitle: Story = {
  args: {
    header: {
      ...FULL,
      title: "Show the saved cards of a customer who signed in with another identity provider",
      assignee: { name: "User 2" },
      badges: [],
      tags: [],
      iteration: undefined,
      area: undefined,
      designLinks: [],
    },
  },
  decorators: [width(420)],
};

// The action buttons in the header (013 FR-001): the `actions` slot takes the ActionBar.
const LISTED: ActionsModel = {
  primary: { action: "createPullRequest" },
  checkout: {
    branch: "feature/24-pay-with-saved-card",
    menu: ["deleteBranch"],
  },
  more: ["reload"],
};
const NO_CRUMBS = { ...FULL, breadcrumb: [] };
/** Create pull request is the next step, the branch is checked out: Checked out and ⋯ follow. */
export const ActionsListed: Story = {
  args: {
    header: NO_CRUMBS,
    actions: <ActionBar actions={LISTED} checkedOut />,
  },
};
/** Not in my list: See in Azure DevOps and ⋯ (Reload) only. */
export const ActionsNotListed: Story = {
  args: {
    header: NO_CRUMBS,
    actions: <ActionBar actions={{ more: ["reload"] }} />,
  },
};
/** Narrow: only the highlighted button stays; Checkout, Delete branch… and Reload are in ⋯ (open). */
export const ActionsNarrow: Story = {
  args: {
    header: NO_CRUMBS,
    actions: <ActionBar actions={LISTED} checkedOut narrow defaultOpen="more" />,
  },
  decorators: [
    // The panel as DetailsLayout draws it: the container, with the page's side padding. The
    // header's narrow rule reads the container's width.
    (S) => (
      <div style={{ width: 500, containerType: "inline-size", minHeight: 232 }}>
        <div style={{ padding: "0 calc(2 * var(--space-4))" }}>{S()}</div>
      </div>
    ),
  ],
};
/** A flow is running: its button says so, the others wait. */
export const ActionsRunning: Story = {
  args: {
    header: NO_CRUMBS,
    actions: <ActionBar actions={LISTED} checkedOut running="createPullRequest" />,
  },
};
