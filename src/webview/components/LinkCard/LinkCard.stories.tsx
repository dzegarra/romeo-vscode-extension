// oxlint-disable unicorn/no-thenable -- `then` is the name of the dependency end
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { KindOffer } from "../../../core/planner/linkEdits.ts";
import { Button } from "../Button/Button.tsx";
import { LinkCardPopover, type LinkCardPopoverProps } from "./LinkCard.tsx";

/** The card on its real popover surface, under the target card it hangs from. */
function Open(args: Omit<LinkCardPopoverProps, "anchor">) {
  const target = useRef<HTMLButtonElement>(null);
  return (
    <div style={{ width: 340, height: 460 }}>
      <Button ref={target} variant="secondary" block>
        Target card #{args.to}
      </Button>
      <LinkCardPopover {...args} anchor={target} />
    </div>
  );
}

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
  component: LinkCardPopover,
  render: (args) => <Open {...args} />,
  args: {
    anchor: { current: null },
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
} satisfies Meta<typeof LinkCardPopover>;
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
