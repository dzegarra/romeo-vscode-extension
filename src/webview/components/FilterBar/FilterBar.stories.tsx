import type { Meta, StoryObj } from "@storybook/react-vite";
import type { Filter } from "../../../core/find/filters.ts";
import type { FilterProperty } from "./FilterList.tsx";
import { ADDED, day, LONG_NAMED, OFFERED, PROPERTIES, UNREAD } from "./filterFixtures.stories.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import readme from "./README.md?raw";
import { Bar } from "./storyBar.tsx";

const meta = {
  title: "Controls/FilterBar",
  component: Bar,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", padding: 8 },
  },
  decorators: [width(480)],
} satisfies Meta<typeof Bar>;
export default meta;
type Story = StoryObj<typeof meta>;

const light = { globals: { theme: "light" } };
/** Room under the bar for the list or the tooltip. */
const tall: Story["decorators"] = [
  (Story) => (
    <div style={{ minHeight: 560 }}>
      <Story />
    </div>
  ),
];

const count = (total: number, position = 0) => ({ count: total, position, undrawn: false });
const one: Filter[] = [{ property: "type", values: ["Bug"] }];
const two: Filter[] = [...one, { property: "tags", values: ["api"] }];
const three: Filter[] = [...two, { property: "effort", values: ["3"] }];

export const Empty: Story = {};
export const EmptyLight: Story = { ...light };
/** The bar's own text, then each example, typed and erased in turn. */
export const Examples: Story = {
  args: { examples: ["#1204", "Pay with a saved card", "Ana Núñez"] },
};
export const Text: Story = { args: { text: "saved", result: count(12) } };
export const OneFilter: Story = { args: { filters: one, result: count(12) } };
export const OneFilterValues: Story = {
  args: { filters: [{ property: "tags", values: ["api", "web", "data"] }], result: count(30) },
};
export const OneFilterBadges: Story = {
  args: { filters: [{ property: "badges", values: ["late", "sprint"] }], result: count(6) },
};
export const SeveralFilters: Story = { args: { filters: three, result: count(4) } };
export const TextAndFilters: Story = {
  args: { text: "saved", filters: two, result: count(5, 2) },
};
export const TextAndFiltersLight: Story = { args: TextAndFilters.args!, ...light };
/** Nothing has the word typed: the matches have similar ones. */
const similar = (total: number, position = 0) => ({
  ...count(total, position),
  similarTo: "mnitor",
});
export const Similar: Story = { args: { text: "mnitor", result: similar(3) } };
export const SimilarLight: Story = { args: Similar.args!, ...light };
export const SimilarOne: Story = { args: { text: "mnitor", result: similar(1) } };
export const SimilarWalking: Story = { args: { text: "mnitor", result: similar(3, 1) } };
export const SimilarLargest: Story = {
  args: { text: "mnitor", filters: one, result: similar(1240, 120) },
};
/** Little room: the text is cut, the count never is. */
export const SimilarNarrow: Story = {
  args: {
    text: "mnitor milk machine",
    filters: one,
    result: { ...similar(12, 2), similarTo: "mnitor milk machine" },
  },
  decorators: [width(340)],
};
export const SimilarTooltip: Story = {
  decorators: tall,
  args: { text: "mnitor", result: similar(3), tipOpen: true },
};
export const NoMatch: Story = { args: { text: "refund", filters: two, result: count(0) } };
export const NoMatchLight: Story = { args: NoMatch.args!, ...light };
export const NotShown: Story = {
  args: { text: "refund", result: { count: 0, position: 0, undrawn: true } },
};
export const Chain: Story = {
  args: { focus: { id: 60295, chain: true }, result: count(3, 2) },
};
export const OneItem: Story = {
  args: { focus: { id: 60295, chain: false }, result: count(1, 1) },
};
export const LargestNumbers: Story = {
  args: {
    focus: { id: 60295, chain: true },
    text: "api",
    filters: three,
    result: count(1240, 120),
  },
};
export const Disabled: Story = { args: { disabled: true } };
/** A narrow place: less than 80 px would be left for the text, so the filter is a number. */
export const Narrow: Story = {
  args: { focus: { id: 60295, chain: true }, filters: one, result: count(3, 2) },
  decorators: [width(340)],
};

const inUse: Filter[] = [
  { property: "type", values: ["Bug", "Product Backlog Item"] },
  { property: "tags", values: ["api", "web", "checkout"] },
  { property: "effort", values: [], none: true, from: 5, to: 8 },
];

export const Properties: Story = {
  decorators: tall,
  args: { view: "list" },
};
export const PropertiesInUse: Story = {
  decorators: tall,
  args: { filters: inUse, view: "list" },
};
export const PropertiesInUseLight: Story = {
  decorators: tall,
  args: PropertiesInUse.args!,
  ...light,
};
/** The Sprint timeline offers Type and Tags. */
export const Timeline: Story = {
  decorators: tall,
  args: {
    properties: PROPERTIES.filter((p) => p.id === "type" || p.id === "tags"),
    filters: [{ property: "tags", values: ["api"] }],
    view: "list",
  },
};

export const Types: Story = {
  decorators: tall,
  args: {
    filters: [{ property: "type", values: ["Product Backlog Item", "Bug"] }],
    view: "type",
  },
};
export const States: Story = {
  decorators: tall,
  args: { view: "state" },
};
export const Badges: Story = {
  decorators: tall,
  args: { filters: [{ property: "badges", values: ["late", "sprint"] }], view: "badges" },
};
export const BadgesLight: Story = {
  decorators: tall,
  args: Badges.args!,
  ...light,
};
/** No item of the board has a badge. */
export const NoValues: Story = {
  decorators: tall,
  args: { empty: true, view: "badges" },
};
export const NoValuesLight: Story = {
  decorators: tall,
  args: NoValues.args!,
  ...light,
};
/** More than 10 values: a search box, the ticked first (one at 0) and "None" last. */
export const LongList: Story = {
  decorators: tall,
  args: { filters: [{ property: "tags", values: ["api", "web", "checkout"] }], view: "tags" },
};
export const LongListLight: Story = {
  decorators: tall,
  args: LongList.args!,
  ...light,
};
export const SearchNoResult: Story = {
  decorators: tall,
  args: LongList.args!,
  play: async () => {
    const input = await until(() =>
      document.querySelector<HTMLInputElement>('[role="dialog"] input[type="search"]'),
    );
    type(input, "infra");
  },
};
export const Assignee: Story = {
  decorators: tall,
  args: { filters: [{ property: "assignee", values: ["You"] }], view: "assignee" },
};
export const Range: Story = {
  decorators: tall,
  args: {
    filters: [{ property: "effort", values: [], none: true, from: 5, to: 8 }],
    view: "effort",
  },
};
export const RangeLight: Story = {
  decorators: tall,
  args: Range.args!,
  ...light,
};
export const RangeNotValid: Story = {
  decorators: tall,
  args: { filters: [{ property: "effort", values: ["3"], from: 8, to: 5 }], view: "effort" },
};
export const RangeNotValidLight: Story = {
  decorators: tall,
  args: RangeNotValid.args!,
  ...light,
};

const all: readonly FilterProperty[] = [...PROPERTIES, ...ADDED];
const many: Filter[] = [
  { property: "type", values: ["Feature", "Bug"] },
  { property: "tags", values: ["api", "billing", "data", "docs", "web"] },
  { property: "badges", values: ["late", "sprint", "noSprint"] },
  { property: "effort", values: [], none: true, from: 5, to: 8 },
  { property: "field:Priority", values: ["1"] },
  { property: "field:Target", values: [], to: day("2027-03-12") },
];
const long: Filter[] = [
  { property: "type", values: ["Bug"] },
  {
    property: "tags",
    values: [
      "checkout and payments for saved cards and wallets",
      "customer request from the quarterly review",
      // Not among the board's tags either: known ones would be listed first.
      "follow-up",
      "partner",
    ],
  },
  { property: "field:Score", values: ["You", "User 2", "User 3"] },
];
const longProperties = [...PROPERTIES, LONG_NAMED];

export const FiltersInUse: Story = {
  decorators: tall,
  args: { properties: all, filters: many, view: "list" },
};
export const FiltersInUseLight: Story = {
  decorators: tall,
  args: FiltersInUse.args!,
  ...light,
};
export const LongValuesInUse: Story = {
  decorators: tall,
  args: { properties: longProperties, filters: long, view: "list" },
};
export const NotApplied: Story = {
  decorators: tall,
  args: {
    properties: [...PROPERTIES, ...UNREAD],
    filters: [
      { property: "type", values: ["Bug"] },
      { property: "effort", values: [], from: 8, to: 5 },
      { property: "field:Priority", values: ["1"] },
      { property: "field:Severity", values: ["2"] },
    ],
    view: "list",
  },
};
export const NotAppliedLight: Story = {
  decorators: tall,
  args: NotApplied.args!,
  ...light,
};
export const Tooltip: Story = {
  decorators: tall,
  args: { properties: all, filters: many, tipOpen: true },
};
export const TooltipLight: Story = {
  decorators: tall,
  args: Tooltip.args!,
  ...light,
};
/** Long values wrap inside their own column. */
export const TooltipLong: Story = {
  decorators: tall,
  args: { properties: longProperties, filters: long, tipOpen: true },
};

const ready = { state: "ready" as const, offered: OFFERED };
export const MoreFiltersList: Story = {
  decorators: tall,
  args: { view: "more", fields: ready },
};
export const MoreFiltersListLight: Story = {
  decorators: tall,
  args: MoreFiltersList.args!,
  ...light,
};
export const MoreFiltersNoResult: Story = {
  decorators: tall,
  args: MoreFiltersList.args!,
  play: async () => {
    const input = await until(() =>
      document.querySelector<HTMLInputElement>('[role="dialog"] input[type="search"]'),
    );
    type(input, "risk");
  },
};
export const MoreFiltersLoading: Story = {
  decorators: tall,
  args: { view: "more" },
};
export const MoreFiltersFailed: Story = {
  decorators: tall,
  args: { view: "more", fields: { state: "failed", offered: [] } },
};
export const MoreFiltersAllAdded: Story = {
  decorators: tall,
  args: { view: "more", fields: { state: "ready", offered: [] } },
};
export const AddedPicklist: Story = {
  decorators: tall,
  args: {
    properties: all,
    filters: [{ property: "field:Priority", values: ["1"] }],
    view: "field:Priority",
  },
};
export const AddedYesNo: Story = {
  decorators: tall,
  args: {
    properties: all,
    filters: [{ property: "field:Blocked", values: ["Yes"] }],
    view: "field:Blocked",
  },
};
export const ValuesReading: Story = {
  decorators: tall,
  args: { properties: [...PROPERTIES, ...UNREAD], view: "field:Priority" },
};
export const ValuesFailed: Story = {
  decorators: tall,
  args: { properties: [...PROPERTIES, ...UNREAD], view: "field:Severity" },
};
export const DateRange: Story = {
  decorators: tall,
  args: {
    properties: all,
    filters: [{ property: "field:Target", values: [], to: day("2027-03-12") }],
    view: "field:Target",
  },
};
export const DateRangeLight: Story = {
  decorators: tall,
  args: DateRange.args!,
  ...light,
};
export const DateRangeNotValid: Story = {
  decorators: tall,
  args: {
    properties: all,
    filters: [
      { property: "field:Target", values: [], from: day("2027-03-12"), to: day("2027-02-01") },
    ],
    view: "field:Target",
  },
};
export const DateRangeEmpty: Story = {
  decorators: tall,
  args: { properties: all, view: "field:Target" },
};

const board = (
  ids: readonly string[],
  filters: Filter[],
  text: string,
  result: ReturnType<typeof count>,
): Story => ({
  args: { properties: PROPERTIES.filter((p) => ids.includes(p.id)), filters, text, result },
});
export const ReleasePlanner: Story = board(
  ["type", "state", "tags", "badges", "assignee", "effort"],
  one,
  "",
  count(12),
);
export const CapacityPlanner: Story = board(
  ["type", "state", "tags", "badges", "effort"],
  two,
  "export",
  count(2, 1),
);
export const SprintTimeline: Story = board(
  ["type", "tags"],
  [{ property: "tags", values: ["api"] }],
  "",
  count(6),
);

async function until<T>(find: () => T | null): Promise<T> {
  for (;;) {
    const found = find();
    if (found) return found;
    await new Promise((done) => setTimeout(done, 50));
  }
}

/** Types as a person would, so React hears it. */
function type(input: HTMLInputElement, text: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
