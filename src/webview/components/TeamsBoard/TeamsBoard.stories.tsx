import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { fixture } from "./teamsFixture.ts";
import { TeamsBoard } from "./TeamsBoard.tsx";

const meta = {
  title: "Layout/TeamsBoard",
  component: TeamsBoard,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div
        style={{
          width: 1200,
          maxHeight: 720,
          overflow: "auto",
          border: "1px solid var(--hairline)",
        }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TeamsBoard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The Epics folded: one card each over its days. */
export const Folded: Story = { args: fixture({}).props };

/** Epics unfolded: their Features in packed rows, one opened with its PBIs and its "No sprint" line. */
export const Unfolded: Story = {
  args: fixture({ groupsOpen: [10, 20, 30], open: [11, 12, 31] }).props,
};

/** A lane folded to its pills. */
export const LaneFolded: Story = {
  args: fixture({ groupsOpen: [10], open: [11], foldedLanes: ["Team B"] }).props,
};

/** A team with no sprints in the release. */
export const NoSprints: Story = { args: fixture({ extraLanes: true }).props };

/** A lane that was not read, after the one with no sprints. */
export const NotRead: Story = {
  args: fixture({ extraLanes: true, groupsOpen: [10] }).props,
};

/** Below 80 px a week: titles alone. */
export const Eagle: Story = {
  args: fixture({ groupsOpen: [10, 30], open: [11], pxPerWeek: 40 }).props,
};
