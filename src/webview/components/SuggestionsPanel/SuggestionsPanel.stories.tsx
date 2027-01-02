import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import readme from "./README.md?raw";
import type { Suggestion, SuggestionList } from "../../../core/planner/suggestions/types.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import { SuggestionsPanel } from "./SuggestionsPanel.tsx";

const suggestion = (
  n: number,
  kind: Suggestion["kind"],
  title: string,
  more: Partial<Suggestion> = {},
): Suggestion => ({
  key: `k${String(n)}`,
  signature: `s${String(n)}`,
  kind,
  n,
  targetIds: [n],
  title,
  why: "#105 is in Sprint 5 of Team A; its predecessor #106 is in Sprint 6 of Team A.",
  options: [],
  ...more,
});
const late = suggestion(1, "dependency", "#105 waits for #106, planned 2 weeks later", {
  options: [
    {
      text: "Move #106 (3 d) to Sprint 5, 4 d free",
      edit: { type: "move", id: 106, sprint: "example\\Sprint 5" },
      impact: ["Late 2 → 1"],
    },
    {
      text: "Move #105 (2 d) to Sprint 6, 6 d free",
      edit: { type: "move", id: 105, sprint: "example\\Sprint 6" },
      impact: ["Late 2 → 1"],
    },
  ],
});
const later = suggestion(2, "dependency", "#205 waits for #206, planned 2 weeks later");
const over = suggestion(3, "capacity", "User 2 is 2 d over in Sprint 3");
const area = suggestion(4, "parent", "3 items of #201 are in an area no team owns");
const fit = suggestion(5, "fit", "One-page checkout does not finish in time");
const items = [late, later, over, area, fit];

const stats = { applied: 12, notNow: 4, wrong: 2 };
const list = (more: Partial<SuggestionList> = {}): SuggestionList => ({
  items,
  stats,
  reading: false,
  unread: [],
  ...more,
});
const moved = suggestion(1, "dependency", "#105 waits for #106", {
  key: "done",
  options: [
    {
      text: "Move #106 (3 d) to Sprint 5",
      edit: { type: "move", id: 106, sprint: "example\\Sprint 5" },
      impact: [],
    },
  ],
});
const applied = [{ suggestion: moved, option: 0, at: new Date(2027, 0, 2, 10, 42).getTime() }];

const meta = {
  title: "Planner/SuggestionsPanel",
  component: SuggestionsPanel,
  decorators: [
    (Story) => (
      <div style={{ height: 456 }}>
        <Story />
      </div>
    ),
    width(380),
  ],
  args: {
    list: list(),
    onKind: fn(),
    onShowAll: fn(),
    onSelect: fn(),
    onApply: fn(),
    onSecondary: fn(),
    onDismiss: fn(),
    onRetry: fn(),
    onClose: fn(),
  },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof SuggestionsPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

const light = { globals: { theme: "light" } };

export const List: Story = {
  args: { applied },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: /^All/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(canvas.getByText("Applied at 10:42 · Undo in Changes")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /^Capacity\s*1$/ }));
    await expect(args.onKind).toHaveBeenCalledWith("capacity");
    await userEvent.click(canvas.getByRole("button", { name: /waits for #206/ }));
    await expect(args.onSelect).toHaveBeenCalledWith("k2", 0);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(canvas.getByRole("button", { name: "Close" }));
    await expect(args.onClose).toHaveBeenCalledTimes(2);
  },
};
export const ListLight: Story = { args: { applied }, ...light };

export const OneKind: Story = {
  args: { kind: "dependency" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByRole("article")).toHaveLength(2);
  },
};
export const OneKindLight: Story = { args: OneKind.args!, ...light };

export const FilteredByPin: Story = {
  args: { only: ["k2", "k4"] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Showing 2 here")).toBeVisible();
    await expect(canvas.getAllByRole("article")).toHaveLength(2);
    await userEvent.click(canvas.getByRole("button", { name: "Show all suggestions" }));
    await expect(args.onShowAll).toHaveBeenCalled();
  },
};
export const FilteredByPinLight: Story = { args: FilteredByPin.args!, ...light };

const writes = [
  { label: "#106", text: "Iteration: Sprint 6 → Sprint 5", tone: "plain" as const },
  { label: "2 Tasks", text: "Iteration: Sprint 6 → Sprint 5", tone: "plain" as const },
];
export const Selected: Story = {
  args: { selected: { key: "k1", option: 0, lines: writes } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Apply" }));
    await expect(args.onApply).toHaveBeenCalledWith("k1", 0);
    // Escape in the Dismiss menu closes the menu only.
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: /Dismiss/ }));
    await body.findByRole("menuitem", { name: /Wrong/ });
    await userEvent.keyboard("{Escape}");
    await expect(args.onClose).not.toHaveBeenCalled();
  },
};
export const SelectedLight: Story = { args: Selected.args!, ...light };

export const PlanLocked: Story = {
  args: { ...Selected.args, locked: true },
  play: async ({ canvasElement }) => {
    const apply = within(canvasElement).getByRole("button", { name: "Edit plan to apply" });
    await expect(apply).toBeDisabled();
  },
};
export const PlanLockedLight: Story = { args: PlanLocked.args!, ...light };

export const Reading: Story = {
  args: { list: list({ items: [late, later], reading: true }) },
};
export const ReadingLight: Story = { args: Reading.args!, ...light };

export const KindNotRead: Story = {
  args: { list: list({ items: [later, area], unread: ["capacity"] }) },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Retry" }));
    await expect(args.onRetry).toHaveBeenCalledWith("capacity");
  },
};
export const KindNotReadLight: Story = { args: KindNotRead.args!, ...light };

const none = { applied: 0, notNow: 0, wrong: 0 };
export const NothingFound: Story = {
  args: { list: list({ items: [], stats: none }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Nothing to suggest")).toBeVisible();
    await expect(canvas.queryByRole("group", { name: "Kinds" })).toBeNull();
  },
};
export const NothingFoundLight: Story = { args: NothingFound.args!, ...light };

export const NothingFoundYet: Story = {
  args: { list: list({ items: [], stats: none, reading: true }) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText("Nothing to suggest")).toBeNull();
  },
};
export const NothingFoundYetLight: Story = { args: NothingFoundYet.args!, ...light };

/** More cards than fit: the head and the 30-day foot stay, the list scrolls. */
export const Scrolling: Story = {
  args: {
    list: list({
      items: Array.from({ length: 14 }, (_, i) =>
        suggestion(i + 1, "dependency", `#${String(105 + i)} waits for #${String(206 + i)}`),
      ),
    }),
  },
};
export const ScrollingLight: Story = { args: Scrolling.args!, ...light };
