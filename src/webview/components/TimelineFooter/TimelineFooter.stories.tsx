import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { T } from "../../../../design/data.ts";
import type { Footer } from "../../../core/timeline/types.ts";
import { EditingLine } from "../EditingLine/EditingLine.tsx";
import { TimelineFooter } from "./TimelineFooter.tsx";

const ref = (id: number): Footer["asleep"][number]["ref"] => ({
  kind: "item",
  id,
  type: T.UserStory,
  state: { name: "Active", category: "InProgress", color: "#007acc" },
});

const meta = {
  title: "Rows/TimelineFooter",
  component: TimelineFooter,
  parameters: { docs: { description: { component: componentDocs(readme) } } },
} satisfies Meta<typeof TimelineFooter>;
export default meta;
type Story = StoryObj<typeof meta>;

const two = [
  { id: "i119", title: "Rework the export dialog", days: 6, ref: ref(119) },
  { id: "i121", title: "Retry failed uploads", days: 4, ref: ref(121) },
];

export const Loading: Story = {
  args: { footer: { loading: "Loading the state history of 3 work items", asleep: [] } },
};
export const Asleep: Story = { args: { footer: { loading: "", asleep: two } } };
export const NothingAsleep: Story = {
  args: { footer: { loading: "", asleep: [] }, asleepAfterDays: 5 },
};
export const CheckOff: Story = {
  args: { footer: { loading: "", asleep: [] }, asleepAfterDays: 0 },
};
export const LoadingAndAsleep: Story = {
  args: { footer: { loading: "Loading pull requests", asleep: two } },
};
/** Before the first model: the strip is drawn, empty. */
export const NoModel: Story = { args: {} };
/** Many items: the list wraps, no "+N". */
export const ManyAsleep: Story = {
  args: {
    footer: {
      loading: "Loading the state history of 3 work items",
      asleep: Array.from({ length: 24 }, (_, i) => ({
        id: `i${100 + i}`,
        title: `Item ${100 + i}`,
        days: 3 + (i % 5),
        ref: ref(100 + i),
      })),
    },
  },
};

// Whole team (015 US2): the team data's line is in the footer and nowhere else.
export const TeamLoading: Story = {
  args: {
    footer: {
      loading: "",
      asleep: [],
      team: {
        state: "loading",
        loading: "Loading the team's work: the work items of 3 people",
        nobody: false,
      },
    },
  },
};
export const TeamFailed: Story = {
  args: {
    footer: {
      loading: "",
      asleep: two.map((a) => ({ ...a, owner: "You" })),
      team: { state: "failed", error: "Azure DevOps did not answer.", nobody: false },
    },
  },
};
export const TeamFailedLongError: Story = {
  args: {
    footer: {
      loading: "",
      asleep: [],
      team: {
        state: "failed",
        error: "Azure DevOps did not answer: ".repeat(12),
        nobody: false,
      },
    },
  },
};
/** Nobody is chosen: the hint, the only thing said. */
export const TeamNobodyChosen: Story = {
  args: { footer: { loading: "", asleep: [], team: { state: "idle", nobody: true } } },
};
/** Asleep items name their owners: "(you)", then the first name. */
export const TeamAsleepOwners: Story = {
  args: {
    footer: {
      loading: "",
      asleep: [
        { ...two[0]!, owner: "You" },
        { ...two[1]!, owner: "Tom Reyes" },
      ],
      team: { state: "ready", nobody: false },
    },
  },
};
export const TeamLoadingAndAsleep: Story = {
  args: {
    footer: {
      loading: "Loading the state history of 3 work items",
      asleep: two.map((a) => ({ ...a, owner: "You" })),
      team: {
        state: "loading",
        loading: "Loading the team's work: the work items of 3 people",
        nobody: false,
      },
    },
  },
};

// Edit mode (059 FR-004): the strip is tinted and the line takes the place of the text; a load or write takes its place.
export const Editing: Story = {
  args: {
    footer: { loading: "Release 3 · 6 items", asleep: [] },
    busy: false,
    line: <EditingLine minutes={4} />,
    editing: true,
  },
};
export const EditingWhileWriting: Story = {
  args: {
    footer: { loading: "Writing · 2 of 5…", asleep: [] },
    line: <EditingLine minutes={5} />,
    editing: true,
  },
};

const light = { globals: { theme: "light" } };
export const EditingLight: Story = { ...Editing, ...light };
export const EditingWhileWritingLight: Story = { ...EditingWhileWriting, ...light };
