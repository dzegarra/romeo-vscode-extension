import type { Meta, StoryObj } from "@storybook/react-vite";
import type { Filter } from "../../../core/find/filters.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import readme from "./README.md?raw";
import { ADDED, day, LONG_NAMED, OFFERED, PROPERTIES, UNREAD } from "./filterFixtures.stories.ts";
import type { FilterProperty } from "./BoardFilter.tsx";
import { Board } from "./storyBoard.tsx";

const meta = {
  title: "Controls/BoardFilter",
  component: Board,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ minHeight: 640 }}>
        <Story />
      </div>
    ),
    width(700),
  ],
} satisfies Meta<typeof Board>;
export default meta;
type Story = StoryObj<typeof meta>;

const light = { globals: { theme: "light" } };

const inUse: Filter[] = [
  { property: "type", values: ["Bug", "Product Backlog Item"] },
  { property: "tags", values: ["api", "web", "checkout"] },
  { property: "effort", values: [], none: true, from: 5, to: 8 },
];

export const Idle: Story = {};
export const InUse: Story = { args: { filters: inUse } };
export const InUseLight: Story = { args: InUse.args!, ...light };
export const Disabled: Story = { args: { disabled: true } };

export const Properties: Story = { args: { view: "list" } };
export const PropertiesInUse: Story = { args: { filters: inUse, view: "list" } };
export const PropertiesInUseLight: Story = { args: PropertiesInUse.args!, ...light };
/** The Sprint timeline offers Type and Tags. */
export const Timeline: Story = {
  args: {
    properties: PROPERTIES.filter((p) => p.id === "type" || p.id === "tags"),
    filters: [{ property: "tags", values: ["api"] }],
    view: "list",
  },
};

export const Types: Story = {
  args: {
    filters: [{ property: "type", values: ["Product Backlog Item", "Bug"] }],
    view: "type",
  },
};
export const States: Story = { args: { view: "state" } };
export const Badges: Story = {
  args: { filters: [{ property: "badges", values: ["late", "sprint"] }], view: "badges" },
};
export const BadgesLight: Story = { args: Badges.args!, ...light };
/** No item of the board has a badge. */
export const Empty: Story = { args: { empty: true, view: "badges" } };
export const EmptyLight: Story = { args: Empty.args!, ...light };
/** More than 10 values: a search box, the ticked first (one at 0) and "None" last. */
export const LongList: Story = {
  args: { filters: [{ property: "tags", values: ["api", "web", "checkout"] }], view: "tags" },
};
export const LongListLight: Story = { args: LongList.args!, ...light };
export const SearchNoResult: Story = {
  args: LongList.args!,
  play: async () => {
    const input = await until(() =>
      document.querySelector<HTMLInputElement>('[role="dialog"] input[type="search"]'),
    );
    type(input, "infra");
  },
};
export const Assignee: Story = {
  args: { filters: [{ property: "assignee", values: ["You"] }], view: "assignee" },
};
export const Range: Story = {
  args: {
    filters: [{ property: "effort", values: [], none: true, from: 5, to: 8 }],
    view: "effort",
  },
};
export const RangeLight: Story = { args: Range.args!, ...light };
export const RangeNotValid: Story = {
  args: { filters: [{ property: "effort", values: ["3"], from: 8, to: 5 }], view: "effort" },
};
export const RangeNotValidLight: Story = { args: RangeNotValid.args!, ...light };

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

export const FiltersInUse: Story = { args: { properties: all, filters: many, view: "list" } };
export const FiltersInUseLight: Story = { args: FiltersInUse.args!, ...light };
export const LongValuesInUse: Story = {
  args: { properties: longProperties, filters: long, view: "list" },
};
export const NotApplied: Story = {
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
export const NotAppliedLight: Story = { args: NotApplied.args!, ...light };
export const ButtonTooltip: Story = { args: { properties: all, filters: many, tipOpen: true } };
export const ButtonTooltipLight: Story = { args: ButtonTooltip.args!, ...light };
/** Long values wrap inside their own column. */
export const ButtonTooltipLong: Story = {
  args: { properties: longProperties, filters: long, tipOpen: true },
};

const ready = { state: "ready" as const, offered: OFFERED };
export const MoreFiltersList: Story = { args: { view: "more", fields: ready } };
export const MoreFiltersListLight: Story = { args: MoreFiltersList.args!, ...light };
export const MoreFiltersNoResult: Story = {
  args: MoreFiltersList.args!,
  play: async () => {
    const input = await until(() =>
      document.querySelector<HTMLInputElement>('[role="dialog"] input[type="search"]'),
    );
    type(input, "risk");
  },
};
export const MoreFiltersLoading: Story = { args: { view: "more" } };
export const MoreFiltersFailed: Story = {
  args: { view: "more", fields: { state: "failed", offered: [] } },
};
export const MoreFiltersAllAdded: Story = {
  args: { view: "more", fields: { state: "ready", offered: [] } },
};
export const AddedPicklist: Story = {
  args: {
    properties: all,
    filters: [{ property: "field:Priority", values: ["1"] }],
    view: "field:Priority",
  },
};
export const AddedYesNo: Story = {
  args: {
    properties: all,
    filters: [{ property: "field:Blocked", values: ["Yes"] }],
    view: "field:Blocked",
  },
};
export const ValuesReading: Story = {
  args: { properties: [...PROPERTIES, ...UNREAD], view: "field:Priority" },
};
export const ValuesFailed: Story = {
  args: { properties: [...PROPERTIES, ...UNREAD], view: "field:Severity" },
};
export const DateRange: Story = {
  args: {
    properties: all,
    filters: [{ property: "field:Target", values: [], to: day("2027-03-12") }],
    view: "field:Target",
  },
};
export const DateRangeLight: Story = { args: DateRange.args!, ...light };
export const DateRangeNotValid: Story = {
  args: {
    properties: all,
    filters: [
      { property: "field:Target", values: [], from: day("2027-03-12"), to: day("2027-02-01") },
    ],
    view: "field:Target",
  },
};
export const DateRangeEmpty: Story = { args: { properties: all, view: "field:Target" } };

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
