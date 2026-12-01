import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { TEAM_COLOURS, teamBadges } from "../../../core/cards/teamInitials.ts";
import { componentDocs } from "../storyFrames.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { T } from "../../../../design/data.ts";
import { TeamBadge } from "./TeamBadge.tsx";

/** The badges sit with a gap, as they do in a card. */
const gap = (Story: () => ReactNode) => (
  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-1)" }}>
    <Story />
  </div>
);

const meta = {
  title: "Markers/TeamBadge",
  decorators: [gap],
  component: TeamBadge,
  args: { name: "Checkout" },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof TeamBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

const TEAMS = [
  "Checkout",
  "Payments",
  "Payroll",
  "Mobile Apps",
  "Platform Team",
  "Data Insights",
] as const;
const BADGES = teamBadges(TEAMS);

export const Default: Story = {};
/** The full team name in the tooltip. */
export const Tooltip: Story = { args: { open: true }, parameters: { boardsUI: { layout: "row" } } };
export const Teams: Story = {
  render: () => (
    <>
      {TEAMS.map((name) => (
        <TeamBadge key={name} name={name} {...BADGES.get(name)!} />
      ))}
    </>
  ),
};
export const Small: Story = {
  render: () => (
    <>
      {TEAMS.map((name) => (
        <TeamBadge key={name} name={name} size="sm" />
      ))}
    </>
  ),
};
/** The six colours of the palette. */
export const Palette: Story = {
  render: () => (
    <>
      {Array.from({ length: TEAM_COLOURS }, (_, colour) => (
        <TeamBadge key={colour} name={`Team ${colour}`} initials={`T${colour}`} colour={colour} />
      ))}
    </>
  ),
};
/** As high as the RefBadge beside it, in both sizes. */
export const BesideRefBadge: Story = {
  render: () => (
    <>
      <RefBadge kind="item" id={1042} type={T.Pbi} category="InProgress" />
      <TeamBadge name="Checkout" />
      <RefBadge kind="item" id={1042} type={T.Pbi} category="InProgress" size="sm" />
      <TeamBadge name="Checkout" size="sm" />
    </>
  ),
};
/** The user's own colours (`romeo-azdo.teams.colors`) replace the palette pick; a team without one keeps it. */
export const Override: Story = {
  render: () => (
    <>
      <TeamBadge name="Alpha Team" override="#e5484d" />
      <TeamBadge name="Beta Squad" override="#30a46c" />
      <TeamBadge name="Gamma Crew" />
      <TeamBadge name="Alpha Team" override="#e5484d" size="sm" />
      <TeamBadge name="Beta Squad" override="#30a46c" size="sm" />
    </>
  ),
};
