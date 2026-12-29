import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { BoardZoom } from "../BoardZoom/BoardZoom.tsx";
import { Button } from "../Button/Button.tsx";
import f from "./PlannerHeaderFrame.module.css";
import { PlannerHeader } from "./PlannerHeader.tsx";

const meta = {
  title: "Layout/PlannerHeader",
  component: PlannerHeader,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 0 },
  },
  decorators: [
    (Story) => (
      <div className={f.frame}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlannerHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

const releases = [
  { path: "Project\\Release 2", name: "Release 2" },
  { path: "Project\\Release 3", name: "Release 3" },
  { path: "Project\\Release 4", name: "Release 4" },
];
const legend = <Button variant="icon" compact icon="info" label="Legend" />;
const options = <Button variant="icon" compact icon="sliders" label="View options" />;

export const Locked: Story = {
  args: {
    release: "Release 3",
    releasePath: "Project\\Release 3",
    releases,
    lock: { locked: true },
    density: "compact",
    zoom: <BoardZoom percent={100} atMin={false} atMax={false} />,
    legend,
    options,
    upToDate: true,
    onCapacityPlanner: () => undefined,
  },
};

export const Editing: Story = {
  args: { ...Locked.args, lock: { locked: false, minutesLeft: 9 }, changes: 2 },
};

export const Loading: Story = { args: { ...Locked.args, loading: true, upToDate: false } };

export const UpToDate: Story = { args: { ...Locked.args, upToDate: true } };

export const ErrorState: Story = {
  args: {
    ...Locked.args,
    upToDate: false,
    error: "The planner teams' sprints could not be read. Check the connection and try again.",
  },
};

/** A date range as the release: no node is checked. */
export const DateRange: Story = {
  args: { ...Locked.args, release: "1 Mar – 30 Jun 2027", releasePath: undefined },
};

/** The page's header: the release button asks the host to choose, there is no menu. */
export const HostChooses: Story = {
  args: { ...Locked.args, releases: [], onChooseRelease: () => undefined },
};

/** The release menu open. */
export const MenuOpen: Story = {
  args: Locked.args,
  decorators: [
    (Story) => (
      <div style={{ minHeight: 220 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLButtonElement>("button[aria-haspopup=listbox]")?.click();
  },
};
