import type { Meta, StoryObj } from "@storybook/react-vite";
import { buildChain } from "../../../core/cards/hoverCard.ts";
import { IN_REVIEW } from "../TrackBars/storyTracks.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { PopoverCard } from "./Popover.tsx";
import { WorkItemHover, WorkItemHoverCard, type WorkItemHoverCardProps } from "./WorkItemHover.tsx";

const type = { name: "Task", color: "#f2cb1d", icon: "icon_clipboard" };
const story = { name: "User Story", color: "#009ccc", icon: "icon_book" };
const active = { name: "Active", category: "InProgress" as const, color: "#007acc" };
const closed = { name: "Closed", category: "Completed" as const, color: "#339933" };
const fresh = { name: "New", category: "Proposed" as const, color: "#b2b2b2" };
const checkout = { name: "Checkout", initials: "CHE", colour: 2 };
const payments = { name: "Payments", initials: "PAY", colour: 4 };
const it2 = { name: "Iteration 2", start: "2026-11-09", finish: "2026-11-20" };
const it3 = { name: "Iteration 3", start: "2026-11-23", finish: "2026-12-04" };

const base: WorkItemHoverCardProps = {
  id: 24,
  type: story,
  state: active,
  title: "Pay with a saved card",
  team: { name: "Checkout", initials: "CHE", colour: 2 },
  assignee: { name: "User 2" },
  stations: IN_REVIEW,
  onOpen: () => {},
};

const chain = buildChain({
  self: { id: 24, title: base.title, sprint: it2, team: checkout },
  predecessors: [
    {
      id: 16,
      title: "Store cards securely",
      type: story,
      state: active,
      sprint: it3,
      team: payments,
    },
    {
      id: 12,
      title: "Card vault account",
      type: story,
      state: closed,
      sprint: it2,
      team: checkout,
    },
  ],
  successors: [{ id: 30, title: "One-click reorder", type: story, state: fresh }],
});

const meta = {
  title: "Overlays/Popover",
  component: WorkItemHoverCard,
  args: base,
  decorators: [
    (Story) => (
      <PopoverCard width={300}>
        <Story />
      </PopoverCard>
    ),
  ],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 16 },
  },
} satisfies Meta<typeof WorkItemHoverCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** No predecessor, no successor: no chain. */
export const NoChain: Story = {
  args: {
    rows: [
      { k: "State", v: "Active" },
      { k: "Sprint", v: "Iteration 2" },
      { k: "Effort", v: "5 pts" },
    ],
  },
};
/** A predecessor planned after the item's sprint is red, with its note; a line with no sprint is amber. */
export const RedAndAmberChain: Story = { args: { chain } };
/** Items the view does not hold: their id only. */
export const IdOnly: Story = {
  args: {
    chain: buildChain({
      self: { id: 24, title: base.title, sprint: it2 },
      predecessors: [{ id: 41 }],
      successors: [{ id: 44 }],
    })!,
  },
};
/** A Details dependency row: no chain of its own, rows and the risk line. */
export const DependencyRow: Story = {
  render: () => (
    <WorkItemHoverCard
      id={16}
      type={type}
      state={active}
      title="Store cards securely"
      assignee={{ name: "User 2" }}
      rows={[
        { k: "State", v: "Active" },
        { k: "Sprint", v: "Iteration 3", tone: "red" },
        { k: "At risk", v: "its sprint ends after this item\u2019s sprint starts", tone: "red" },
      ]}
      onOpen={() => {}}
    />
  ),
};

/** At 260 px or less the sidebar draws no card: the id keeps its click. */
export const HiddenAt260: Story = {
  play: async () => {
    await new Promise((r) => setTimeout(r, 150));
    if (document.querySelector('[role="dialog"][aria-label^="#"]'))
      throw new Error("A hover card is drawn at 260 px");
  },
  decorators: [
    (Story) => (
      <div
        data-panel=""
        style={{ width: 260, outline: "1px dashed var(--hairline-strong)", padding: 8 }}
      >
        <WorkItemHover {...base}>
          <button type="button">#24 (no hover card at 260 px)</button>
        </WorkItemHover>
        <div hidden>
          <Story />
        </div>
      </div>
    ),
  ],
};

/** The card open from its anchor, as the webview draws it after the delay. */
export const OpenFromId: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 340, minHeight: 420 }}>
        <WorkItemHover {...base} chain={chain!} open>
          <button type="button">#24</button>
        </WorkItemHover>
        <div hidden>
          <Story />
        </div>
      </div>
    ),
  ],
};
