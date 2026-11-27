import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CUSTOM, SCRUM_24 } from "../../../../design/data.ts";
import { Breadcrumb } from "./Breadcrumb.tsx";

const meta = {
  title: "Rows/Breadcrumb",
  component: Breadcrumb,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", width: 300 },
  },
} satisfies Meta<typeof Breadcrumb>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Scrum: Story = { args: { items: SCRUM_24.breadcrumb! } };
export const InheritedProcess: Story = {
  args: { items: CUSTOM.groups[0]!.cards[0]!.breadcrumb! },
};

const LONG = [
  {
    id: 11,
    type: { name: "Epic", color: "#FF7B00", icon: "icon_crown" },
    title: "Checkout that keeps customers coming back in every market we sell to",
  },
  {
    id: 18,
    type: { name: "Feature", color: "#773B93", icon: "icon_trophy" },
    title: "Saved payment methods for returning customers across every storefront",
  },
  {
    id: 23,
    type: { name: "Product Backlog Item", color: "#0098C7", icon: "icon_list" },
    title: "Store a card after the first payment when the customer agrees to keep it on file",
  },
];
const SHORT = [
  { ...LONG[0]!, title: "Checkout that keeps customers" },
  { ...LONG[1]!, title: "Saved payment methods" },
  { ...LONG[2]!, title: "Store a card after the first payment" },
];
/** The details header: every parent with its title (approved 2026-11-27). */
export const AllTitles: Story = {
  args: { items: SHORT, titles: "all", onOpen: () => {} },
  parameters: { boardsUI: { width: 1036 } },
};
export const AllTitlesLong: Story = {
  args: { items: LONG, titles: "all", onOpen: () => {} },
  parameters: { boardsUI: { width: 1036 } },
};
export const AllTitlesNarrow: Story = {
  args: { items: SHORT, titles: "all", onOpen: () => {} },
  decorators: [
    (S) => (
      <div style={{ width: 400 }}>
        <S />
      </div>
    ),
  ],
};
