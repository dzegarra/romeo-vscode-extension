// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end
import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import type { KindOffer } from "../../../core/planner/linkEdits.ts";
import { LinkCard } from "./LinkCard.tsx";

const offers: KindOffer[] = [
  { link: { kind: "dependency", first: 1042, then: 1077 } },
  { link: { kind: "dependency", first: 1077, then: 1042 } },
  { link: { kind: "related", a: 1042, b: 1077 } },
  { link: { kind: "duplicate", duplicate: 1042, of: 1077 } },
  { link: { kind: "duplicate", duplicate: 1077, of: 1042 } },
];
const [d1, d2, ...rest] = offers as [KindOffer, KindOffer, ...KindOffer[]];

const meta = {
  title: "Planner/LinkCard",
  component: LinkCard,
  decorators: [width(300)],
  args: {
    from: 1042,
    to: 1077,
    offers,
    ends: {
      1042: {
        type: "Product Backlog Item",
        title: "Pay with a saved card",
        sprint: "Sprint 127",
        team: "Platform",
        parent: "Feature: Checkout",
      },
      1077: undefined,
    },
  },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof LinkCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AllKinds: Story = {};
export const Late: Story = { args: { offers: [{ ...d1, late: true }, d2, ...rest] } };
export const AlreadyThere: Story = { args: { offers: [{ ...d1, off: "already" }, d2, ...rest] } };
export const Cycle: Story = { args: { offers: [d1, { ...d2, off: "cycle" }, ...rest] } };
export const Writing: Story = { args: { writing: true } };
export const Error: Story = {
  args: { error: "#1077 has no such link any more: refresh the plan." },
};
