import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import type { SkillRule } from "../../../core/planner/people/settings.ts";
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
      { ref: "Microsoft.VSTS.Scheduling.StoryPoints", name: "Story Points", role: true },
      { ref: "Custom.Size", name: "Size" },
    ],
    settingKey: "romeo-azdo.planner.capacity › example-project",
    value: {
      conversion: { kind: "velocity", sprints: 3 },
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
      skillRules: [],
    },
  },
};

const ratio = (unitsPerDay: number, focus: number, hoursPerDay: number) => ({
  mode: "pbiEstimates" as const,
  conversion: { kind: "ratio" as const, unitsPerDay, focus, hoursPerDay },
  skillRules: [],
});
const at300 = [width(300)];

/** The defaults: 8 h, 1 unit, 100 % (7.5 units). */
export const EstimatesRatio: Story = {
  decorators: at300,
  args: { value: ratio(1, 1, 8) },
};

export const EstimatesRatioTyped: Story = {
  decorators: at300,
  args: { value: ratio(1, 0.7, 8) },
};

export const EstimatesRatioDecimals: Story = {
  decorators: at300,
  args: { value: ratio(2, 0.725, 7.5) },
};

export const EstimatesRatioNoHours: Story = {
  decorators: at300,
  args: { value: ratio(1, 0.7, 0) },
};

export const EstimatesRatioNoUnits: Story = {
  decorators: at300,
  args: { value: ratio(0, 0.7, 8) },
};

export const EstimatesRatioShareOver100: Story = {
  decorators: at300,
  args: { value: ratio(1, 1.2, 8) },
};

export const TaskHoursDays: Story = {
  decorators: at300,
  args: {
    value: {
      mode: "taskHours",
      timeUnit: "days",
      conversion: { kind: "velocity", sprints: 3 },
      skillRules: [],
    },
  },
};

export const TaskHoursTypedTarget: Story = {
  decorators: at300,
  args: {
    value: {
      mode: "taskHours",
      dailyTarget: 7,
      conversion: { kind: "velocity", sprints: 3 },
      skillRules: [],
    },
  },
};

/** Days, typed names, Fixed ratio: no "hours in a working day". */
export const EstimatesDaysTypedNames: Story = {
  decorators: at300,
  args: {
    value: {
      mode: "pbiEstimates",
      timeUnit: "days",
      estimateUnit: { plural: "story points", short: "SP" },
      conversion: { kind: "ratio", unitsPerDay: 1, focus: 0.7, hoursPerDay: 8 },
      skillRules: [],
    },
  },
};

/** An estimate field that is not points: default names are "units". */
export const EstimatesDefaultNamesUnits: Story = {
  decorators: at300,
  args: {
    value: {
      mode: "pbiEstimates",
      estimateField: "Custom.Size",
      conversion: { kind: "velocity", sprints: 3 },
      skillRules: [],
    },
  },
};

/** A daily target of 0: the field is marked and Save is off. */
export const TaskHoursInvalidTarget: Story = {
  decorators: at300,
  args: {
    value: {
      mode: "taskHours",
      dailyTarget: 0,
      conversion: { kind: "velocity", sprints: 3 },
      skillRules: [],
    },
  },
};

/** Days with Velocity share. */
export const EstimatesDaysVelocity: Story = {
  decorators: at300,
  args: {
    velocitySummary: "Team A: 14 pts a sprint (Sprints 39–41).",
    value: {
      mode: "pbiEstimates",
      timeUnit: "days",
      conversion: { kind: "velocity", sprints: 3 },
      skillRules: [],
    },
  },
};

/** No Effort role in the process: the list asks for a field. */
export const EstimatesNoRoleField: Story = {
  decorators: at300,
  args: {
    estimateFields: [
      { ref: "Custom.Size", name: "Size" },
      { ref: "Custom.Weight", name: "Weight" },
    ],
    value: {
      mode: "pbiEstimates",
      conversion: { kind: "velocity", sprints: 3 },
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
      skillRules: [],
    },
  },
};

const rules = [
  { source: "tag", value: "skill:frontend", activity: "Development" },
  { source: "tag", value: "skill:design", activity: "Design" },
  { source: "title", value: "^\\[QA\\]", activity: "Testing" },
  { source: "area", value: "example-project\\Documentation", activity: "Documentation" },
  { source: "field", field: "Custom.ValueArea", value: "Architectural", activity: "Development" },
] satisfies SkillRule[];

const skillArgs = {
  activities: ["Development", "Design", "Testing", "Documentation"],
  skillValues: () => undefined,
};
const estimates = (skillRules: readonly SkillRule[]) => ({
  mode: "pbiEstimates" as const,
  conversion: { kind: "velocity" as const, sprints: 3 },
  skillRules: [...skillRules],
});
const openFirstPicker = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  canvasElement.querySelector<HTMLButtonElement>("button[aria-expanded]")?.click();
};

export const SkillRulesEmpty: Story = {
  args: { ...skillArgs, value: estimates([]), unmatched: 12 },
};

export const SkillRulesList: Story = {
  args: { ...skillArgs, value: estimates(rules), unmatched: 4 },
};

export const SkillRulesAllMatched: Story = {
  args: { ...skillArgs, value: estimates(rules.slice(0, 2)), unmatched: 0 },
};

export const SkillValuesLoading: Story = {
  args: {
    ...skillArgs,
    value: estimates(rules.slice(0, 1)),
    skillValues: () => ({ status: "loading" }),
  },
  play: openFirstPicker,
};

export const SkillValuesReadFailed: Story = {
  args: {
    ...skillArgs,
    value: estimates(rules.slice(0, 1)),
    skillValues: () => ({ status: "error", error: "TF400813: not authorized." }),
  },
  play: openFirstPicker,
};

export const SkillValuesPicking: Story = {
  args: {
    ...skillArgs,
    value: estimates([{ source: "tag", value: "skill:frontend", activity: "Development" }]),
    skillValues: () => ({
      status: "ready",
      values: ["skill:frontend", "skill:design", "skill:api", "skill:infra", "mobile"],
    }),
  },
  play: openFirstPicker,
};

export const SkillSourceMissing: Story = {
  args: {
    ...skillArgs,
    value: estimates([
      { source: "tag", value: "skill:frontend", activity: "Development" },
      { source: "field", field: "Custom.Component", value: "Web", activity: "Development" },
    ]),
    unmatched: 4,
    skillValues: (source, field) =>
      source === "field" && !field ? { status: "ready", values: ["Custom.ValueArea"] } : undefined,
  },
};

export const SkillRuleInvalidPattern: Story = {
  args: {
    ...skillArgs,
    value: estimates([
      { source: "title", value: "^[QA", activity: "Testing" },
      { source: "tag", value: "", activity: "Design" },
    ]),
    unmatched: 7,
  },
};

export const SkillActivityNoLongerAllowed: Story = {
  args: {
    ...skillArgs,
    value: estimates([{ source: "tag", value: "skill:ops", activity: "Deployment" }]),
    unmatched: 2,
  },
};
