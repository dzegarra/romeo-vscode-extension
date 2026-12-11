import type { Meta, StoryObj } from "@storybook/react-vite";
import { parseDay } from "../../../core/planner/dates.ts";
import { componentDocs } from "../storyFrames.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { PeopleBoard, type PeopleBoardLabels, type PeopleGroupModel } from "./PeopleBoard.tsx";
import type { SprintPeopleProps } from "./SprintPeople.tsx";
import frame from "./SprintPeopleStories.module.css";
import readme from "./README.md?raw";

const labels: PeopleBoardLabels = {
  more: (count) => `+${String(count)} more`,
  moreTip: "",
  showMore: "▾ Show more",
  showLess: "▴ Show less",
  foldAll: "Fold all",
  loading: "Loading the people",
};
const START = parseDay("2026-12-07") ?? 0;
const ANA = { key: "ana", name: "Ana Ruiz", hours: "6 h/day" };
const BEN = { key: "ben", name: "Ben Okoye", hours: "8 h/day" };
const CARLA = { key: "carla", name: "Carla Mena", hours: "4 h/day" };
const DEV = { key: "dev", name: "Dev Patel" };
const ELI = { key: "eli", name: "Eli Cohen" };

/** A team's header with its sprints: the second one draws `second`, the first a plain count. */
function Header({ second }: { second: SprintPeopleProps }) {
  const group: PeopleGroupModel = {
    key: "team|Team A",
    section: true,
    name: "Team A",
    lead: <TeamBadge name="Team A" size="sm" />,
    starts: [
      {
        key: "1",
        x: 0,
        label: "Sprint 5",
        people: {
          model: { team: "Team A", sprint: "Sprint 5", taking: [ANA, BEN], notTaking: [] },
        },
      },
      { key: "2", x: 200, label: "Sprint 6", people: second },
    ],
    lanes: [],
  };
  return (
    <div className={frame.frame}>
      <PeopleBoard
        columns={[]}
        groups={[group]}
        labels={labels}
        axisRows={[]}
        dates={{ start: START, end: START + 27 }}
        onToggleRow={() => {}}
        onFoldAll={() => {}}
        onOpen={() => {}}
      />
    </div>
  );
}

const meta = {
  title: "Layout/PeopleBoard/SprintPeople",
  component: Header,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
} satisfies Meta<typeof Header>;
export default meta;
type Story = StoryObj<typeof meta>;

const model = (over: Partial<SprintPeopleProps["model"]> = {}): SprintPeopleProps["model"] => ({
  team: "Team A",
  sprint: "Sprint 6",
  taking: [ANA, BEN, CARLA],
  notTaking: [DEV, ELI],
  ...over,
});

/** Nobody takes part: the count is 0. */
export const NoOne: Story = {
  args: { second: { model: model({ taking: [], notTaking: [DEV, ELI] }) } },
};
/** Some people: the count only, no faces. */
export const SomePeople: Story = { args: { second: { model: model() } } };
/** A member has work in the sprint and takes no part: the amber mark on the count. */
export const OutsideWorkMark: Story = {
  args: { second: { model: model({ outside: 1 }) } },
};
/** The popup: people taking part with hours per day, then "Not taking part" with Add. */
export const PopupOpen: Story = {
  args: { second: { model: model({ outside: 1 }), open: true } },
};
/** Add pressed on Dev Patel: this sprint only, or from this sprint on. */
export const Adding: Story = {
  args: { second: { model: model({ outside: 1 }), open: true, adding: "dev" } },
};
