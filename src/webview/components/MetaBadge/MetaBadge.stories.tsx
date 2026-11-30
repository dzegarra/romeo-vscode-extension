import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { T } from "../../../../design/data.ts";
import { componentDocs } from "../storyFrames.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { MetaBadge } from "./MetaBadge.tsx";

/** The badges sit with a gap, as they do in a card. */
const gap = (Story: () => ReactNode) => (
  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-1)" }}>
    <Story />
  </div>
);

const meta = {
  title: "Markers/MetaBadge",
  decorators: [gap],
  component: MetaBadge,
  args: { tag: "checkout" },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof MetaBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Tag: Story = {};
export const Tags: Story = {
  render: () => (
    <>
      {["checkout", "mobile", "Blocked"].map((tag) => (
        <MetaBadge key={tag} tag={tag} />
      ))}
    </>
  ),
};
/** 1 red, 2 amber, the others grey. */
export const Priorities: Story = {
  render: () => (
    <>
      {[1, 2, 3, 4].map((p) => (
        <MetaBadge key={p} priority={p} />
      ))}
    </>
  ),
};
export const Small: Story = {
  render: () => (
    <>
      <MetaBadge tag="checkout" size="sm" />
      <MetaBadge priority={1} size="sm" />
      <MetaBadge priority={2} size="sm" />
      <MetaBadge priority={3} size="sm" />
    </>
  ),
};
/** As high as the RefBadge beside it, in both sizes. */
export const BesideRefBadge: Story = {
  render: () => (
    <>
      <RefBadge kind="item" id={1042} type={T.Pbi} category="InProgress" />
      <MetaBadge tag="checkout" />
      <MetaBadge priority={1} />
      <RefBadge kind="item" id={1042} type={T.Pbi} category="InProgress" size="sm" />
      <MetaBadge tag="checkout" size="sm" />
      <MetaBadge priority={1} size="sm" />
    </>
  ),
};
