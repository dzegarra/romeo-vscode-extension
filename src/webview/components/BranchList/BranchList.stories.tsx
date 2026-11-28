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
      {
        name: "feature/24-card-list-api",
        repository: "example-api",
        ahead: 1,
        behind: 2,
      },
    ],
  },
};
export const NameOnly: Story = {
  args: {
    branches: [{ name: "feature/40-refunds", repository: "example-web" }],
  },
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
  {
    name: "feature/24-card-list-api",
    repository: "example-api",
    ahead: 1,
    behind: 2,
  },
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

const pr = (over: object) => ({
  name: "feature/24-saved-card",
  repository: "example-web",
  repoId: "r1",
  ...over,
});
export const DraftPullRequest: Story = {
  args: {
    branches: [pr({ pullRequests: [{ id: 58, isDraft: true, status: "Draft" }] })],
  },
};
export const PublishedPullRequest: Story = {
  args: {
    branches: [
      pr({
        checkedOut: true,
        ahead: 3,
        behind: 0,
        pullRequests: [{ id: 57, isDraft: false, status: "Waiting for 1 approval" }],
      }),
    ],
  },
};
export const TwoPullRequests: Story = {
  args: {
    branches: [
      pr({
        name: "24-shared-model",
        pullRequests: [
          { id: 60, isDraft: false, status: "Ready to complete" },
          { id: 61, isDraft: true, status: "Draft" },
        ],
      }),
    ],
  },
};
export const NoPullRequest: Story = {
  args: {
    branches: [pr({ name: "24-second-try", canCreatePullRequest: true })],
  },
};
export const DeletedBranch: Story = {
  args: { branches: [pr({ name: "24-old-spike", deleted: true })] },
};
export const UnlistedBranches: Story = {
  args: {
    branches: [{ name: "feature/31-mobile-wallet" }, { name: "feature/31-wallet-api" }],
  },
};
export const CreatingPullRequest: Story = {
  args: { branches: [pr({ name: "24-second-try", creating: true })] },
};
