import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CapacitySettings } from "./CapacitySettings.tsx";

const meta = {
  title: "Planner/CapacitySettings",
  component: CapacitySettings,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  args: {
    project: "example-project",
    requirementType: "User Story",
    requirementPlural: "User Stories",
    taskHoursAvailable: true,
    estimateFields: [
      { ref: "Microsoft.VSTS.Scheduling.StoryPoints", name: "Story Points" },
      { ref: "Custom.Size", name: "Size" },
    ],
    settingKey: "romeo-azdo.planner.capacity › example-project",
    value: {
      conversion: { kind: "velocity", sprints: 3 },
      checkPersonActivities: false,
      skillRules: [],
    },
  },
} satisfies Meta<typeof CapacitySettings>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoMode: Story = {};

export const TaskHours: Story = {
  args: {
    value: {
      mode: "taskHours",
      conversion: { kind: "velocity", sprints: 3 },
      checkPersonActivities: false,
      skillRules: [],
    },
  },
};

export const EstimatesVelocity: Story = {
  args: {
    velocitySummary: "Team A: 14 a sprint (Sprints 39–41). Team B: 21 (Iterations 10–12).",
    value: {
      mode: "pbiEstimates",
      conversion: { kind: "velocity", sprints: 3 },
      checkPersonActivities: false,
      skillRules: [],
    },
  },
};

export const EstimatesRatio: Story = {
  args: {
    value: {
      mode: "pbiEstimates",
      conversion: { kind: "ratio", unitsPerDay: 1, focus: 0.8, hoursPerDay: 8 },
      checkPersonActivities: false,
      skillRules: [],
    },
  },
};

export const TaskHoursUnavailable: Story = { args: { taskHoursAvailable: false } };

export const Refused: Story = {
  args: {
    refusal: "The setting is locked by the workspace and could not be written.",
    value: {
      mode: "taskHours",
      conversion: { kind: "velocity", sprints: 3 },
      checkPersonActivities: true,
      skillRules: [],
    },
  },
};
