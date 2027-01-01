import { expect, userEvent, waitFor, within } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { buildChain } from "../../../core/cards/hoverCard.ts";
import { hoverChain, type ChainItem } from "../../../core/planner/chain.ts";
import { TWO_OPEN } from "../WorkItemCard/storyCards.ts";
import frames from "./PopoverStories.module.css";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { PopoverCard } from "./Popover.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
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
  track: TWO_OPEN.itemTrack,
  onOpen: () => {},
};

/** The item's ID badge, the anchor `WorkItemCard` wraps in `WorkItemHover`. */
function IdBadge() {
  return (
    <RefBadge
      kind="item"
      id={24}
      size="md"
      type={story}
      category={active.category}
      stateName={active.name}
      tabIndex={0}
    />
  );
}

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
      <div data-panel="" className={frames.narrow}>
        <WorkItemHover {...base}>
          <IdBadge />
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
      <div className={frames.open}>
        <WorkItemHover {...base} chain={chain!} open>
          <IdBadge />
        </WorkItemHover>
        <div hidden>
          <Story />
        </div>
      </div>
    ),
  ],
};

/** Keyboard focus on the ID badge (Tab): the focus ring shows and the card opens at once. */
export const OpenOnKeyboardFocus: Story = {
  decorators: [
    (Story) => (
      <div className={frames.open}>
        <WorkItemHover {...base} chain={chain!}>
          <IdBadge />
        </WorkItemHover>
        <div hidden>
          <Story />
        </div>
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    const badge = within(canvasElement).getAllByText("24")[0]!.closest("[tabindex]");
    await expect(badge).toHaveFocus();
    await waitFor(() =>
      expect(document.querySelector('[role="dialog"][aria-label^="#"]')).not.toBeNull(),
    );
  },
};

/** A PBI of the Release planner: the sprint `n` (two weeks each), or none. */
const planned = (id: number, title: string, n: number | undefined, links: number[] = []) =>
  [
    id,
    {
      id,
      title,
      level: "requirement",
      open: true,
      iterationPath: n === undefined ? "Project" : `Project\\Iteration ${String(n)}`,
      ...(n === undefined ? {} : { from: n * 14, to: n * 14 + 14 }),
      predecessorIds: links,
    } satisfies ChainItem,
  ] as const;

/** The planner's chain (042/FR-012) of item 24, which waits for `before`; a line goes to the board (FR-013). */
function boardChain(
  before: readonly (readonly [number, ChainItem])[],
  extra: Partial<WorkItemHoverCardProps> = {},
): Partial<WorkItemHoverCardProps> {
  const items = new Map<number, ChainItem>([
    planned(24, base.title, 2, [...before.map(([id]) => id), ...(extra.plain ?? [])]),
    ...before,
  ]);
  const chain = hoverChain({ items, id: 24, look: () => ({ type: story, state: active }) });
  return { chain: chain!, onLine: () => {}, ...extra };
}

export const BoardChainInOrder: Story = {
  args: boardChain([planned(12, "Card vault account", 1), planned(16, "Store cards securely", 1)]),
};

export const BoardChainWrongOrder: Story = {
  args: boardChain([planned(12, "Card vault account", 1), planned(16, "Store cards securely", 3)]),
};

export const BoardChainNoSprint: Story = {
  args: boardChain([planned(16, "Store cards securely", undefined)]),
};

/** An item the board does not draw: its line is plain text. */
export const BoardChainPlainLine: Story = {
  args: boardChain([planned(12, "Card vault account", 1)], { plain: new Set([999]) }),
};

export const BoardChainMore: Story = {
  args: boardChain(
    Array.from({ length: 11 }, (_, i) => planned(30 + i, `Part ${String(i + 1)} of the vault`, 1)),
  ),
};
