import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import readme from "./README.md?raw";
import type { Suggestion } from "../../../core/planner/suggestions/types.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import { SuggestionCard } from "./SuggestionCard.tsx";

const late: Suggestion = {
  key: "dependency|1|2",
  signature: "s1",
  kind: "dependency",
  n: 1,
  targetIds: [60301],
  title: "#60301 waits for #60402",
  why: "#60301 is in Sprint 7, before #60402, its predecessor, which is in Sprint 8.",
  options: [
    {
      text: "Move #60402 to Sprint 7",
      edit: { type: "move", id: 60402, sprint: "example\\Sprint 7" },
      impact: ["Late 6 → 5"],
    },
    {
      text: "Move #60301 to Sprint 9",
      edit: { type: "move", id: 60301, sprint: "example\\Sprint 9" },
      impact: ["Late 6 → 5"],
    },
  ],
};
const over: Suggestion = {
  ...late,
  key: "capacity|u2",
  kind: "capacity",
  n: 2,
  title: "User 2 is over capacity in Sprint 7",
  why: "12 days of work against 9 days available.",
  options: [
    {
      text: "Give #60410 to User 3",
      edit: { type: "assign", id: 60410, person: "u3" },
      impact: ["Over 2 → 1"],
    },
  ],
};
const noOption: Suggestion = {
  ...over,
  why: "12 days of work against 9 days available. Everything left is started or has no estimate.",
  options: [],
};
const split: Suggestion = {
  ...late,
  key: "fit|9",
  kind: "fit",
  n: 3,
  title: "One-page checkout does not finish in time",
  why: "#60301 and #60302 are in sprints that finish after the date.",
  options: [],
  secondary: { type: "split", featureId: 60100 },
};
const release: Suggestion = {
  ...split,
  key: "parent|9",
  kind: "parent",
  title: "One-page checkout is in this release, its Epic is not",
  why: "The Epic is planned in Release 9.",
  secondary: { type: "moveRelease", featureId: 60100, target: "example\\Release 9" },
};
const lines = [
  { label: "#60402", text: "Iteration: Sprint 8 → Sprint 7", tone: "plain" as const },
  { label: "#60100", text: "Target date moves 3 days earlier", tone: "warn" as const },
];

const meta = {
  title: "Planner/SuggestionCard",
  component: SuggestionCard,
  decorators: [width(320)],
  args: {
    suggestion: late,
    selected: true,
    lines,
    onSelect: fn(),
    onOption: fn(),
    onApply: fn(),
    onSecondary: fn(),
    onDismiss: fn(),
  },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof SuggestionCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Folded: Story = {
  args: { selected: false },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("radio")).toBeNull();
    await userEvent.click(canvas.getByRole("button", { expanded: false }));
    await expect(args.onSelect).toHaveBeenCalled();
  },
};
export const Selected: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole("radio")[1]!);
    await expect(args.onOption).toHaveBeenCalledWith(1);
    await userEvent.click(canvas.getByRole("button", { name: "Apply" }));
    await expect(args.onApply).toHaveBeenCalled();
  },
};
export const ReadingWrites: Story = {
  args: { lines: undefined as never },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Reading…")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Apply" })).toBeDisabled();
  },
};
export const Refused: Story = {
  args: { refusal: "#60402 changed in Azure DevOps: refresh the plan." },
};
export const NoOption: Story = {
  args: { suggestion: noOption },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: "Apply" })).toBeNull();
    await expect(canvas.getByRole("button", { name: /Dismiss/ })).toBeVisible();
  },
};
export const SecondaryButton: Story = { args: { suggestion: split } };
/** Release fit with nothing not started to split off: why, and only Dismiss. */
export const NothingToSplit: Story = {
  args: {
    suggestion: {
      key: "fit|10",
      signature: "s1",
      kind: "fit",
      n: 4,
      targetIds: [60200],
      title: "#60200 Saved cards has work that ends after Jan 9",
      why: "Finishing after Jan 9, the day work must end by: #60401 in Sprint 8. Nothing is left to split off: all of it is started or finished.",
      options: [],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: /Split/ })).toBeNull();
    await expect(canvas.getByRole("button", { name: /Dismiss/ })).toBeVisible();
  },
};
export const SecondaryMove: Story = { args: { suggestion: release } };
export const SecondaryLocked: Story = { args: { suggestion: split, locked: true } };
export const Locked: Story = {
  args: { locked: true },
  play: async ({ canvasElement }) => {
    const apply = within(canvasElement).getByRole("button", { name: "Edit plan to apply" });
    await expect(apply).toBeDisabled();
  },
};
export const Applying: Story = { args: { applying: true } };
export const Applied: Story = {
  args: { appliedAt: new Date(2027, 0, 2, 10, 52).getTime() },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Applied at 10:52 · Undo in Changes")).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};
export const PlanChanged: Story = { args: { changed: true } };
export const DismissMenu: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: /Dismiss/ });
    await userEvent.click(trigger);
    await userEvent.click(await body.findByRole("menuitem", { name: /Wrong/ }));
    await expect(args.onDismiss).toHaveBeenCalledWith("wrong");
    await userEvent.click(trigger);
    await expect(await body.findByRole("menuitem", { name: /Not now/ })).toBeVisible();
  },
};
export const ChangeOfPerson: Story = {
  args: {
    suggestion: over,
    lines: [{ label: "#60410", text: "Assigned to: User 2 → User 3", tone: "plain" }],
    loads: [
      {
        name: "User 2",
        before: { planned: 12, capacity: 9 },
        after: { planned: 9, capacity: 9 },
      },
      {
        name: "User 3",
        before: { planned: 4, capacity: 10 },
        after: { planned: 7, capacity: 10 },
      },
    ],
  },
};
