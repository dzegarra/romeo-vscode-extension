import type { Meta, StoryObj } from "@storybook/react-vite";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import type { PeriodEdit } from "../../../core/planner/people/sharedSplit.ts";
import { buildSharedModel } from "../../planner/sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_DATA,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
} from "../../planner/sharedFixtures.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SharedCapacity } from "./SharedCapacity.tsx";

const d = (iso: string): Day => parseDay(iso) as Day;
const build = (edits: Record<string, PeriodEdit[]> = {}) =>
  buildSharedModel({
    data: SHARED_DATA,
    today: SHARED_TODAY,
    releaseEnd: SHARED_RELEASE_END,
    releaseName: "R3",
    names: SHARED_NAMES,
    activities: SHARED_ACTIVITIES,
    edits,
  });

/** User 2's Team B row says it has no part in two sprints. */
const withPart = (model: ReturnType<typeof build>): ReturnType<typeof build> => ({
  ...model,
  people: model.people.map((p) =>
    p.id === "u2"
      ? {
          ...p,
          parts: [
            {
              teamId: "b",
              team: "Team B",
              notIn: "Team B: not in Iteration 14–15",
              taking: [{ sprintId: "13", name: "Iteration 13" }],
            },
          ],
        }
      : p,
  ),
});

const meta = {
  title: "Layout/SharedCapacity",
  component: SharedCapacity,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  // The Capacity planner's panel: 920 px, as the board.
  decorators: [
    (Story) => (
      <div style={{ width: 920, overflowX: "auto", paddingBottom: 340 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SharedCapacity>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Read hours, a proposal, holes (User 3, User 4), days off and a one-team warning (You). */
export const Overview: Story = { args: { model: build() } };

/** A person opened: one row per activity, then what each team sprint gets. */
export const PersonOpen: Story = { args: { model: build(), initialOpen: ["u2"] } };

/** A click on Sprint 45 in User 3's row: the editor names the sprint and asks hours per activity. */
export const SelectingASprint: Story = {
  args: {
    model: build(),
    initialSelection: { personId: "u3", from: d("2027-01-20"), to: d("2027-01-20") },
  },
};

/** A drag across two sprints. */
export const SelectingTwoSprints: Story = {
  args: {
    model: build(),
    initialSelection: { personId: "u2", from: d("2027-01-05"), to: d("2027-01-20") },
  },
};

/** After Save: User 2 has 4 h/day in Sprint 44 inside 8 h/day; a team sprint of another cadence gets the average. */
export const EditedPeriod: Story = {
  args: {
    model: build({
      u2: [
        {
          kind: "add",
          start: "2027-01-04",
          end: "2027-01-15",
          hours: { Development: 3, Analysis: 1 },
        },
      ],
    }),
    initialOpen: ["u2"],
  },
};

/** Half-time: User 2 works 4 h/day over Sprint 44 instead of 8 (hours typed). */
export const HalfTimePeriod: Story = {
  args: {
    model: build({
      u2: [{ kind: "add", start: "2027-01-04", end: "2027-01-15", hours: { Development: 4 } }],
    }),
    initialOpen: ["u2"],
  },
};

/** Row editor, add: User 2's Sprint 44 has no period of its own to change here. */
export const EditorAdd: Story = {
  args: {
    model: build(),
    initialSelection: { personId: "u2", from: d("2027-01-04"), to: d("2027-01-04") },
  },
};

/** Row editor, change: the selection starts where User 3's period starts; Remove period is offered. */
export const EditorChange: Story = {
  args: {
    model: build(),
    initialSelection: { personId: "u3", from: d("2027-01-20"), to: d("2027-01-20") },
  },
};

/** Row editor, remove: the edited period of User 2 is open; Remove gives its days back to the period before. */
export const EditorRemove: Story = {
  args: {
    model: build({
      u2: [{ kind: "add", start: "2027-01-04", end: "2027-01-15", hours: { Development: 4 } }],
    }),
    initialSelection: { personId: "u2", from: d("2027-01-04"), to: d("2027-01-04") },
  },
};

export const Reading: Story = { args: { state: "reading" } };
export const Empty: Story = { args: { state: "empty" } };
export const ReadError: Story = {
  args: {
    state: "error",
    error: "Team B · Iteration 14: 503. Nothing was changed.",
    onRetry: () => {},
  },
};

/** An opened person's team rows: "Team B: not in Iteration 14–15" and Leave… (45/FR-018). */
export const TeamRowsWithLeave: Story = {
  args: { model: withPart(build()), initialOpen: ["u2"] },
};
