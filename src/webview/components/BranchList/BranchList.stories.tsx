import type { Meta, StoryObj } from "@storybook/react-vite";
import { componentDocs, width } from "../storyFrames.tsx";
import readme from "./README.md?raw";
import { BranchList, BranchSection } from "./BranchList.tsx";

const meta = {
  title: "Rows/BranchList",
  component: BranchList,
  decorators: [width(520)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, width: 520 },
  },
} satisfies Meta<typeof BranchList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CheckedOut: Story = {
  args: {
    branches: [
      {
        name: "feature/24-saved-card",
        repository: "example-web",
        checkedOut: true,
        ahead: 0,
        behind: 0,
      },
    ],
  },
};
export const AheadBehind: Story = {
  args: {
    branches: [
      {
        name: "feature/24-saved-card",
        repository: "example-web",
        checkedOut: true,
        ahead: 3,
        behind: 0,
      },
      { name: "feature/24-card-list-api", repository: "example-api", ahead: 1, behind: 2 },
    ],
  },
};
export const NameOnly: Story = {
  args: { branches: [{ name: "feature/40-refunds", repository: "example-web" }] },
};
export const LongName: Story = {
  decorators: [width(300)],
  args: {
    branches: [
      {
        name: "feature/24-a-very-long-branch-name-that-does-not-fit-in-the-row",
        repository: "example-web",
        ahead: 2,
        behind: 1,
      },
    ],
  },
};

const two = [
  {
    name: "feature/24-saved-card",
    repository: "example-web",
    checkedOut: true,
    ahead: 3,
    behind: 0,
  },
  { name: "feature/24-card-list-api", repository: "example-api", ahead: 1, behind: 2 },
];
export const NoBranchYet: StoryObj<typeof BranchSection> = {
  render: () => <BranchSection branches={[]} canNewBranch />,
};
export const SeveralBranches: StoryObj<typeof BranchSection> = {
  render: () => <BranchSection branches={two} canNewBranch />,
};
export const CreatingBranch: StoryObj<typeof BranchSection> = {
  render: () => <BranchSection branches={two} canNewBranch creating />,
};
export const Unlisted: StoryObj<typeof BranchSection> = {
  render: () => <BranchSection branches={two} canNewBranch={false} />,
};
