import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { userEvent } from "storybook/test";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { PeoplePicker as Model, PickerPerson } from "../../../core/timeline/types.ts";
import { PeoplePicker } from "./PeoplePicker.tsx";

const meta = {
  title: "Controls/PeoplePicker",
  component: PeoplePicker,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 12, padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ minHeight: 700, maxWidth: 380, padding: 4, boxSizing: "border-box" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PeoplePicker>;
export default meta;
type Story = StoryObj<typeof meta>;

const person = (id: string, name: string, over: Partial<PickerPerson> = {}): PickerPerson => ({
  id,
  name,
  uniqueName: `${name.toLowerCase().replace(" ", ".")}@example.org`,
  chosen: false,
  ...over,
});

async function typeInFilter(canvas: HTMLElement, text: string): Promise<void> {
  const input = canvas.querySelector<HTMLInputElement>('input[type="text"]');
  if (input) await userEvent.type(input, text);
}

const WEB = { id: "t1", name: "Web team", projectId: "p1" };
const API = { id: "t2", name: "API team", projectId: "p1" };

/** Web team ticked, Iris picked by hand. */
const TICKED: Model = {
  count: 4,
  teams: [
    { ...WEB, ticked: true, state: "ready", members: 4 },
    { ...API, ticked: false, state: "ready", members: 3 },
  ],
  people: [
    person("a", "Iris Mendel", { chosen: true }),
    person("b", "Tom Reyes", {
      chosen: true,
      via: "Web team",
      uniqueName: "tom.reyes@example.org",
    }),
    person("c", "Maya Okafor", { chosen: true, via: "Web team" }),
    person("d", "Sam Ortega", { chosen: true, via: "Web team" }),
    person("e", "Hugo Lambert"),
    person("f", "Jonah Price"),
    person("g", "Kai Larson"),
  ],
};

const NOBODY: Model = {
  count: 0,
  teams: TICKED.teams.map((t) => ({ ...t, ticked: false })),
  people: TICKED.people.map((p) => ({
    id: p.id,
    name: p.name,
    uniqueName: p.uniqueName,
    chosen: false,
  })),
};

function Live(args: React.ComponentProps<typeof PeoplePicker>) {
  const [model, setModel] = useState(args.picker);
  return (
    <PeoplePicker
      {...args}
      picker={model}
      onTogglePerson={(p) =>
        setModel((m) => {
          const people = m.people.map((x) => (x.id === p.id ? { ...x, chosen: !x.chosen } : x));
          return { ...m, people, count: people.filter((x) => x.chosen).length };
        })
      }
      onToggleTeam={(t) =>
        setModel((m) => ({
          ...m,
          teams: m.teams.map((x) => (x.id === t.id ? { ...x, ticked: !x.ticked } : x)),
        }))
      }
      onClear={() =>
        setModel((m) => ({
          ...m,
          count: 0,
          teams: m.teams.map((x) => ({ ...x, ticked: false })),
          people: m.people.map((x) => ({
            id: x.id,
            name: x.name,
            uniqueName: x.uniqueName,
            chosen: false,
          })),
        }))
      }
    />
  );
}

/** A ticked team locks its members "via <team>"; the chosen come first, then a hairline, then the candidates. */
export const TeamTicked: Story = {
  args: { picker: TICKED, open: true },
  render: (a) => <Live {...a} />,
};

/** Nobody chosen: Clear is disabled. */
export const NobodyChosen: Story = {
  args: { picker: NOBODY, open: true },
  render: (a) => <Live {...a} />,
};

/** The button alone, closed. */
export const Closed: Story = { args: { picker: TICKED, open: false } };
/** `compact`: a 24 px button. */
export const Compact: Story = { args: { picker: TICKED, open: false, compact: true } };

/** Every typed word must be in the name or the sign-in name; matches are marked. */
export const Filtered: Story = {
  args: { picker: TICKED, open: true },
  render: (a) => <Live {...a} />,
  play: async ({ canvasElement }) => {
    await typeInFilter(canvasElement, "ir mend");
  },
};

/** Nothing matches the filter. */
export const NoMatch: Story = {
  args: { picker: TICKED, open: true },
  render: (a) => <Live {...a} />,
  play: async ({ canvasElement }) => {
    await typeInFilter(canvasElement, "zed");
  },
};

/** The teams and their members are being read: skeleton rows; the chosen people from the setting are there. */
export const TeamsLoading: Story = {
  args: {
    picker: {
      count: 1,
      state: "loading",
      teams: [],
      people: [person("a", "Iris Mendel", { chosen: true })],
    },
    open: true,
  },
};

/** The members of the teams are being read, the teams are known. */
export const MembersLoading: Story = {
  args: {
    picker: {
      count: 1,
      state: "loading",
      teams: [
        { ...WEB, ticked: false, state: "loading" },
        { ...API, ticked: false, state: "loading" },
      ],
      people: [person("a", "Iris Mendel", { chosen: true })],
    },
    open: true,
  },
};

/** The teams could not be read: Retry; the chosen people stay. */
export const TeamsFailed: Story = {
  args: {
    picker: {
      count: 2,
      state: "failed",
      teams: [],
      people: [
        person("a", "Iris Mendel", { chosen: true }),
        person("b", "Tom Reyes", { chosen: true }),
      ],
    },
    open: true,
    onRetry: () => {},
  },
};

/** One team unreadable among readable ones: only its row says so. */
export const OneTeamUnreadable: Story = {
  args: {
    picker: {
      ...TICKED,
      teams: [
        { ...WEB, ticked: false, state: "failed" },
        { ...API, ticked: false, state: "ready", members: 3 },
      ],
    },
    open: true,
  },
};

/** Not connected: the button is disabled. */
export const Disabled: Story = { args: { picker: NOBODY, open: false, disabled: true } };
