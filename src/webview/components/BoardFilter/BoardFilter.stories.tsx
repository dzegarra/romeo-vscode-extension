import type { Meta, StoryObj } from "@storybook/react-vite";
import type { Filter } from "../../../core/find/filters.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import readme from "./README.md?raw";
import { PROPERTIES } from "./filterFixtures.stories.ts";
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
  args: { chips: false },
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
