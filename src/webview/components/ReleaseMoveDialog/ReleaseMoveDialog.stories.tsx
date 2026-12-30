import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import {
  CANDIDATES,
  CHANGED,
  EPIC,
  FEATURE,
  NOTHING,
  RED,
  TARGET,
  typeOf,
  UNDATED,
  UNKNOWN_ORDER,
  UNREADABLE,
} from "./releaseFixtures.stories.ts";
import { ReleaseMoveDialog } from "./ReleaseMoveDialog.tsx";

const meta = {
  title: "Planner/ReleaseMoveDialog",
  component: ReleaseMoveDialog,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  args: {
    data: FEATURE,
    typeOf,
    onTarget: () => {},
    onConfirm: () => {},
    onRetry: () => {},
    onCancel: () => {},
  },
} satisfies Meta<typeof ReleaseMoveDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

const picked = { defaultTarget: TARGET, parts: { target: TARGET, candidates: CANDIDATES } };

export const NoTarget: Story = {};
/** The target is picked, its items are read. */
export const Loading: Story = { args: { defaultTarget: TARGET } };
export const Ready: Story = { args: picked };
/** An Epic; a Feature is split because of started work, and what stays under the Epic. */
export const Epic: Story = {
  args: { data: EPIC, defaultTarget: TARGET, parts: { target: TARGET, candidates: [] } },
};
/** Red lines warn and do not block. */
export const RedLines: Story = { args: { ...picked, data: RED } };
export const OrderUnknown: Story = {
  args: {
    data: UNKNOWN_ORDER,
    defaultTarget: UNDATED,
    parts: { target: UNDATED, candidates: [] },
  },
};
/** "Move" was pressed: the items are read again before anything is written. */
export const Checking: Story = { args: { ...picked, checking: true } };
/** Known on open: no target is asked, only Close. */
export const NothingToMove: Story = { args: { data: NOTHING } };
export const Changed: Story = { args: { ...picked, data: CHANGED } };
export const ReadError: Story = { args: { data: UNREADABLE } };
export const TargetReadError: Story = {
  args: {
    defaultTarget: TARGET,
    parts: { target: TARGET, error: "Azure DevOps did not answer." },
  },
};
