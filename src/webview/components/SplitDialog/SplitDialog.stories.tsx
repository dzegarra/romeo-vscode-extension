import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { TARGET, typeOf } from "../ReleaseMoveDialog/releaseFixtures.stories.ts";
import {
  BOTH_PARTS,
  EPIC_PART,
  SPLIT,
  SPLIT_BEFORE,
  SPLIT_CHANGED,
  SPLIT_NOTHING,
  SPLIT_RED,
  SPLIT_UNREADABLE,
} from "./splitFixtures.stories.ts";
import { SplitDialog } from "./SplitDialog.tsx";

const meta = {
  title: "Planner/SplitDialog",
  component: SplitDialog,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  args: {
    data: SPLIT,
    typeOf,
    onTarget: () => {},
    onConfirm: () => {},
    onRetry: () => {},
    onCancel: () => {},
  },
} satisfies Meta<typeof SplitDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

const light = { globals: { theme: "light" } };
const picked = { defaultTarget: TARGET, parts: { target: TARGET, candidates: EPIC_PART } };
const ticked = { ...picked, defaultTicked: [1072, 1073] };

export const NoTarget: Story = {};
export const Loading: Story = { args: { defaultTarget: TARGET } };
/** Started and finished items are listed, off, with the reason. */
export const NothingTicked: Story = { args: picked };
export const NothingTickedLight: Story = { ...NothingTicked, ...light };
/** The Epic has a part, the Feature gets a copy. */
export const Ticked: Story = { args: ticked };
export const TickedLight: Story = { ...Ticked, ...light };
/** Split before: the first copy is suggested, nothing is created. */
export const PartExists: Story = {
  args: {
    data: SPLIT_BEFORE,
    defaultTarget: TARGET,
    parts: { target: TARGET, candidates: BOTH_PARTS },
    defaultTicked: [1072],
  },
};
export const TwoCopies: Story = {
  args: { ...ticked, parts: { target: TARGET, candidates: [] } },
};
export const TwoCopiesLight: Story = { ...TwoCopies, ...light };
/** Red lines warn and do not block. */
export const RedLines: Story = { args: { ...ticked, data: SPLIT_RED } };
export const RedLinesLight: Story = { ...RedLines, ...light };
export const Checking: Story = { args: { ...ticked, checking: true } };
export const Changed: Story = { args: { ...ticked, data: SPLIT_CHANGED } };
export const NothingToSplit: Story = { args: { data: SPLIT_NOTHING } };
export const ReadError: Story = { args: { data: SPLIT_UNREADABLE } };
export const TargetReadError: Story = {
  args: {
    defaultTarget: TARGET,
    parts: { target: TARGET, error: "Azure DevOps did not answer." },
  },
};
