import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { branchAreaKey } from "../../../core/branches/branchArea.ts";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { BranchAreas } from "./BranchAreas.tsx";
import { BranchStatus, type BranchStatusProps } from "./BranchStatus.tsx";
import {
  FIXED_NOW,
  NOW,
  THRESHOLDS,
  broken,
  brokenByMe,
  calm,
  fixed,
  noRuns,
  running,
  stacked,
  stackedEmpty,
  twoRepositories,
} from "./fixtures.ts";

const meta = {
  title: "Components/BranchStatus",
  component: BranchStatus,
  args: {
    status: calm,
    thresholds: THRESHOLDS,
    open: false,
    onToggle: () => undefined,
    onOpen: () => undefined,
    now: NOW,
  },
  decorators: [width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 16, width: 300 },
  },
} satisfies Meta<typeof BranchStatus>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The area folds and unfolds as the sidebar does: one click. */
function Toggling(args: BranchStatusProps) {
  const [open, setOpen] = useState(args.open);
  return (
    <BranchStatus
      {...args}
      open={open}
      onToggle={() => {
        setOpen((value) => !value);
      }}
    />
  );
}

export const Calm: Story = { render: (args) => <Toggling {...args} /> };
/** Read, but no run (or the branch does not exist): only the head, calm and muted. */
export const NoRunsYet: Story = { args: { status: noRuns } };
export const Running: Story = {
  args: { status: running },
  render: (args) => <Toggling {...args} />,
};
export const Broken: Story = { args: { status: broken }, render: (args) => <Toggling {...args} /> };
/** The merge that broke the branch is the user's: amber badge, no avatar, a faster glow. */
export const BrokenByMe: Story = {
  args: { status: brokenByMe },
  render: (args) => <Toggling {...args} />,
};
export const Fixed: Story = {
  args: { status: fixed, now: FIXED_NOW },
  render: (args) => <Toggling {...args} />,
};
/** Every run: the one going and the one waiting as cards, then the last runs by day. */
export const Unfolded: Story = {
  args: { status: running, open: true },
  render: (args) => <Toggling {...args} />,
};
export const UnfoldedBroken: Story = {
  args: { status: broken, open: true },
  render: (args) => <Toggling {...args} />,
};

function Areas({ areas, open = [] }: { areas: typeof stacked; open?: number[] }) {
  const [openKeys, setOpenKeys] = useState(
    () => new Set(open.map((index) => branchAreaKey(areas[index]!))),
  );
  return (
    <BranchAreas
      areas={areas}
      openKeys={openKeys}
      now={NOW}
      onOpen={() => undefined}
      onToggle={(key) => {
        setOpenKeys((keys) => {
          const next = new Set(keys);
          if (!next.delete(key)) next.add(key);
          return next;
        });
      }}
    />
  );
}

/** Two branches of one repository: stacked, no repository name. */
export const TwoAreasStacked: Story = { render: () => <Areas areas={stacked} /> };
/** A branch with runs above a branch with none. */
export const AreaWithoutRuns: Story = { render: () => <Areas areas={stackedEmpty} /> };
/** Two repositories: the name of each above its areas. */
export const TwoRepositories: Story = { render: () => <Areas areas={twoRepositories} /> };

/** A 300 x 600 sidebar: the areas are at most half of it (300 px); the Last runs scroll, and the block itself only when what is above the rows does not fit. */
const TALL = {
  options: {
    tall: { name: "300 x 600", styles: { width: "300px", height: "600px" }, type: "mobile" },
  },
} as const;
const tall = { viewport: TALL } as const;
export const TwoAreasUnfolded: Story = {
  parameters: tall,
  globals: { viewport: { value: "tall", isRotated: false } },
  render: () => <Areas areas={stacked} open={[0, 1]} />,
};
export const TwoRepositoriesUnfolded: Story = {
  parameters: tall,
  globals: { viewport: { value: "tall", isRotated: false } },
  render: () => <Areas areas={twoRepositories} open={[0, 1]} />,
};
