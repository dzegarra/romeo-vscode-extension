import type { Meta, StoryObj } from "@storybook/react-vite";
import type { Levels } from "../../plannerProtocol.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { PlannerOptions } from "./PlannerOptions.tsx";

const meta = {
  title: "Controls/PlannerOptions",
  component: PlannerOptions,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 600 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlannerOptions>;
export default meta;
type Story = StoryObj<typeof meta>;

const requirement = { id: "req", name: "Stories", rank: 3, types: ["User Story"] };
const initiatives = { id: "ini", name: "Initiatives", rank: 0, types: ["Initiative"] };
const epics = { id: "epic", name: "Epics", rank: 1, types: ["Epic"] };
const features = { id: "feat", name: "Features", rank: 2, types: ["Feature"] };

const agile: Levels = {
  requirement,
  card: features,
  group: epics,
  portfolio: [epics, features],
};
const inherited: Levels = {
  requirement,
  card: epics,
  group: initiatives,
  portfolio: [initiatives, epics, features],
};
const basic: Levels = {
  requirement: { ...requirement, name: "Issues" },
  card: epics,
  portfolio: [epics],
};

const on = {
  colourByEpic: true,
  hideTitlePrefixes: true,
  refreshOnReturn: true,
  genericLinks: true,
};

export const Agile: Story = {
  args: {
    levels: agile,
    value: { ...on, levels: { cardId: "feat", groupId: "epic" } },
    groupName: "Epic",
  },
};

/** A custom level above Epics: Initiatives group the Epics. */
export const ThreeLevels: Story = {
  args: { levels: inherited, value: { ...on, levels: { cardId: "epic", groupId: "ini" } } },
};

/** Basic: Epics alone, nothing to choose. */
export const OneLevel: Story = {
  args: { levels: basic, value: { ...on, levels: { cardId: "epic", groupId: null } } },
};

export const AllOff: Story = {
  args: {
    levels: agile,
    value: {
      colourByEpic: false,
      hideTitlePrefixes: false,
      refreshOnReturn: false,
      genericLinks: false,
      levels: { cardId: "feat", groupId: null },
    },
  },
};

/** The date field setting names a field some types lack (033): one note per type. */
export const DateFieldProblems: Story = {
  args: {
    levels: agile,
    value: { ...on, levels: { cardId: "feat", groupId: "epic" } },
    groupName: "Epic",
    dateFieldProblems: ["Feature has no Custom.ReleaseDate", "Epic has no Custom.ReleaseDate"],
  },
};
