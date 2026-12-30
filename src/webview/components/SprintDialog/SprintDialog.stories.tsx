import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import {
  BLOCKS,
  EXISTS,
  FOR_MOVE,
  MANY_TEAMS,
  NO_NAME,
  ONE,
  OWN,
  RELEASE_PATH,
  WARNINGS,
} from "./fixtures.ts";
import { SprintDialog } from "./SprintDialog.tsx";

const meta = {
  title: "Planner/SprintDialog",
  component: SprintDialog,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  args: {
    data: ONE,
    releasePath: RELEASE_PATH,
    onCreate: () => {},
    onCancel: () => {},
  },
} satisfies Meta<typeof SprintDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

const light = { globals: { theme: "light" } } as const;

/** One sprint, one iteration both teams share; "Create" has the focus. */
export const One: Story = {};
export const OneLight: Story = { ...One, ...light };

/** Two sprints, each team its own iterations and parent; no common number. */
export const Several: Story = { args: { data: OWN } };
export const SeveralLight: Story = { ...Several, ...light };

/** No name to suggest: the field explains itself and has the focus. */
export const NoName: Story = { args: { data: NO_NAME } };
export const NoNameLight: Story = { ...NoName, ...light };

/** An iteration that exists is only added to the teams. */
export const Exists: Story = { args: { data: EXISTS } };
export const ExistsLight: Story = { ...Exists, ...light };

/** Warnings never block. */
export const Warnings: Story = { args: { data: WARNINGS } };
export const WarningsLight: Story = { ...Warnings, ...light };

/** Leaves the empty name, so it shows its error. */
const leaveEmptyName = async (): Promise<void> => {
  await new Promise((r) => setTimeout(r, 200));
  const field = document.querySelector<HTMLInputElement>("[role=dialog] input[data-empty]");
  field?.focus();
  field?.blur();
};

/** Each block at its field; "Create" is off and the footer counts them. */
export const Blocks: Story = { args: { data: BLOCKS }, play: leaveEmptyName };
export const BlocksLight: Story = { ...Blocks, ...light };

/** Opened by a drop: the needed sprints cannot be left out. */
export const OpenedByDrop: Story = { args: { data: FOR_MOVE, moving: "Export orders: CSV" } };
export const OpenedByDropLight: Story = { ...OpenedByDrop, ...light };

/** Many teams: the header and footer stay, the sprints scroll. */
export const ManyTeams: Story = { args: { data: MANY_TEAMS } };
export const ManyTeamsLight: Story = { ...ManyTeams, ...light };

/** The host refused: the dialog stays and says why. */
export const Refused: Story = { args: { error: "Wait for the current move to finish." } };
export const RefusedLight: Story = { ...Refused, ...light };
