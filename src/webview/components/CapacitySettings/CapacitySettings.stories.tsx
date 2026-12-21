import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { useRef } from "react";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "../Button/Button.tsx";
import type { ActivityRule } from "../../../core/planner/people/settings.ts";
import { CapacitySettings, type CapacitySettingsProps } from "./CapacitySettings.tsx";

/** The popover open under its trigger, in a frame that holds it (`--panel-max` bounds its height). */
function Open(args: CapacitySettingsProps & { frameHeight?: number }) {
  const { frameHeight, ...props } = args;
  const trigger = useRef<HTMLButtonElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={frame}
      style={{
        position: "relative",
        width: 620,
        minHeight: 760,
        ...(frameHeight ? { ["--panel-max" as string]: `${String(frameHeight)}px` } : {}),
      }}
    >
      <Button ref={trigger} variant="icon" compact icon="sliders" label="View options" expanded />
      <CapacitySettings {...props} anchor={trigger} container={frame} />
    </div>
  );
}

const meta = {
  title: "Planner/CapacitySettings",
  component: CapacitySettings,
  render: (args) => <Open {...args} />,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  args: {
    anchor: { current: null },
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
      activityRules: [],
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
      activityRules: [],
    },
  },
};

export const EstimatesVelocity: Story = {
  args: {
    velocitySummary: "Team A: 14 a sprint (Sprints 39–41). Team B: 21 (Iterations 10–12).",
    value: {
      mode: "pbiEstimates",
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    },
  },
};

const ratio = (unitsPerDay: number, focus: number, hoursPerDay: number) => ({
  mode: "pbiEstimates" as const,
  conversion: { kind: "ratio" as const, unitsPerDay, focus, hoursPerDay },
  activityRules: [],
});

/** The defaults: 8 h, 1 unit, 100 % (7.5 units). */
export const EstimatesRatio: Story = {
  args: { value: ratio(1, 1, 8) },
};

export const EstimatesRatioTyped: Story = {
  args: { value: ratio(1, 0.7, 8) },
};

export const EstimatesRatioDecimals: Story = {
  args: { value: ratio(2, 0.725, 7.5) },
};

export const EstimatesRatioNoHours: Story = {
  args: { value: ratio(1, 0.7, 0) },
};

export const EstimatesRatioNoUnits: Story = {
  args: { value: ratio(0, 0.7, 8) },
};

export const EstimatesRatioShareOver100: Story = {
  args: { value: ratio(1, 1.2, 8) },
};

export const TaskHoursDays: Story = {
  args: {
    value: {
      mode: "taskHours",
      timeUnit: "days",
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    },
  },
};

export const TaskHoursTypedTarget: Story = {
  args: {
    value: {
      mode: "taskHours",
      dailyTarget: 7,
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    },
  },
};

/** Days, typed names, Fixed ratio: no "hours in a working day". */
export const EstimatesDaysTypedNames: Story = {
  args: {
    value: {
      mode: "pbiEstimates",
      timeUnit: "days",
      estimateUnit: { plural: "story points", short: "SP" },
      conversion: { kind: "ratio", unitsPerDay: 1, focus: 0.7, hoursPerDay: 8 },
      activityRules: [],
    },
  },
};

/** An estimate field that is not points: default names are "units". */
export const EstimatesDefaultNamesUnits: Story = {
  args: {
    value: {
      mode: "pbiEstimates",
      estimateField: "Custom.Size",
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    },
  },
};

/** A daily target of 0: the field is marked and Save is off. */
export const TaskHoursInvalidTarget: Story = {
  args: {
    value: {
      mode: "taskHours",
      dailyTarget: 0,
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    },
  },
};

/** Days with Velocity share. */
export const EstimatesDaysVelocity: Story = {
  args: {
    velocitySummary: "Team A: 14 pts a sprint (Sprints 39–41).",
    value: {
      mode: "pbiEstimates",
      timeUnit: "days",
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    },
  },
};

/** No Effort role in the process: the list asks for a field. */
export const EstimatesNoRoleField: Story = {
  args: {
    estimateFields: [
      { ref: "Custom.Size", name: "Size" },
      { ref: "Custom.Weight", name: "Weight" },
    ],
    value: {
      mode: "pbiEstimates",
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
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
      activityRules: [],
    },
  },
};

const rules = [
  { source: "tag", value: "activity:frontend", activity: "Development" },
  { source: "tag", value: "activity:design", activity: "Design" },
  { source: "title", value: "^\\[QA\\]", activity: "Testing" },
  { source: "area", value: "example-project\\Documentation", activity: "Documentation" },
  { source: "field", field: "Custom.ValueArea", value: "Architectural", activity: "Development" },
] satisfies ActivityRule[];

const activityArgs = {
  activities: ["Development", "Design", "Testing", "Documentation"],
  ruleValues: () => undefined,
};
const estimates = (activityRules: readonly ActivityRule[]) => ({
  mode: "pbiEstimates" as const,
  conversion: { kind: "velocity" as const, sprints: 3 },
  activityRules: [...activityRules],
});
const openFirstPicker = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  [...canvasElement.querySelectorAll<HTMLButtonElement>("button")]
    .find((b) => b.textContent === "Pick…")
    ?.click();
};

export const ActivityRulesEmpty: Story = {
  args: { ...activityArgs, value: estimates([]), unmatched: 12 },
};

export const ActivityRulesList: Story = {
  args: { ...activityArgs, value: estimates(rules), unmatched: 4 },
};

/** A Field rule takes two lines: the field, then its value and activity. Just added, and filled. */
export const ActivityRulesField: Story = {
  args: {
    ...activityArgs,
    value: estimates([
      { source: "field", value: "", activity: "Documentation" },
      {
        source: "field",
        field: "Microsoft.VSTS.Common.ValueArea",
        value: "Architectural",
        activity: "Development",
      },
      { source: "tag", value: "activity:design", activity: "Design" },
    ]),
    unmatched: 4,
  },
};

export const ActivityRulesAllMatched: Story = {
  args: { ...activityArgs, value: estimates(rules.slice(0, 2)), unmatched: 0 },
};

export const RuleValuesLoading: Story = {
  args: {
    ...activityArgs,
    value: estimates(rules.slice(0, 1)),
    ruleValues: () => ({ status: "loading" }),
  },
  play: openFirstPicker,
};

export const RuleValuesReadFailed: Story = {
  args: {
    ...activityArgs,
    value: estimates(rules.slice(0, 1)),
    ruleValues: () => ({ status: "error", error: "TF400813: not authorized." }),
  },
  play: openFirstPicker,
};

export const RuleValuesPicking: Story = {
  args: {
    ...activityArgs,
    value: estimates([{ source: "tag", value: "activity:frontend", activity: "Development" }]),
    ruleValues: () => ({
      status: "ready",
      values: ["activity:frontend", "activity:design", "activity:api", "activity:infra", "mobile"],
    }),
  },
  play: openFirstPicker,
};

export const ActivitySourceMissing: Story = {
  args: {
    ...activityArgs,
    value: estimates([
      { source: "tag", value: "activity:frontend", activity: "Development" },
      { source: "field", field: "Custom.Component", value: "Web", activity: "Development" },
    ]),
    unmatched: 4,
    ruleValues: (source, field) =>
      source === "field" && !field ? { status: "ready", values: ["Custom.ValueArea"] } : undefined,
  },
};

export const ActivityRuleInvalidPattern: Story = {
  args: {
    ...activityArgs,
    value: estimates([
      { source: "title", value: "^[QA", activity: "Testing" },
      { source: "tag", value: "", activity: "Design" },
    ]),
    unmatched: 7,
  },
};

export const RuleActivityNoLongerAllowed: Story = {
  args: {
    ...activityArgs,
    value: estimates([{ source: "tag", value: "activity:ops", activity: "Deployment" }]),
    unmatched: 2,
  },
};

/** In a short frame (360 px) the header and the footer stay; only the form scrolls. */
export const LongContentShortFrame: Story = {
  render: (args) => <Open {...args} frameHeight={360} />,
  args: {
    value: {
      mode: "pbiEstimates",
      conversion: { kind: "ratio", unitsPerDay: 1, focus: 0.7, hoursPerDay: 8 },
      activityRules: [
        { source: "tag", value: "Frontend", activity: "Development" },
        { source: "tag", value: "Backend", activity: "Development" },
        { source: "tag", value: "Docs", activity: "Documentation" },
      ] as ActivityRule[],
    },
    activities: ["Development", "Documentation", "Testing"],
  },
};
