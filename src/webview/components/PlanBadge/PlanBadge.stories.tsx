import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { PlanBadge } from "./PlanBadge.tsx";

const gap = (Story: () => ReactNode) => (
  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-1)" }}>
    <Story />
  </div>
);

const meta = {
  title: "Markers/PlanBadge",
  decorators: [gap],
  component: PlanBadge,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof PlanBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Red: a predecessor is planned later. */
export const Late: Story = { args: { kind: "late" } };
/** Neutral: the sprint is not one of the team's. */
export const Sprint: Story = { args: { kind: "sprint" } };
/** Faint: a predecessor in the same sprint. */
export const Same: Story = { args: { kind: "same" } };
